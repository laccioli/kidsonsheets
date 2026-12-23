import type { BoardFont } from '../../types/board'
import { FONTS } from './boardKinds'

const SIGN_KEY = 'kob-board-sign'
const FONT_KEY = 'kob-board-font'

/** Onde a escrita começa: no primeiro campo, no corpo, ou no primeiro campo com o texto todo selecionado. */
export type WritingStart = 'first' | 'body' | 'all'

export type WritingPatch = { title?: string; body?: string }

/** O que os campos de uma peça avisam ao quadro. */
export interface BoardWriter {
  type: (uid: number, patch: WritingPatch) => void
  /** `Enter` no último campo de uma linha: termina e devolve o foco à peça. */
  done: (uid: number) => void
  /** O foco saiu da peça por conta própria. */
  leave: (uid: number) => void
}

/** Digitando em algum campo da página: as teclas são dele. */
export function isTyping(target: EventTarget | null): boolean {
  return target instanceof HTMLElement && (target.matches('input, textarea, select') || target.isContentEditable)
}

/** Ponteiro ou foco dentro de um campo em escrita. */
export function inBoardField(target: EventTarget | null): boolean {
  return target instanceof Element && target.closest('[data-field]') !== null
}

/** Linha do cursor na tela, medida no espelho invisível que fica atrás do campo. */
export function caretRect(piece: HTMLElement): DOMRect | null {
  const field = document.activeElement
  if (!(field instanceof HTMLTextAreaElement) || !piece.contains(field)) return null
  const text = field.previousElementSibling?.firstChild
  if (!(text instanceof Text) || text.length === 0) return null
  const at = Math.min(field.selectionEnd, text.length - 1)
  const range = document.createRange()
  range.setStart(text, at)
  range.setEnd(text, at + 1)
  const rect = range.getBoundingClientRect()
  return rect.height > 0 ? rect : null
}

/** Última escolha do botão "Autor"; na primeira vez, com autor. */
export function readSign(): boolean {
  try {
    return window.localStorage.getItem(SIGN_KEY) !== '0'
  } catch {
    return true
  }
}

export function saveSign(signed: boolean): void {
  try {
    window.localStorage.setItem(SIGN_KEY, signed ? '1' : '0')
  } catch {
    // Sem armazenamento, a escolha vale só para a peça.
  }
}

/** Última fonte escolhida: é a das próximas peças. Sem escolha guardada, a padrão. */
export function readFont(): BoardFont {
  try {
    const saved = window.localStorage.getItem(FONT_KEY)
    return FONTS.find((font) => font.id === saved)?.id ?? ''
  } catch {
    return ''
  }
}

export function saveFont(font: BoardFont): void {
  try {
    window.localStorage.setItem(FONT_KEY, font)
  } catch {
    // Sem armazenamento, a escolha vale só para a peça.
  }
}
