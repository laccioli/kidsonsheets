import type { BoardCrop } from '../../types/board'

/** Janela de foto sem recorte escolhido: o que passa disso é cortado por igual dos dois lados. */
const FRAME_MIN = 3 / 4
const FRAME_MAX = 4 / 3
/** Janela de foto recortada: além disso, vira uma tira. */
const CROP_MIN = 1 / 3
const CROP_MAX = 3
/** Menor lado do recorte, em fração da imagem. */
const SIDE_MIN = 0.05

const WHOLE: BoardCrop = { x: 0, y: 0, w: 1, h: 1 }

/** Lados puxados numa alça: `n`, `s`, `w`, `e` ou uma quina, como `nw`. */
export type CropEdge = 'n' | 's' | 'w' | 'e' | 'nw' | 'ne' | 'sw' | 'se'

/** `max` vale mais que `min`: o recorte nunca sai da imagem. */
function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}

/** Proporção (largura / altura) presa à faixa da foto sem recorte. */
export function frameRatio(natural: number): number {
  return clamp(natural, FRAME_MIN, FRAME_MAX)
}

/** Parte central do recorte que cabe na faixa de proporções. `natural`: largura / altura da imagem. */
function trim(crop: BoardCrop, natural: number, min: number, max: number): BoardCrop {
  const { x, y, w, h } = crop
  const ratio = (natural * w) / h
  if (ratio > max) {
    const next = (max * h) / natural
    return { x: x + (w - next) / 2, y, w: next, h }
  }
  if (ratio < min) {
    const next = (natural * w) / min
    return { x, y: y + (h - next) / 2, w, h: next }
  }
  return crop
}

/** O que aparece hoje numa foto sem recorte. */
export function centerCrop(natural: number): BoardCrop {
  return trim(WHOLE, natural, FRAME_MIN, FRAME_MAX)
}

/** Recorte como vai para a janela: fora da faixa, perde as pontas em vez de deformar a imagem. */
export function shownCrop(crop: BoardCrop, natural: number): BoardCrop {
  return trim(crop, natural, CROP_MIN, CROP_MAX)
}

/** A foto inteira (numa tira mais comprida que 3 para 1, o maior pedaço do meio). */
export function wholeCrop(natural: number): BoardCrop {
  return shownCrop(WHOLE, natural)
}

export function moveCrop(crop: BoardCrop, dx: number, dy: number): BoardCrop {
  return { ...crop, x: clamp(crop.x + dx, 0, 1 - crop.w), y: clamp(crop.y + dy, 0, 1 - crop.h) }
}

/** Puxa um lado ou uma quina; o lado oposto fica parado. */
export function resizeCrop(crop: BoardCrop, edge: CropEdge, dx: number, dy: number, natural: number): BoardCrop {
  const west = edge.includes('w')
  const north = edge.includes('n')
  const wide = west || edge.includes('e')
  const tall = north || edge.includes('s')
  const right = crop.x + crop.w
  const bottom = crop.y + crop.h
  const roomW = west ? right : 1 - crop.x
  const roomH = north ? bottom : 1 - crop.y
  let w = wide ? clamp(crop.w + (west ? -dx : dx), SIDE_MIN, roomW) : crop.w
  let h = tall ? clamp(crop.h + (north ? -dy : dy), SIDE_MIN, roomH) : crop.h

  if (wide && tall) {
    // Na quina cede o lado comprido; só no tamanho mínimo é o curto que cresce.
    if ((natural * w) / h > CROP_MAX) {
      w = Math.max(SIDE_MIN, (CROP_MAX * h) / natural)
      h = Math.max(h, (natural * w) / CROP_MAX)
    } else if ((natural * w) / h < CROP_MIN) {
      h = Math.max(SIDE_MIN, (natural * w) / CROP_MIN)
      w = Math.max(w, (CROP_MIN * h) / natural)
    }
  } else if (wide) {
    w = clamp(w, (CROP_MIN * h) / natural, (CROP_MAX * h) / natural)
  } else {
    h = clamp(h, (natural * w) / CROP_MAX, (natural * w) / CROP_MIN)
  }
  w = Math.min(w, roomW)
  h = Math.min(h, roomH)
  return { x: west ? right - w : crop.x, y: north ? bottom - h : crop.y, w, h }
}

function round(value: number): number {
  return Math.round(value * 10_000) / 10_000
}

/** Recorte a gravar: 4 casas, sem passar da borda por arredondamento. */
export function roundCrop(crop: BoardCrop): BoardCrop {
  const x = round(crop.x)
  const y = round(crop.y)
  return { x, y, w: Math.min(round(crop.w), round(1 - x)), h: Math.min(round(crop.h), round(1 - y)) }
}
