import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react'
import { AlertCircle, Loader2, Minus, Plus, RefreshCcw, RotateCw } from 'lucide-react'
import {
  clampOffset,
  clampZoom,
  coverScale,
  MAX_CROP_ZOOM,
  MIN_CROP_ZOOM,
  normalizeRotation,
  zoomKeepingCenter,
  type CropOffset,
  type CropRotation,
} from '../../../lib/crop'
import { renderPortraitCrop } from '../../../lib/image'
import { MenuDialog } from './MenuDialog'

interface PortraitCropDialogProps {
  file: File
  onCancel: () => void
  onConfirm: (blob: Blob, filename: string) => Promise<void> | void
}

interface LoadedImageState {
  url: string | null
  naturalW: number
  naturalH: number
  error: string | null
}

interface CropViewState {
  zoom: number
  rotation: CropRotation
  offset: CropOffset
}

const DEFAULT_STAGE_W = 320
const DEFAULT_STAGE_H = 320

export function PortraitCropDialog({ file, onCancel, onConfirm }: PortraitCropDialogProps) {
  const [loaded, setLoaded] = useState<LoadedImageState>({
    url: null,
    naturalW: 0,
    naturalH: 0,
    error: null,
  })
  const [view, setView] = useState<CropViewState>({
    zoom: 1,
    rotation: 0,
    offset: { x: 0, y: 0 },
  })
  const [stageSize, setStageSize] = useState<{ w: number; h: number }>({
    w: DEFAULT_STAGE_W,
    h: DEFAULT_STAGE_H,
  })
  const [saving, setSaving] = useState(false)
  const [saveErr, setSaveErr] = useState<string | null>(null)

  const stageRef = useRef<HTMLDivElement | null>(null)
  const loadedImgRef = useRef<HTMLImageElement | null>(null)
  const pointersRef = useRef<Map<number, { x: number; y: number }>>(new Map())
  const gestureRef = useRef<{ center: { x: number; y: number }; dist: number }>({
    center: { x: 0, y: 0 },
    dist: 0,
  })
  const latestDimsRef = useRef({
    naturalW: 0,
    naturalH: 0,
    viewW: DEFAULT_STAGE_W,
    viewH: DEFAULT_STAGE_H,
  })

  useEffect(() => {
    latestDimsRef.current = {
      naturalW: loaded.naturalW,
      naturalH: loaded.naturalH,
      viewW: stageSize.w,
      viewH: stageSize.h,
    }
  }, [loaded.naturalW, loaded.naturalH, stageSize.w, stageSize.h])

  useEffect(() => {
    let cancelled = false
    const objectUrl = URL.createObjectURL(file)
    const img = new Image()
    img.onload = () => {
      if (cancelled) return
      if (img.naturalWidth <= 0 || img.naturalHeight <= 0) {
        loadedImgRef.current = null
        setLoaded({
          url: null,
          naturalW: 0,
          naturalH: 0,
          error: 'Não foi possível ler a imagem selecionada.',
        })
        return
      }
      loadedImgRef.current = img
      setLoaded({
        url: objectUrl,
        naturalW: img.naturalWidth,
        naturalH: img.naturalHeight,
        error: null,
      })
    }
    img.onerror = () => {
      if (cancelled) return
      loadedImgRef.current = null
      setLoaded({
        url: null,
        naturalW: 0,
        naturalH: 0,
        error: 'Não foi possível ler a imagem selecionada.',
      })
    }
    img.src = objectUrl
    return () => {
      cancelled = true
      loadedImgRef.current = null
      URL.revokeObjectURL(objectUrl)
    }
  }, [file])

  useEffect(() => {
    const el = stageRef.current
    if (!el) return
    const updateSize = () => {
      if (el.clientWidth > 0 && el.clientHeight > 0) {
        setStageSize((prev) =>
          prev.w === el.clientWidth && prev.h === el.clientHeight
            ? prev
            : { w: el.clientWidth, h: el.clientHeight },
        )
      }
    }
    updateSize()
    const observer = new ResizeObserver(updateSize)
    observer.observe(el)
    return () => observer.disconnect()
  }, [loaded.error])

  const setZoomValue = useCallback((targetZoom: number) => {
    const { naturalW, naturalH, viewW, viewH } = latestDimsRef.current
    setView((prev) => {
      const next = zoomKeepingCenter(
        prev.zoom,
        targetZoom,
        prev.offset,
        naturalW,
        naturalH,
        viewW,
        viewH,
        prev.rotation,
      )
      return { ...prev, zoom: next.zoom, offset: next.offset }
    })
  }, [])

  const stepZoomByDelta = useCallback((delta: number) => {
    const { naturalW, naturalH, viewW, viewH } = latestDimsRef.current
    setView((prev) => {
      const next = zoomKeepingCenter(
        prev.zoom,
        prev.zoom + delta,
        prev.offset,
        naturalW,
        naturalH,
        viewW,
        viewH,
        prev.rotation,
      )
      return { ...prev, zoom: next.zoom, offset: next.offset }
    })
  }, [])

  const stepZoomByFactor = useCallback((factor: number) => {
    const { naturalW, naturalH, viewW, viewH } = latestDimsRef.current
    setView((prev) => {
      const next = zoomKeepingCenter(
        prev.zoom,
        prev.zoom * factor,
        prev.offset,
        naturalW,
        naturalH,
        viewW,
        viewH,
        prev.rotation,
      )
      return { ...prev, zoom: next.zoom, offset: next.offset }
    })
  }, [])

  useEffect(() => {
    const el = stageRef.current
    if (!el || loaded.error) return
    const onWheel = (ev: WheelEvent) => {
      ev.preventDefault()
      ev.stopPropagation()
      if (ev.deltaY === 0) return
      const factor = ev.deltaY < 0 ? 1.1 : 1 / 1.1
      stepZoomByFactor(factor)
    }
    el.addEventListener('wheel', onWheel, { passive: false })
    return () => el.removeEventListener('wheel', onWheel)
  }, [loaded.error, stepZoomByFactor])

  const syncGestureAnchor = () => {
    const pts = Array.from(pointersRef.current.values())
    if (pts.length === 0) {
      gestureRef.current = { center: { x: 0, y: 0 }, dist: 0 }
    } else if (pts.length === 1) {
      gestureRef.current = { center: { x: pts[0].x, y: pts[0].y }, dist: 0 }
    } else {
      const [a, b] = pts
      gestureRef.current = {
        center: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 },
        dist: Math.hypot(b.x - a.x, b.y - a.y),
      }
    }
  }

  const handlePointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (saving || !loaded.url) return
    if (e.pointerType === 'mouse' && e.button !== 0) return
    stageRef.current?.focus({ preventScroll: true })
    e.currentTarget.setPointerCapture(e.pointerId)
    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
    syncGestureAnchor()
  }

  const handlePointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!pointersRef.current.has(e.pointerId) || saving || !loaded.url) return
    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
    const pts = Array.from(pointersRef.current.values())
    const { naturalW, naturalH, viewW, viewH } = latestDimsRef.current

    if (pts.length === 1) {
      const dx = pts[0].x - gestureRef.current.center.x
      const dy = pts[0].y - gestureRef.current.center.y
      gestureRef.current.center = { x: pts[0].x, y: pts[0].y }
      if (dx === 0 && dy === 0) return
      setView((prev) => ({
        ...prev,
        offset: clampOffset(
          { x: prev.offset.x + dx, y: prev.offset.y + dy },
          naturalW,
          naturalH,
          viewW,
          viewH,
          prev.zoom,
          prev.rotation,
        ),
      }))
    } else if (pts.length >= 2) {
      const [a, b] = pts
      const nextCenter = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }
      const nextDist = Math.hypot(b.x - a.x, b.y - a.y)
      const prevCenter = gestureRef.current.center
      const prevDist = gestureRef.current.dist
      const dx = nextCenter.x - prevCenter.x
      const dy = nextCenter.y - prevCenter.y
      gestureRef.current = { center: nextCenter, dist: nextDist }

      setView((prev) => {
        const factor = prevDist > 4 && nextDist > 4 ? nextDist / prevDist : 1
        const z1 = clampZoom(prev.zoom * factor)
        const ratio = prev.zoom > 0 ? z1 / prev.zoom : 1
        const nextOffset = clampOffset(
          { x: prev.offset.x * ratio + dx, y: prev.offset.y * ratio + dy },
          naturalW,
          naturalH,
          viewW,
          viewH,
          z1,
          prev.rotation,
        )
        return { ...prev, zoom: z1, offset: nextOffset }
      })
    }
  }

  const handlePointerEnd = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!pointersRef.current.has(e.pointerId)) return
    pointersRef.current.delete(e.pointerId)
    syncGestureAnchor()
  }

  const handleRotate = () => {
    const { naturalW, naturalH, viewW, viewH } = latestDimsRef.current
    setView((prev) => {
      const nextRot = normalizeRotation(prev.rotation + 90)
      const rotatedOffset = { x: -prev.offset.y, y: prev.offset.x }
      return {
        ...prev,
        rotation: nextRot,
        offset: clampOffset(
          rotatedOffset,
          naturalW,
          naturalH,
          viewW,
          viewH,
          prev.zoom,
          nextRot,
        ),
      }
    })
  }

  const handleReset = () => {
    setView({ zoom: 1, rotation: 0, offset: { x: 0, y: 0 } })
  }

  const clampedOffset =
    loaded.naturalW > 0 && loaded.naturalH > 0
      ? clampOffset(
          view.offset,
          loaded.naturalW,
          loaded.naturalH,
          stageSize.w,
          stageSize.h,
          view.zoom,
          view.rotation,
        )
      : { x: 0, y: 0 }

  const handleConfirm = async () => {
    if (saving || !loaded.url || loaded.error) return
    setSaveErr(null)
    setSaving(true)
    try {
      const { blob, filename } = await renderPortraitCrop(
        file,
        {
          viewW: stageSize.w,
          viewH: stageSize.h,
          zoom: view.zoom,
          offset: clampedOffset,
          rotation: view.rotation,
        },
        loadedImgRef.current,
      )
      await onConfirm(blob, filename)
    } catch (err) {
      setSaveErr(
        err instanceof Error ? err.message : 'Não foi possível gerar o recorte da imagem.',
      )
      setSaving(false)
    }
  }

  const handleStageKeyDown = (e: ReactKeyboardEvent<HTMLDivElement>) => {
    if (saving || !loaded.url) return
    const { naturalW, naturalH, viewW, viewH } = latestDimsRef.current

    if (e.key === 'Enter') {
      e.preventDefault()
      void handleConfirm()
      return
    }
    if (e.key === '+' || e.key === '=') {
      e.preventDefault()
      stepZoomByDelta(0.1)
      return
    }
    if (e.key === '-' || e.key === '_') {
      e.preventDefault()
      stepZoomByDelta(-0.1)
      return
    }

    let dx = 0
    let dy = 0
    if (e.key === 'ArrowLeft') dx = -10
    else if (e.key === 'ArrowRight') dx = 10
    else if (e.key === 'ArrowUp') dy = -10
    else if (e.key === 'ArrowDown') dy = 10

    if (dx !== 0 || dy !== 0) {
      e.preventDefault()
      setView((prev) => ({
        ...prev,
        offset: clampOffset(
          { x: prev.offset.x + dx, y: prev.offset.y + dy },
          naturalW,
          naturalH,
          viewW,
          viewH,
          prev.zoom,
          prev.rotation,
        ),
      }))
    }
  }

  const totalScale =
    loaded.naturalW > 0 && loaded.naturalH > 0
      ? coverScale(loaded.naturalW, loaded.naturalH, stageSize.w, stageSize.h, view.rotation) *
        view.zoom
      : 1

  const roundedOffsetX = Math.round(clampedOffset.x) || 0
  const roundedOffsetY = Math.round(clampedOffset.y) || 0

  return (
    <MenuDialog
      kicker="Retrato do personagem"
      title="Ajustar foto"
      testId="portrait-crop-dialog"
      widthClass="max-w-md"
      onClose={() => {
        if (!saving) onCancel()
      }}
      footer={
        <div className="flex items-center justify-end gap-2.5">
          <button
            type="button"
            data-testid="portrait-crop-cancel"
            disabled={saving}
            onClick={onCancel}
            className="min-h-[42px] px-4 py-1.5 rounded-lg border-2 border-[#17111F] bg-[#FAF5EC] hover:bg-[#FFFDF7] disabled:opacity-50 text-[15px] font-bold text-[#17111F] cursor-pointer focus-visible:outline-2 focus-visible:outline-[#E5348B]"
          >
            Cancelar
          </button>
          {!loaded.error && (
            <button
              type="button"
              data-testid="portrait-crop-save"
              disabled={saving || !loaded.url}
              onClick={() => void handleConfirm()}
              className="min-h-[42px] inline-flex items-center justify-center gap-2 px-5 py-1.5 rounded-lg border-2 border-[#17111F] bg-[#F2C230] hover:bg-[#F7CF52] disabled:opacity-50 font-display text-lg uppercase tracking-wider text-[#17111F] shadow-[2px_2px_0_#17111F] cursor-pointer focus-visible:outline-2 focus-visible:outline-[#E5348B]"
            >
              {saving && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />}
              <span>{saving ? 'Enviando...' : 'Usar foto'}</span>
            </button>
          )}
        </div>
      }
    >
      <div className="p-4 flex flex-col items-center gap-3.5">
        {loaded.error ? (
          <div
            role="alert"
            className="w-full flex items-start gap-2.5 rounded-lg border-2 border-[#B8282E] bg-[#FDECEB] px-3.5 py-3 text-[15px] font-semibold text-[#7A181D]"
          >
            <AlertCircle className="w-5 h-5 mt-0.5 shrink-0 text-[#B8282E]" aria-hidden="true" />
            <span>{loaded.error}</span>
          </div>
        ) : (
          <>
            <div
              ref={stageRef}
              data-testid="portrait-crop-stage"
              data-autofocus=""
              data-zoom={view.zoom.toFixed(2)}
              data-rotation={String(view.rotation)}
              data-offset-x={String(roundedOffsetX)}
              data-offset-y={String(roundedOffsetY)}
              tabIndex={0}
              aria-label="Janela de recorte do retrato (10 por 11). Arraste para mover, use setas do teclado ou ajuste o zoom."
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerEnd}
              onPointerCancel={handlePointerEnd}
              onLostPointerCapture={handlePointerEnd}
              onKeyDown={handleStageKeyDown}
              className="kob-crop-stage max-lg:landscape:max-w-[44dvh] cursor-grab active:cursor-grabbing focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-[#E5348B]"
            >
              {loaded.url ? (
                <img
                  src={loaded.url}
                  alt="Pré-visualização do recorte"
                  draggable={false}
                  style={{
                    position: 'absolute',
                    left: '50%',
                    top: '50%',
                    width: `${loaded.naturalW}px`,
                    height: `${loaded.naturalH}px`,
                    marginLeft: `${-loaded.naturalW / 2}px`,
                    marginTop: `${-loaded.naturalH / 2}px`,
                    maxWidth: 'none',
                    maxHeight: 'none',
                    transformOrigin: 'center center',
                    transform: `translate(${clampedOffset.x}px, ${clampedOffset.y}px) rotate(${view.rotation}deg) scale(${totalScale})`,
                  }}
                  className="pointer-events-none select-none"
                />
              ) : (
                <div className="absolute inset-0 flex items-center justify-center">
                  <Loader2 className="w-6 h-6 animate-spin text-[#F2C230]" aria-hidden="true" />
                </div>
              )}
            </div>

            <div className="w-full max-w-[324px] flex items-center gap-1.5">
              <button
                type="button"
                data-testid="portrait-crop-zoom-out"
                aria-label="Diminuir zoom"
                title="Diminuir zoom"
                disabled={!loaded.url || saving || view.zoom <= MIN_CROP_ZOOM}
                onClick={() => stepZoomByDelta(-0.2)}
                className="h-[34px] w-[34px] max-lg:h-11 max-lg:w-11 shrink-0 inline-flex items-center justify-center rounded-md border-2 border-[#17111F] bg-[#FAF5EC] hover:bg-[#F2C230] disabled:opacity-40 text-[#17111F] cursor-pointer p-0 focus-visible:outline-2 focus-visible:outline-[#E5348B]"
              >
                <Minus className="w-4 h-4" aria-hidden="true" />
              </button>

              <input
                data-testid="portrait-crop-zoom"
                type="range"
                min={MIN_CROP_ZOOM}
                max={MAX_CROP_ZOOM}
                step={0.01}
                aria-label="Zoom"
                disabled={!loaded.url || saving}
                value={view.zoom}
                onChange={(e) => setZoomValue(Number.parseFloat(e.target.value))}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault()
                    void handleConfirm()
                  }
                }}
                className="kob-crop-range flex-1 min-w-0"
              />

              <button
                type="button"
                data-testid="portrait-crop-zoom-in"
                aria-label="Aumentar zoom"
                title="Aumentar zoom"
                disabled={!loaded.url || saving || view.zoom >= MAX_CROP_ZOOM}
                onClick={() => stepZoomByDelta(0.2)}
                className="h-[34px] w-[34px] max-lg:h-11 max-lg:w-11 shrink-0 inline-flex items-center justify-center rounded-md border-2 border-[#17111F] bg-[#FAF5EC] hover:bg-[#F2C230] disabled:opacity-40 text-[#17111F] cursor-pointer p-0 focus-visible:outline-2 focus-visible:outline-[#E5348B]"
              >
                <Plus className="w-4 h-4" aria-hidden="true" />
              </button>

              <button
                type="button"
                data-testid="portrait-crop-rotate"
                aria-label="Girar 90 graus"
                title="Girar 90°"
                disabled={!loaded.url || saving}
                onClick={handleRotate}
                className="h-[34px] w-[34px] max-lg:h-11 max-lg:w-11 shrink-0 inline-flex items-center justify-center rounded-md border-2 border-[#17111F] bg-[#FAF5EC] hover:bg-[#F2C230] disabled:opacity-40 text-[#17111F] cursor-pointer p-0 focus-visible:outline-2 focus-visible:outline-[#E5348B]"
              >
                <RotateCw className="w-4 h-4" aria-hidden="true" />
              </button>

              <button
                type="button"
                data-testid="portrait-crop-reset"
                aria-label="Recomeçar enquadramento"
                title="Recomeçar"
                disabled={!loaded.url || saving}
                onClick={handleReset}
                className="h-[34px] w-[34px] max-lg:h-11 max-lg:w-11 shrink-0 inline-flex items-center justify-center rounded-md border-2 border-[#17111F] bg-[#FAF5EC] hover:bg-[#F2C230] disabled:opacity-40 text-[#17111F] cursor-pointer p-0 focus-visible:outline-2 focus-visible:outline-[#E5348B]"
              >
                <RefreshCcw className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            {saveErr && (
              <p role="alert" className="text-xs font-bold text-[#B8282E] text-center">
                {saveErr}
              </p>
            )}
          </>
        )}
      </div>
    </MenuDialog>
  )
}
