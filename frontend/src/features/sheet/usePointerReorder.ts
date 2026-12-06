import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent, type RefObject } from 'react'

/** Quem rola de verdade: o ancestral com rolagem interna (painel da aba no desktop) ou a página. */
function findScroller(el: HTMLElement): HTMLElement | null {
  let node: HTMLElement | null = el.parentElement
  while (node && node !== document.body) {
    const oy = getComputedStyle(node).overflowY
    if ((oy === 'auto' || oy === 'scroll') && node.scrollHeight > node.clientHeight) return node
    node = node.parentElement
  }
  return null
}

interface DragCtx {
  id: string
  from: number
  to: number
  ids: string[]
  tops: number[] // topo de cada cartão, em coordenadas de conteúdo (sem a rolagem)
  heights: number[]
  gap: number
  scroller: HTMLElement | null
  startY: number
  startScroll: number
  pointerY: number
  clientY: number
  pointerId: number
  handle: HTMLElement
  raf: number
  reduced: boolean
}

interface Options {
  /** Ids na ordem gravada (só os cartões que podem ser arrastados). */
  ids: string[]
  listRef: RefObject<HTMLElement | null>
  /** Bloco fixo no alto: a rolagem automática não passa por baixo dele. */
  barRef: RefObject<HTMLElement | null>
  onMove: (id: string, toIndex: number) => void
}

/**
 * Arrastar por ponteiro para reordenar uma lista de cartões (usado em Relações e Mochila).
 * O contêiner da lista leva `data-drag-to={dragTo}`; o cartão arrastado leva `data-dragging` (dragId).
 */
export function usePointerReorder({ ids, listRef, barRef, onMove }: Options) {
  const cardEls = useRef(new Map<string, HTMLElement>())
  const dragRef = useRef<DragCtx | null>(null)
  const dragCleanupRef = useRef<(() => void) | null>(null)
  const [dragId, setDragId] = useState<string | null>(null)
  const [dragTo, setDragTo] = useState<number | null>(null)
  const registerCard = (id: string, el: HTMLElement | null) => {
    if (el) cardEls.current.set(id, el)
    else cardEls.current.delete(id)
  }
  // Se a aba sair da tela no meio do arrasto, solta tudo.
  useEffect(() => () => dragCleanupRef.current?.(), [])

  const scrollNow = (ctx: DragCtx) => (ctx.scroller ? ctx.scroller.scrollTop : window.scrollY)

  // Posição do cartão arrastado e dos vizinhos a partir do ponteiro e da rolagem atuais.
  const applyDrag = (ctx: DragCtx) => {
    const dy = ctx.pointerY - ctx.startY + (scrollNow(ctx) - ctx.startScroll)
    const self = cardEls.current.get(ctx.id)
    if (self) {
      self.style.transform = `translateY(${dy}px)${ctx.reduced ? '' : ' rotate(2deg)'}`
    }
    const center = ctx.tops[ctx.from] + dy + ctx.heights[ctx.from] / 2
    let to = 0
    ctx.ids.forEach((_, i) => {
      if (i !== ctx.from && ctx.tops[i] + ctx.heights[i] / 2 < center) to += 1
    })
    ctx.to = to
    const shift = ctx.heights[ctx.from] + ctx.gap
    ctx.ids.forEach((id, i) => {
      if (i === ctx.from) return
      let y = 0
      if (to > ctx.from && i > ctx.from && i <= to) y = -shift
      else if (to < ctx.from && i >= to && i < ctx.from) y = shift
      const el = cardEls.current.get(id)
      if (el) el.style.transform = y ? `translateY(${y}px)` : ''
    })
    setDragTo((prev) => (prev === to ? prev : to))
  }

  const stopDrag = (commit: boolean) => {
    const ctx = dragRef.current
    if (!ctx) return
    dragRef.current = null
    dragCleanupRef.current = null
    cancelAnimationFrame(ctx.raf)
    window.removeEventListener('keydown', onDragKey, true)
    try {
      ctx.handle.releasePointerCapture(ctx.pointerId)
    } catch {
      // A captura já foi solta.
    }
    document.body.classList.remove('kob-no-select')
    // Limpa as translações sem transição no mesmo quadro em que a ordem muda: sem salto ao soltar.
    for (const id of ctx.ids) {
      const el = cardEls.current.get(id)
      if (el) {
        el.style.transition = 'none'
        el.style.transform = ''
        el.style.zIndex = ''
      }
    }
    const target = ctx.to
    setDragId(null)
    setDragTo(null)
    if (commit && target !== ctx.from) onMove(ctx.id, target)
    requestAnimationFrame(() => {
      for (const id of ctx.ids) {
        const el = cardEls.current.get(id)
        if (el) el.style.transition = ''
      }
    })
  }
  function onDragKey(e: KeyboardEvent) {
    if (e.key === 'Escape') {
      e.preventDefault()
      e.stopPropagation()
      stopDrag(false)
    }
  }

  const autoScroll = (ctx: DragCtx) => {
    if (dragRef.current !== ctx) return
    const barBottom = barRef.current?.getBoundingClientRect().bottom ?? 0
    // No celular quem rola é a janela, e a barra de abas fixa no rodapé cobre o fim dela.
    const tabs = ctx.scroller ? null : document.querySelector('[aria-label="Seções da ficha"]')?.getBoundingClientRect()
    const viewBottom = tabs && tabs.height > 0 ? Math.min(window.innerHeight, tabs.top) : window.innerHeight
    const box = ctx.scroller ? ctx.scroller.getBoundingClientRect() : { top: 0, bottom: viewBottom }
    const topEdge = Math.max(box.top, barBottom) + 40
    const bottomEdge = box.bottom - 40
    let speed = 0
    if (ctx.clientY < topEdge) speed = -Math.min(18, (topEdge - ctx.clientY) / 3 + 2)
    else if (ctx.clientY > bottomEdge) speed = Math.min(18, (ctx.clientY - bottomEdge) / 3 + 2)
    if (speed !== 0) {
      if (ctx.scroller) ctx.scroller.scrollTop += speed
      else window.scrollBy(0, speed)
      applyDrag(ctx)
    }
    ctx.raf = requestAnimationFrame(() => autoScroll(ctx))
  }

  const startDrag = (id: string, e: ReactPointerEvent<HTMLElement>) => {
    if (e.button !== 0 || dragRef.current) return
    const from = ids.indexOf(id)
    const els = ids.map((i) => cardEls.current.get(i))
    if (from < 0 || els.some((x) => !x) || !listRef.current) return
    const scroller = findScroller(listRef.current)
    const startScroll = scroller ? scroller.scrollTop : window.scrollY
    const rects = (els as HTMLElement[]).map((el) => el.getBoundingClientRect())
    const tops = rects.map((r) => r.top + startScroll)
    const heights = rects.map((r) => r.height)
    const gap = rects.length > 1 ? Math.max(0, rects[1].top - rects[0].top - rects[0].height) : 0
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    e.preventDefault()
    const handle = e.currentTarget
    handle.setPointerCapture(e.pointerId)
    const ctx: DragCtx = {
      id, from, to: from, ids: [...ids], tops, heights, gap, scroller, startY: e.clientY, startScroll,
      pointerY: e.clientY, clientY: e.clientY, pointerId: e.pointerId, handle, raf: 0, reduced,
    }
    dragRef.current = ctx
    dragCleanupRef.current = () => stopDrag(false)
    document.body.classList.add('kob-no-select')
    window.addEventListener('keydown', onDragKey, true)
    ids.forEach((i) => {
      const el = cardEls.current.get(i)
      if (!el) return
      el.style.transition = i === id || reduced ? 'none' : 'transform 150ms ease'
    })
    const self = els[from] as HTMLElement
    self.style.zIndex = '20'
    setDragId(id)
    setDragTo(from)
    applyDrag(ctx)
    ctx.raf = requestAnimationFrame(() => autoScroll(ctx))
  }
  const moveDrag = (e: ReactPointerEvent<HTMLElement>) => {
    const ctx = dragRef.current
    if (!ctx || e.pointerId !== ctx.pointerId) return
    ctx.pointerY = e.clientY
    ctx.clientY = e.clientY
    applyDrag(ctx)
  }
  const endDrag = (e: ReactPointerEvent<HTMLElement>, commit: boolean) => {
    const ctx = dragRef.current
    if (!ctx || e.pointerId !== ctx.pointerId) return
    stopDrag(commit)
  }

  return { dragId, dragTo, registerCard, startDrag, moveDrag, endDrag }
}
