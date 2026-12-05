import {
  clampOffset,
  clampZoom,
  coverScale,
  normalizeRotation,
  sourceRect,
  type CropOffset,
  type CropRotation,
} from './crop'

const MAX_PORTRAIT_DIMENSION = 800
const MAX_PORTRAIT_BYTES = 2 * 1024 * 1024

export interface PortraitCropParams {
  viewW: number
  viewH: number
  zoom: number
  offset: CropOffset
  rotation: CropRotation
}

function canvasToBlob(
  canvas: HTMLCanvasElement,
  type: string,
  quality?: number,
): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob(resolve, type, quality))
}

export async function renderPortraitCrop(
  file: File,
  params: PortraitCropParams,
  loadedImg?: HTMLImageElement | null,
): Promise<{ blob: Blob; filename: string }> {
  let objectUrl: string | null = null
  try {
    const img =
      loadedImg && loadedImg.complete && loadedImg.naturalWidth > 0
        ? loadedImg
        : await new Promise<HTMLImageElement>((resolve, reject) => {
            objectUrl = URL.createObjectURL(file)
            const el = new Image()
            el.onload = () => resolve(el)
            el.onerror = () => reject(new Error('Não foi possível ler a imagem selecionada.'))
            el.src = objectUrl
          })

    const naturalW = img.naturalWidth
    const naturalH = img.naturalHeight
    const rot = normalizeRotation(params.rotation)
    const z = clampZoom(params.zoom)
    const viewW = params.viewW > 0 ? params.viewW : 320
    const viewH = params.viewH > 0 ? params.viewH : 320
    const clamped = clampOffset(params.offset, naturalW, naturalH, viewW, viewH, z, rot)
    const rect = sourceRect(naturalW, naturalH, viewW, viewH, z, clamped, rot)

    const canvas = document.createElement('canvas')
    canvas.width = rect.outWidth
    canvas.height = rect.outHeight
    const ctx = canvas.getContext('2d')
    if (!ctx) {
      throw new Error('Não foi possível gerar o recorte da imagem.')
    }

    ctx.imageSmoothingEnabled = true
    ctx.imageSmoothingQuality = 'high'

    const totalScale = coverScale(naturalW, naturalH, viewW, viewH, rot) * z
    const kx = rect.outWidth / viewW
    const ky = rect.outHeight / viewH

    ctx.save()
    ctx.translate(rect.outWidth / 2 + clamped.x * kx, rect.outHeight / 2 + clamped.y * ky)
    ctx.rotate((rot * Math.PI) / 180)
    ctx.scale(totalScale * kx, totalScale * ky)
    ctx.drawImage(img, -naturalW / 2, -naturalH / 2, naturalW, naturalH)
    ctx.restore()

    if (file.type === 'image/png') {
      const pngBlob = await canvasToBlob(canvas, 'image/png')
      if (pngBlob && pngBlob.size <= MAX_PORTRAIT_BYTES) {
        return { blob: pngBlob, filename: 'portrait.png' }
      }
    }

    let webpBlob = await canvasToBlob(canvas, 'image/webp', 0.88)
    if (webpBlob && webpBlob.size > MAX_PORTRAIT_BYTES) {
      webpBlob = await canvasToBlob(canvas, 'image/webp', 0.72)
    }
    if (!webpBlob) {
      throw new Error('Não foi possível gerar o recorte da imagem.')
    }
    return { blob: webpBlob, filename: 'portrait.webp' }
  } finally {
    if (objectUrl) URL.revokeObjectURL(objectUrl)
  }
}

export async function resizePortraitFile(file: File): Promise<{ blob: Blob; filename: string }> {
  const imageUrl = URL.createObjectURL(file)
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image()
      el.onload = () => resolve(el)
      el.onerror = () => reject(new Error('Não foi possível ler a imagem selecionada.'))
      el.src = imageUrl
    })

    const longest = Math.max(img.naturalWidth, img.naturalHeight)
    const scale = longest > MAX_PORTRAIT_DIMENSION ? MAX_PORTRAIT_DIMENSION / longest : 1
    const width = Math.max(1, Math.round(img.naturalWidth * scale))
    const height = Math.max(1, Math.round(img.naturalHeight * scale))

    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    const ctx = canvas.getContext('2d')
    if (!ctx) {
      return { blob: file, filename: file.name }
    }
    ctx.drawImage(img, 0, 0, width, height)

    const preferredType = file.type === 'image/png' ? 'image/png' : 'image/webp'
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, preferredType, 0.88),
    )

    if (!blob) {
      return { blob: file, filename: file.name }
    }

    const ext = preferredType === 'image/png' ? 'png' : 'webp'
    return { blob, filename: `portrait.${ext}` }
  } finally {
    URL.revokeObjectURL(imageUrl)
  }
}

export async function fetchImageAsDataUrl(url: string): Promise<string | null> {
  try {
    const res = await fetch(url, { credentials: 'same-origin' })
    if (!res.ok) return null
    const blob = await res.blob()
    return await new Promise<string | null>((resolve) => {
      const reader = new FileReader()
      reader.onloadend = () => resolve(typeof reader.result === 'string' ? reader.result : null)
      reader.onerror = () => resolve(null)
      reader.readAsDataURL(blob)
    })
  } catch {
    return null
  }
}

export async function dataUrlToBlob(dataUrl: string): Promise<{ blob: Blob; filename: string }> {
  // Decodifica à mão: `fetch(dataUrl)` é barrado pela CSP de produção (connect-src 'self').
  const match = /^data:([^;,]+)?(;base64)?,(.*)$/s.exec(dataUrl)
  if (!match) throw new Error('Retrato inválido no arquivo importado.')
  const mime = match[1] || 'application/octet-stream'
  const payload = match[2] ? atob(match[3]) : decodeURIComponent(match[3])
  const bytes = new Uint8Array(payload.length)
  for (let i = 0; i < payload.length; i += 1) bytes[i] = payload.charCodeAt(i)
  const blob = new Blob([bytes], { type: mime })
  const ext = blob.type.includes('png') ? 'png' : blob.type.includes('jpeg') ? 'jpg' : 'webp'
  return { blob, filename: `portrait.${ext}` }
}
