const MAX_PORTRAIT_DIMENSION = 800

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
