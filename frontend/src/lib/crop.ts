export type CropRotation = 0 | 90 | 180 | 270

export interface CropOffset {
  x: number
  y: number
}

export interface SourceCropRect {
  /** Retângulo equivalente na imagem original (sem rotação), em px da imagem. */
  x: number
  y: number
  width: number
  height: number
  /** Largura e altura do recorte já na orientação girada (proporção 10:11), em px da imagem. */
  cropWidth: number
  cropHeight: number
  /** Dimensões finais do canvas de saída (máx. 720x792, sem ampliar imagem menor). */
  outWidth: number
  outHeight: number
}

export const MIN_CROP_ZOOM = 1
export const MAX_CROP_ZOOM = 4
export const PORTRAIT_ASPECT_W = 10
export const PORTRAIT_ASPECT_H = 11
export const TARGET_PORTRAIT_WIDTH = 720
export const TARGET_PORTRAIT_HEIGHT = 792

export function normalizeRotation(deg: number): CropRotation {
  const mod = ((Math.round(deg / 90) * 90) % 360 + 360) % 360
  if (mod === 90 || mod === 180 || mod === 270) return mod
  return 0
}

export function clampZoom(zoom: number): number {
  if (!Number.isFinite(zoom)) return MIN_CROP_ZOOM
  return Math.max(MIN_CROP_ZOOM, Math.min(MAX_CROP_ZOOM, zoom))
}

export function rotatedDimensions(
  naturalW: number,
  naturalH: number,
  rotation: CropRotation = 0,
): { width: number; height: number } {
  const odd = normalizeRotation(rotation) % 180 !== 0
  return odd
    ? { width: naturalH, height: naturalW }
    : { width: naturalW, height: naturalH }
}

/** Escala base em que a imagem (já girada) cobre toda a janela sem sobrar borda vazia. */
export function coverScale(
  naturalW: number,
  naturalH: number,
  viewW: number,
  viewH: number,
  rotation: CropRotation = 0,
): number {
  if (naturalW <= 0 || naturalH <= 0 || viewW <= 0 || viewH <= 0) return 1
  const { width: rotW, height: rotH } = rotatedDimensions(naturalW, naturalH, rotation)
  return Math.max(viewW / rotW, viewH / rotH)
}

/** Limita o deslocamento do centro da imagem em relação ao centro da janela para nunca abrir buraco. */
export function clampOffset(
  offset: CropOffset,
  naturalW: number,
  naturalH: number,
  viewW: number,
  viewH: number,
  zoom: number,
  rotation: CropRotation = 0,
): CropOffset {
  if (naturalW <= 0 || naturalH <= 0 || viewW <= 0 || viewH <= 0) {
    return { x: 0, y: 0 }
  }
  const z = clampZoom(zoom)
  const { width: rotW, height: rotH } = rotatedDimensions(naturalW, naturalH, rotation)
  const scale = coverScale(naturalW, naturalH, viewW, viewH, rotation) * z
  const maxX = Math.max(0, (rotW * scale - viewW) / 2)
  const maxY = Math.max(0, (rotH * scale - viewH) / 2)
  const rawX = Number.isFinite(offset.x) ? offset.x : 0
  const rawY = Number.isFinite(offset.y) ? offset.y : 0
  const x = Math.max(-maxX, Math.min(maxX, rawX))
  const y = Math.max(-maxY, Math.min(maxY, rawY))
  return { x: x === 0 ? 0 : x, y: y === 0 ? 0 : y }
}

/** Ajusta o zoom preservando o ponto central da janela e aplicando o limite de cobertura. */
export function zoomKeepingCenter(
  prevZoom: number,
  nextZoom: number,
  offset: CropOffset,
  naturalW: number,
  naturalH: number,
  viewW: number,
  viewH: number,
  rotation: CropRotation = 0,
): { zoom: number; offset: CropOffset } {
  const z0 = clampZoom(prevZoom)
  const z1 = clampZoom(nextZoom)
  const ratio = z0 > 0 ? z1 / z0 : 1
  const scaledOffset = { x: offset.x * ratio, y: offset.y * ratio }
  return {
    zoom: z1,
    offset: clampOffset(scaledOffset, naturalW, naturalH, viewW, viewH, z1, rotation),
  }
}

/**
 * Calcula o retângulo visível na imagem de origem e o tamanho de saída (720x792 ou o tamanho real
 * do recorte quando menor, preservando 10:11).
 */
export function sourceRect(
  naturalW: number,
  naturalH: number,
  viewW: number,
  viewH: number,
  zoom: number,
  offset: CropOffset,
  rotation: CropRotation = 0,
): SourceCropRect {
  if (naturalW <= 0 || naturalH <= 0 || viewW <= 0 || viewH <= 0) {
    return {
      x: 0,
      y: 0,
      width: 0,
      height: 0,
      cropWidth: 0,
      cropHeight: 0,
      outWidth: TARGET_PORTRAIT_WIDTH,
      outHeight: TARGET_PORTRAIT_HEIGHT,
    }
  }

  const rot = normalizeRotation(rotation)
  const z = clampZoom(zoom)
  const clamped = clampOffset(offset, naturalW, naturalH, viewW, viewH, z, rot)
  const { width: rotW, height: rotH } = rotatedDimensions(naturalW, naturalH, rot)
  const totalScale = coverScale(naturalW, naturalH, viewW, viewH, rot) * z

  const cropWidth = viewW / totalScale
  const cropHeight = viewH / totalScale
  const rx = rotW / 2 - clamped.x / totalScale - cropWidth / 2
  const ry = rotH / 2 - clamped.y / totalScale - cropHeight / 2

  let x = rx
  let y = ry
  let width = cropWidth
  let height = cropHeight

  if (rot === 90) {
    x = ry
    y = naturalH - rx - cropWidth
    width = cropHeight
    height = cropWidth
  } else if (rot === 180) {
    x = naturalW - rx - cropWidth
    y = naturalH - ry - cropHeight
  } else if (rot === 270) {
    x = naturalW - ry - cropHeight
    y = rx
    width = cropHeight
    height = cropWidth
  }

  let outWidth = TARGET_PORTRAIT_WIDTH
  let outHeight = TARGET_PORTRAIT_HEIGHT
  if (cropWidth < TARGET_PORTRAIT_WIDTH || cropHeight < TARGET_PORTRAIT_HEIGHT) {
    const fitW = Math.min(cropWidth, (cropHeight * PORTRAIT_ASPECT_W) / PORTRAIT_ASPECT_H)
    outWidth = Math.max(1, Math.min(TARGET_PORTRAIT_WIDTH, Math.round(fitW)))
    outHeight = Math.max(
      1,
      Math.min(TARGET_PORTRAIT_HEIGHT, Math.round((outWidth * PORTRAIT_ASPECT_H) / PORTRAIT_ASPECT_W)),
    )
  }

  return {
    x: Math.max(0, x),
    y: Math.max(0, y),
    width: Math.min(naturalW, width),
    height: Math.min(naturalH, height),
    cropWidth,
    cropHeight,
    outWidth,
    outHeight,
  }
}
