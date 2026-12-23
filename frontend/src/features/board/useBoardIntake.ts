import { useEffect, useLayoutEffect, useRef, type RefObject } from 'react'
import type { Point } from './boardMotion'
import { isTyping } from './boardWriting'

/** O navegador repete o `dragover` enquanto o arquivo está por cima; sem ele, a marca some. */
const HOVER_MS = 600

interface BoardIntake {
  /** Quadro aberto e com permissão de editar. */
  enabled: boolean
  /** `at`: ponto da tela em que foi solto; nulo quando veio de colar. */
  onFiles: (files: File[], at: Point | null) => void
  onText: (text: string, at: Point | null) => void
}

/** Link e imagem que chegam só como endereço não servem: nada é buscado de fora. */
function contentOf(data: DataTransfer): 'files' | 'text' | null {
  const { types } = data
  if (types.includes('Files')) return 'files'
  if (types.includes('text/uri-list') || types.includes('text/x-moz-url')) return null
  return types.includes('text/plain') ? 'text' : null
}

/** Colar e arrastar para dentro do quadro. Vale na página toda, para o navegador não abrir o arquivo. */
export function useBoardIntake(pageRef: RefObject<HTMLElement | null>, intake: BoardIntake): void {
  const latest = useRef(intake)
  useLayoutEffect(() => {
    latest.current = intake
  })

  useEffect(() => {
    let timer = 0
    /** Arrasto que saiu da própria página (texto selecionado num campo, um botão). */
    let inner = false

    const show = (on: boolean) => {
      window.clearTimeout(timer)
      const page = pageRef.current
      if (!page) return
      if (on) {
        page.dataset.drop = 'true'
        timer = window.setTimeout(() => show(false), HOVER_MS)
      } else {
        delete page.dataset.drop
      }
    }

    const onPaste = (e: ClipboardEvent) => {
      const data = e.clipboardData
      if (!data || e.defaultPrevented || !latest.current.enabled || isTyping(e.target)) return
      const files = [...data.files]
      const text = files.length > 0 ? '' : data.getData('text/plain')
      if (files.length === 0 && !text) return
      e.preventDefault()
      if (files.length > 0) latest.current.onFiles(files, null)
      else latest.current.onText(text, null)
    }

    // O que a janela cancelou não chega a ser arrasto.
    const onDragStart = (e: DragEvent) => {
      inner = !e.defaultPrevented
    }
    const onDragEnd = () => {
      inner = false
    }

    const onOver = (e: DragEvent) => {
      const data = e.dataTransfer
      if (!data || inner) return
      const content = contentOf(data)
      // Texto sobre um campo é do campo; arquivo nunca é, senão o navegador o abriria.
      if (content !== 'files' && isTyping(e.target)) {
        show(false)
        return
      }
      e.preventDefault()
      const accepted = latest.current.enabled && content !== null
      data.dropEffect = accepted ? 'copy' : 'none'
      show(accepted)
    }

    const onLeave = (e: DragEvent) => {
      if (e.relatedTarget === null) show(false)
    }

    const onDrop = (e: DragEvent) => {
      show(false)
      const data = e.dataTransfer
      if (!data || inner) return
      const content = contentOf(data)
      if (content !== 'files' && isTyping(e.target)) return
      e.preventDefault()
      if (!latest.current.enabled) return
      const at = { x: e.clientX, y: e.clientY }
      if (content === 'files') {
        const files = [...data.files]
        if (files.length > 0) latest.current.onFiles(files, at)
      } else if (content === 'text') {
        latest.current.onText(data.getData('text/plain'), at)
      }
    }

    window.addEventListener('paste', onPaste)
    window.addEventListener('dragstart', onDragStart)
    window.addEventListener('dragend', onDragEnd)
    window.addEventListener('dragenter', onOver)
    window.addEventListener('dragover', onOver)
    window.addEventListener('dragleave', onLeave)
    window.addEventListener('drop', onDrop)
    return () => {
      show(false)
      window.removeEventListener('paste', onPaste)
      window.removeEventListener('dragstart', onDragStart)
      window.removeEventListener('dragend', onDragEnd)
      window.removeEventListener('dragenter', onOver)
      window.removeEventListener('dragover', onOver)
      window.removeEventListener('dragleave', onLeave)
      window.removeEventListener('drop', onDrop)
    }
  }, [pageRef])
}
