import type { BoardFont, BoardItem, BoardKind, BoardNoteColor } from '../../types/board'

export const KIND_LABEL: Record<BoardKind, string> = {
  note: 'Nota',
  photo: 'Foto',
  text: 'Texto',
  clipping: 'Recorte',
}

/** Largura com que cada peça nasce. É também a base da letra: na metade dela, a letra cai pela metade. */
export const KIND_WIDTH: Record<BoardKind, number> = {
  note: 240,
  photo: 220,
  text: 240,
  clipping: 260,
}

/** A peça tem texto à mostra? Na foto de moldura simples a legenda fica guardada, sem lugar para escrever. */
export function hasText({ kind, frame }: Pick<BoardItem, 'kind' | 'frame'>): boolean {
  return kind !== 'photo' || frame !== 'plain'
}

/** Papel é papel: as cores são fixas, também no modo escuro. */
export const NOTE_COLORS: ReadonlyArray<{ id: BoardNoteColor; hex: string; label: string }> = [
  { id: 'yellow', hex: '#FFE873', label: 'Amarelo' },
  { id: 'pink', hex: '#FFA8C9', label: 'Rosa' },
  { id: 'blue', hex: '#A5D8F3', label: 'Azul' },
  { id: 'green', hex: '#B9E59A', label: 'Verde' },
  { id: 'orange', hex: '#FFBE7A', label: 'Laranja' },
]

/** Uma cor por pessoa ao vivo no quadro, as mesmas nos dois temas. */
export const PEER_COLORS = ['#FFD23F', '#5ED3C6', '#FF8FB8', '#9DB7FF', '#B9E59A', '#FFA24C', '#C9A3FF', '#FF7A6B']

/** A primeira é a padrão, igual em todas as peças. */
export const FONTS: ReadonlyArray<{ id: BoardFont; label: string }> = [
  { id: '', label: 'Simples' },
  { id: 'brush', label: 'Pincel' },
  { id: 'hand', label: 'Caneta' },
  { id: 'serif', label: 'Jornal' },
  { id: 'mono', label: 'Máquina' },
  { id: 'display', label: 'Cartaz' },
]

/** Fonte da peça na lista: `sans` é o nome antigo da padrão. */
export function fontOf(id: BoardFont) {
  return FONTS.find((font) => font.id === id) ?? FONTS[0]
}

const TILTS = [-6, -3, 0, 3, 6]

/** Próxima inclinação da roda: −6, −3, 0, 3, 6 e volta. */
export function nextTilt(rotation: number): number {
  return TILTS.find((tilt) => tilt > rotation + 0.01) ?? TILTS[0]
}
