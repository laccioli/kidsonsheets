const MAX_SIDE = 1280
const MAX_BYTES = 2 * 1024 * 1024
const TYPES = ['image/jpeg', 'image/png', 'image/webp']
export const PHOTO_TYPE_ERROR = 'Use uma imagem JPEG, PNG ou WebP.'

/** Arquivo colado ou arrastado que pode virar foto. */
export function isBoardPhoto(file: File): boolean {
  return TYPES.includes(file.type)
}

function toJpeg(canvas: HTMLCanvasElement, quality: number): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', quality))
}

/**
 * Redesenha a foto antes do envio: lado maior em até 1280 px, sempre em JPEG novo.
 * O arquivo original não sai do aparelho, e com ele ficam os metadados (como a localização).
 */
export async function shrinkBoardPhoto(file: Blob): Promise<Blob> {
  if (file.type && !TYPES.includes(file.type)) {
    throw new Error(PHOTO_TYPE_ERROR)
  }
  const url = URL.createObjectURL(file)
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image()
      el.onload = () => resolve(el)
      el.onerror = () => reject(new Error('Não foi possível ler a imagem selecionada.'))
      el.src = url
    })
    const scale = Math.min(1, MAX_SIDE / Math.max(img.naturalWidth, img.naturalHeight, 1))
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round(img.naturalWidth * scale))
    canvas.height = Math.max(1, Math.round(img.naturalHeight * scale))
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('Não foi possível ler a imagem selecionada.')
    // JPEG não tem transparência: sem o fundo, ela sairia preta.
    ctx.fillStyle = '#FFFFFF'
    ctx.fillRect(0, 0, canvas.width, canvas.height)
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height)

    let quality = 0.82
    let blob = await toJpeg(canvas, quality)
    while (blob && blob.size > MAX_BYTES && quality > 0.3) {
      quality -= 0.12
      blob = await toJpeg(canvas, quality)
    }
    if (!blob) throw new Error('Não foi possível ler a imagem selecionada.')
    return blob
  } finally {
    URL.revokeObjectURL(url)
  }
}

/** Imagem de uma foto que já está no quadro, para a cópia ter arquivo próprio. Só do próprio servidor. */
export async function readBoardPhoto(url: string | null): Promise<Blob> {
  const failed = new Error('Não foi possível copiar a foto.')
  if (!url?.startsWith('/api/')) throw failed
  try {
    const response = await fetch(url, { credentials: 'same-origin', redirect: 'error' })
    if (!response.ok) throw failed
    return await response.blob()
  } catch {
    throw failed
  }
}
