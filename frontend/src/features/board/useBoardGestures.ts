import { useEffect, useLayoutEffect, useRef, type RefObject } from 'react'
import type { BoardMotion, DragPart, GroupHold, Point } from './boardMotion'
import { inBoardField, isTyping } from './boardWriting'

/** Quanto o dedo anda antes de um toque virar arrasto. */
const DRAG_PX = 4
const DOUBLE_TAP_MS = 350
/** Segundo dedo logo depois do primeiro: era pinça, não arrasto. */
const PINCH_GRACE_MS = 300
/** Dedo parado no fundo por este tempo começa o retângulo de seleção. */
const HOLD_MS = 400

/** Modo de ligar: `from` é a origem, se já escolhida; `once` sai do modo depois de uma linha. */
export interface BoardLinking {
  from: number | null
  once: boolean
}

export interface BoardGestureHandlers {
  canEdit: boolean
  linking: BoardLinking | null
  /** Botão "Mão" ligado: todo arrasto move o quadro, e toque em peça não faz nada. */
  panning: boolean
  /** Peça em escrita. */
  writing: number | null
  /** Peças selecionadas: arrastar uma leva todas. */
  selection: number[]
  onTapPiece: (uid: number, tap: BoardTap) => void
  onTapThread: (uid: number) => void
  onTapGround: () => void
  /** Barra de espaço apertada e solta com uma peça em foco, sem mover o quadro. */
  onSpacePiece: (uid: number) => void
  /** Retângulo solto: peças tocadas; `add` soma à seleção que havia. */
  onMarquee: (uids: number[], add: boolean) => void
  onDragStart: (uids: number[]) => void
  /** `spot` nulo: o arrasto foi desfeito, ou a peça saiu do quadro. */
  onDragEnd: (moves: { uid: number; spot: Point | null }[]) => void
  onResizeStart: (uid: number) => void
  onResizeEnd: (uid: number, w: number | null) => void
  /** Alça da moldura: várias peças de uma vez. `spot` nulo: desfeito, ou a peça saiu do quadro. */
  onScaleStart: (uids: number[]) => void
  onScaleEnd: (moves: { uid: number; spot: (Point & { w: number }) | null }[]) => void
  /** Barbante puxado do alfinete (mouse) ou, no modo de ligar, de qualquer ponto da peça. */
  onLinkStart: (uid: number) => void
  onLinkDrop: (uid: number | null) => void
}

export interface BoardTap {
  twice: boolean
  /** O toque caiu no texto corrido do recorte. */
  onBody: boolean
  shift: boolean
}

interface Press {
  type: 'press'
  pointer: number
  start: Point
  piece: number | null
  thread: number | null
  pin: boolean
  grip: boolean
  /** Na alça da moldura do grupo. */
  groupGrip: boolean
  onBody: boolean
  mouse: boolean
  shift: boolean
}

type Mode =
  | { type: 'idle' }
  | Press
  | { type: 'pan'; pointer: number }
  | { type: 'drag'; pointer: number; parts: DragPart[]; since: number }
  | { type: 'marquee'; pointer: number; start: Point; add: boolean; touch: boolean }
  | { type: 'resize'; pointer: number; uid: number; start: Point; w: number; angle: number; since: number }
  | { type: 'scale'; pointer: number; group: GroupHold; reach: number; since: number }
  | { type: 'tether'; pointer: number; uid: number; since: number }
  | { type: 'pinch'; ids: [number, number]; mid: Point; gap: number }

function uidFrom(el: Element | null | undefined, key: 'piece' | 'thread'): number | null {
  const value = (el?.closest(`[data-${key}]`) as HTMLElement | SVGElement | null)?.dataset[key]
  return value ? Number(value) : null
}

/** Arrastar, pinça, roda e toques do quadro, com Pointer Events para mouse e dedo. */
export function useBoardGestures(
  viewRef: RefObject<HTMLElement | null>,
  motion: BoardMotion,
  handlers: BoardGestureHandlers,
): void {
  const latest = useRef(handlers)
  useLayoutEffect(() => {
    latest.current = handlers
  })

  useEffect(() => {
    const view = viewRef.current
    if (!view) return
    const pointers = new Map<number, Point>()
    let mode: Mode = { type: 'idle' }
    let lastTap = { uid: 0, at: 0 }
    let holdTimer = 0
    /** Mãozinha: barra de espaço apertada. `used` = já serviu para mover; `uid` = peça em foco. */
    let hand: { used: boolean; uid: number | null } | null = null

    const at = (e: MouseEvent): Point => {
      const rect = view.getBoundingClientRect()
      return { x: e.clientX - rect.left, y: e.clientY - rect.top }
    }

    const pieceUnder = (e: MouseEvent): number | null => {
      for (const el of document.elementsFromPoint(e.clientX, e.clientY)) {
        const uid = uidFrom(el, 'piece')
        if (uid !== null) return uid
      }
      return null
    }

    /**
     * O barbante passa por cima de tudo: o alfinete e a peça embaixo dele também contam. No modo de
     * ligar o alfinete não tem preferência: vale a peça de cima, a mesma que o destaque mostra.
     */
    const pressAt = (e: PointerEvent): Press => {
      const target = e.target instanceof Element ? e.target : null
      const groupGrip = target?.closest('[data-group-grip]') != null
      const pinEl = latest.current.linking || groupGrip
        ? null
        : document.elementsFromPoint(e.clientX, e.clientY).find((el) => el.closest('[data-pin]') !== null)
      const pinned = uidFrom(pinEl, 'piece')
      return {
        type: 'press',
        pointer: e.pointerId,
        start: at(e),
        piece: groupGrip ? null : (pinned ?? uidFrom(target, 'piece') ?? pieceUnder(e)),
        thread: pinned === null ? uidFrom(target, 'thread') : null,
        pin: pinned !== null,
        grip: target?.closest('[data-grip]') != null,
        groupGrip,
        onBody: target?.closest('[data-part="body"]') != null,
        mouse: e.pointerType === 'mouse',
        shift: e.shiftKey,
      }
    }

    const showPan = () => view.toggleAttribute('data-pan', mode.type === 'pan')

    const blurActive = () => {
      const active = document.activeElement
      if (active instanceof HTMLElement && active !== document.body) active.blur()
    }

    const startMarquee = (press: Press) => {
      blurActive()
      const { pointer, start, shift, mouse } = press
      mode = { type: 'marquee', pointer, start, add: shift, touch: !mouse }
      motion.setMarquee(start, start, !mouse)
    }

    /** Larga o gesto em curso sem gravar. */
    const abandon = () => {
      const h = latest.current
      const old = mode
      window.clearTimeout(holdTimer)
      mode = { type: 'idle' }
      showPan()
      if (old.type === 'drag') {
        old.parts.forEach(({ uid }) => motion.putBack(uid))
        h.onDragEnd(old.parts.map(({ uid }) => ({ uid, spot: null })))
      } else if (old.type === 'marquee') {
        motion.setMarquee(null)
      } else if (old.type === 'resize') {
        motion.putBack(old.uid)
        h.onResizeEnd(old.uid, null)
      } else if (old.type === 'scale') {
        old.group.parts.forEach(({ uid }) => motion.putBack(uid))
        h.onScaleEnd(old.group.parts.map(({ uid }) => ({ uid, spot: null })))
      } else if (old.type === 'tether') {
        h.onLinkDrop(null)
      }
    }

    const startPinch = () => {
      const [[idA, a], [idB, b]] = [...pointers.entries()]
      mode = {
        type: 'pinch',
        ids: [idA, idB],
        mid: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 },
        gap: Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)),
      }
    }

    const begin = (press: Press, time: number) => {
      const h = latest.current
      const { pointer, piece } = press
      const box = piece === null ? null : motion.box(piece)
      motion.aim(null)
      if (!h.canEdit || h.linking?.once) {
        mode = { type: 'pan', pointer }
      } else if (press.groupGrip) {
        const group = motion.grabGroup(h.selection)
        if (!group) {
          mode = { type: 'idle' }
          return
        }
        const { x, y } = motion.toWorld(press.start)
        const reach = Math.max(1, Math.hypot(x - group.corner.x, y - group.corner.y))
        mode = { type: 'scale', pointer, group, reach, since: time }
        h.onScaleStart(group.parts.map((part) => part.uid))
      } else if (piece === null || !box) {
        // No toque um dedo move o quadro; com o mouse, isso é da barra de espaço.
        if (press.mouse && !h.linking) startMarquee(press)
        else mode = { type: 'pan', pointer }
      } else if (h.linking || (press.pin && press.mouse && !press.grip)) {
        // Origem já escolhida por toque: o arrasto continua a partir dela.
        const origin = h.linking?.from ?? piece
        mode = { type: 'tether', pointer, uid: origin, since: time }
        motion.setTether(origin)
        h.onLinkStart(origin)
      } else if (press.grip) {
        const angle = (box.rotation * Math.PI) / 180
        mode = { type: 'resize', pointer, uid: piece, start: press.start, w: box.w, angle, since: time }
        motion.grab(piece)
        h.onResizeStart(piece)
      } else {
        const uids = h.selection.includes(piece) ? h.selection : [piece]
        const parts = motion.grabAll(uids, motion.toWorld(press.start))
        mode = { type: 'drag', pointer, parts, since: time }
        h.onDragStart(parts.map((part) => part.uid))
      }
    }

    const tap = (press: Press, time: number) => {
      const h = latest.current
      // Alça da moldura só apertada: a seleção continua.
      if (press.groupGrip) return
      // Margem, alfinete ou alça do papel em escrita: o cursor continua no campo.
      if (press.piece !== null && press.piece === h.writing && press.thread === null) {
        lastTap = { uid: 0, at: 0 }
        return
      }
      blurActive()
      if (press.thread !== null && !h.linking) {
        h.onTapThread(press.thread)
      } else if (press.piece !== null) {
        const { piece, onBody, shift } = press
        const twice = !shift && lastTap.uid === piece && time - lastTap.at < DOUBLE_TAP_MS
        lastTap = { uid: twice || shift ? 0 : piece, at: time }
        motion.element(piece)?.focus({ preventScroll: true })
        h.onTapPiece(piece, { twice, onBody, shift })
        return
      } else if (!press.shift || h.linking) {
        h.onTapGround()
      }
      lastTap = { uid: 0, at: 0 }
    }

    const onDown = (e: PointerEvent) => {
      const middle = e.pointerType === 'mouse' && e.button === 1
      if (e.pointerType === 'mouse' && e.button !== 0 && !middle) return
      // Dentro do campo o ponteiro é do navegador: cursor, seleção e menu de colar.
      if (inBoardField(e.target)) return
      pointers.set(e.pointerId, at(e))
      try {
        view.setPointerCapture(e.pointerId)
      } catch {
        // Ponteiro que já saiu: o cancelamento limpa o mapa.
      }
      motion.stopGlide()
      if (pointers.size === 1) {
        abandon()
        if (hand || middle || latest.current.panning) {
          // Mãozinha: move o quadro de qualquer lugar e não toca em peça nenhuma.
          if (hand) hand.used = true
          mode = { type: 'pan', pointer: e.pointerId }
          showPan()
          return
        }
        const press = pressAt(e)
        mode = press
        const h = latest.current
        const ground = press.piece === null && press.thread === null && !press.groupGrip
        if (!press.mouse && ground && h.canEdit && !h.linking) {
          holdTimer = window.setTimeout(() => {
            if (mode !== press) return
            startMarquee(press)
            navigator.vibrate?.(12)
          }, HOLD_MS)
        }
        return
      }
      if (pointers.size > 2) return
      const settled =
        (mode.type === 'drag' || mode.type === 'resize' || mode.type === 'scale' || mode.type === 'tether') &&
        e.timeStamp - mode.since > PINCH_GRACE_MS
      if (settled) return
      abandon()
      startPinch()
    }

    const onMove = (e: PointerEvent) => {
      const previous = pointers.get(e.pointerId)
      const p = at(e)
      if (!previous) {
        // Mouse solto no modo de ligar: o barbante acompanha o cursor.
        const from = latest.current.linking?.from ?? null
        if (e.pointerType === 'mouse' && from !== null) {
          motion.setTether(from)
          motion.moveTether(motion.toWorld(p))
          motion.aim(pieceUnder(e))
        }
        return
      }
      pointers.set(e.pointerId, p)

      if (mode.type === 'pinch') {
        if (!mode.ids.includes(e.pointerId)) return
        const a = pointers.get(mode.ids[0])
        const b = pointers.get(mode.ids[1])
        if (!a || !b) return
        const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }
        const gap = Math.max(1, Math.hypot(a.x - b.x, a.y - b.y))
        motion.zoomAt(mode.mid, gap / mode.gap, mid)
        mode = { ...mode, mid, gap }
        return
      }
      if (mode.type === 'idle' || mode.pointer !== e.pointerId) return

      let from = previous
      if (mode.type === 'press') {
        if (Math.hypot(p.x - mode.start.x, p.y - mode.start.y) < DRAG_PX) return
        from = mode.start
        window.clearTimeout(holdTimer)
        begin(mode, e.timeStamp)
        showPan()
      }
      // `begin` troca o modo.
      const now = mode as Mode
      const world = motion.toWorld(p)
      if (now.type === 'pan') {
        motion.panBy(p.x - from.x, p.y - from.y)
      } else if (now.type === 'drag') {
        motion.dragTo(now.parts, world)
      } else if (now.type === 'marquee') {
        motion.setMarquee(now.start, p, now.touch)
      } else if (now.type === 'resize') {
        const start = motion.toWorld(now.start)
        const along = (world.x - start.x) * Math.cos(now.angle) + (world.y - start.y) * Math.sin(now.angle)
        motion.resizeTo(now.uid, now.w + along)
      } else if (now.type === 'scale') {
        const { corner } = now.group
        motion.scaleTo(now.group, Math.hypot(world.x - corner.x, world.y - corner.y) / now.reach)
      } else if (now.type === 'tether') {
        motion.moveTether(world)
        motion.aim(pieceUnder(e))
      }
    }

    const onUp = (e: PointerEvent) => {
      if (!pointers.delete(e.pointerId)) return
      const h = latest.current
      const old = mode
      if (old.type === 'pinch') {
        if (!old.ids.includes(e.pointerId)) return
        // O dedo que ficou continua movendo a câmera.
        const [rest] = pointers.keys()
        mode = rest === undefined ? { type: 'idle' } : { type: 'pan', pointer: rest }
        showPan()
        return
      }
      if (old.type === 'idle' || old.pointer !== e.pointerId) return
      window.clearTimeout(holdTimer)
      mode = { type: 'idle' }
      showPan()
      if (old.type === 'press') {
        tap(old, e.timeStamp)
      } else if (old.type === 'marquee') {
        motion.setMarquee(null)
        h.onMarquee(motion.piecesIn(old.start, at(e)), old.add)
      } else if (old.type === 'drag') {
        h.onDragEnd(old.parts.map(({ uid }) => ({ uid, spot: motion.letGo(uid) })))
      } else if (old.type === 'resize') {
        h.onResizeEnd(old.uid, motion.letGo(old.uid)?.w ?? null)
      } else if (old.type === 'scale') {
        h.onScaleEnd(old.group.parts.map(({ uid }) => ({ uid, spot: motion.letGo(uid) })))
      } else if (old.type === 'tether') {
        const target = pieceUnder(e)
        h.onLinkDrop(target === old.uid ? null : target)
      }
    }

    const onCancel = (e: PointerEvent) => {
      if (!pointers.delete(e.pointerId)) return
      if (mode.type === 'pinch') {
        if (mode.ids.includes(e.pointerId)) mode = { type: 'idle' }
      } else if (mode.type !== 'idle' && mode.pointer === e.pointerId) {
        abandon()
      }
    }

    // Só a captura da própria janela: a que o toque dá sozinho à peça é trocada no início do gesto.
    const onLost = (e: PointerEvent) => {
      if (e.target === view) onCancel(e)
    }

    // Mouse sobre as barras ou fora da janela: nenhuma peça está na mira.
    const onLeave = () => {
      if (pointers.size === 0) motion.aim(null)
    }

    const onWheel = (e: WheelEvent) => {
      e.preventDefault()
      if (pointers.size > 0) return
      const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 400 : 1
      const delta = Math.max(-240, Math.min(240, e.deltaY * unit))
      // A pinça do trackpad chega com `ctrlKey` e passos bem menores.
      motion.zoomAt(at(e), Math.exp(-delta * (e.ctrlKey ? 0.01 : 0.0016)))
    }

    // Tudo sai dos ponteiros: sem isto, o clique sintético do toque cairia na barra que acabou de abrir.
    const onTouchEnd = (e: TouchEvent) => {
      if (e.cancelable && !inBoardField(e.target)) e.preventDefault()
    }
    // Mover o quadro ou o papel com o mouse não tira o cursor do campo; quem encerra é o toque.
    // Com a mãozinha a peça de baixo não ganha foco, e o botão do meio não liga a rolagem do navegador.
    const onMouseDown = (e: MouseEvent) => {
      if (inBoardField(e.target)) return
      const { writing, panning } = latest.current
      if (writing !== null || panning || hand || e.button === 1) e.preventDefault()
    }

    const dropHand = () => {
      hand = null
      view.removeAttribute('data-hand')
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented) return
      if (e.key === 'Escape' && (mode.type === 'marquee' || mode.type === 'scale')) {
        abandon()
        e.preventDefault()
        return
      }
      if (e.key !== ' ' || isTyping(e.target) || e.ctrlKey || e.metaKey || e.altKey) return
      // Sem rolar a página nem acionar o botão em foco.
      e.preventDefault()
      if (e.repeat || hand) return
      const uid = e.target instanceof HTMLElement ? Number(e.target.dataset.piece) || null : null
      hand = { used: pointers.size > 0, uid }
      view.setAttribute('data-hand', '')
    }
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.key !== ' ' || !hand) return
      e.preventDefault()
      const { used, uid } = hand
      // Quadro no meio de um arrasto continua até soltar o botão do mouse.
      dropHand()
      if (!used && uid !== null) latest.current.onSpacePiece(uid)
    }
    const onContextMenu = (e: MouseEvent) => {
      if (pointers.size > 0) e.preventDefault()
    }
    const onDragStart = (e: DragEvent) => {
      // Arrastar texto selecionado chega com o próprio texto como alvo, não com o campo.
      const target = e.target instanceof Text ? e.target.parentElement : e.target
      if (!inBoardField(target)) e.preventDefault()
    }
    const block = (e: Event) => e.preventDefault()
    // Foco pelo teclado pode rolar a janela por dentro; quem anda é a câmera.
    const onScroll = () => {
      view.scrollLeft = 0
      view.scrollTop = 0
    }

    view.addEventListener('pointerdown', onDown)
    view.addEventListener('pointermove', onMove)
    view.addEventListener('pointerup', onUp)
    view.addEventListener('pointercancel', onCancel)
    view.addEventListener('lostpointercapture', onLost)
    view.addEventListener('pointerleave', onLeave)
    view.addEventListener('wheel', onWheel, { passive: false })
    view.addEventListener('touchend', onTouchEnd, { passive: false })
    view.addEventListener('mousedown', onMouseDown)
    view.addEventListener('contextmenu', onContextMenu)
    view.addEventListener('dragstart', onDragStart)
    view.addEventListener('gesturestart', block)
    view.addEventListener('scroll', onScroll)
    window.addEventListener('keydown', onKeyDown)
    window.addEventListener('keyup', onKeyUp)
    window.addEventListener('blur', dropHand)
    return () => {
      abandon()
      dropHand()
      window.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('keyup', onKeyUp)
      window.removeEventListener('blur', dropHand)
      motion.aim(null)
      view.removeEventListener('pointerdown', onDown)
      view.removeEventListener('pointermove', onMove)
      view.removeEventListener('pointerup', onUp)
      view.removeEventListener('pointercancel', onCancel)
      view.removeEventListener('lostpointercapture', onLost)
      view.removeEventListener('pointerleave', onLeave)
      view.removeEventListener('wheel', onWheel)
      view.removeEventListener('touchend', onTouchEnd)
      view.removeEventListener('mousedown', onMouseDown)
      view.removeEventListener('contextmenu', onContextMenu)
      view.removeEventListener('dragstart', onDragStart)
      view.removeEventListener('gesturestart', block)
      view.removeEventListener('scroll', onScroll)
    }
  }, [viewRef, motion])
}
