import { useId } from 'react'

/** Pontos de uma estrela de cinco pontas centrada em (cx, cy). */
function starPoints(cx: number, cy: number, outer: number, inner: number): string {
  const pts: string[] = []
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? outer : inner
    const a = -Math.PI / 2 + (i * Math.PI) / 5
    pts.push(`${(cx + Math.cos(a) * r).toFixed(2)},${(cy + Math.sin(a) * r).toFixed(2)}`)
  }
  return pts.join(' ')
}

const STAR = starPoints(32, 33, 13.5, 5.6)

/**
 * Moeda de fliperama (ficha dos anos 80) em SVG puro: borda serrilhada, chanfro, face de metal
 * escovado e uma estrela gravada em baixo-relevo. Acesa: dourado vibrante, reflexo e sombra.
 * Apagada: latão fosco, sem brilho nem sombra. Os ids dos gradientes são únicos por moeda.
 */
export function ArcadeCoin({ lit }: { lit: boolean }) {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '')
  const id = (name: string) => `${name}-${uid}`
  const ref = (name: string) => `url(#${id(name)})`

  return (
    <svg
      viewBox="0 0 64 64"
      className="w-full h-full overflow-visible"
      style={lit ? { filter: 'drop-shadow(0 3px 2.5px rgba(8, 2, 20, 0.55))' } : undefined}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={id('rim')} x1="0.1" y1="0" x2="0.9" y2="1">
          {lit ? (
            <>
              <stop offset="0" stopColor="#FFF0A8" />
              <stop offset="0.35" stopColor="#F5B91C" />
              <stop offset="0.7" stopColor="#C98A0A" />
              <stop offset="1" stopColor="#8A5A06" />
            </>
          ) : (
            <>
              <stop offset="0" stopColor="#8E897C" />
              <stop offset="0.5" stopColor="#6A665C" />
              <stop offset="1" stopColor="#4A463F" />
            </>
          )}
        </linearGradient>
        <linearGradient id={id('bevel')} x1="0.9" y1="1" x2="0.1" y2="0">
          {lit ? (
            <>
              <stop offset="0" stopColor="#FFE17A" />
              <stop offset="0.5" stopColor="#D79A10" />
              <stop offset="1" stopColor="#7C4F05" />
            </>
          ) : (
            <>
              <stop offset="0" stopColor="#6F6B61" />
              <stop offset="1" stopColor="#4B4740" />
            </>
          )}
        </linearGradient>
        <radialGradient id={id('face')} cx="0.38" cy="0.32" r="0.8">
          {lit ? (
            <>
              <stop offset="0" stopColor="#FFE680" />
              <stop offset="0.55" stopColor="#F2B01A" />
              <stop offset="1" stopColor="#CC8A0C" />
            </>
          ) : (
            <>
              <stop offset="0" stopColor="#7D7869" />
              <stop offset="1" stopColor="#605C52" />
            </>
          )}
        </radialGradient>
        <linearGradient id={id('engrave')} x1="0" y1="0" x2="1" y2="1">
          {lit ? (
            <>
              <stop offset="0" stopColor="#7A4B05" />
              <stop offset="1" stopColor="#B9800F" />
            </>
          ) : (
            <>
              <stop offset="0" stopColor="#3C3932" />
              <stop offset="1" stopColor="#57534A" />
            </>
          )}
        </linearGradient>
        <linearGradient id={id('spec')} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#FFFFFF" stopOpacity="0.8" />
          <stop offset="1" stopColor="#FFFFFF" stopOpacity="0" />
        </linearGradient>
        <pattern id={id('brush')} width="64" height="2.4" patternUnits="userSpaceOnUse" patternTransform="rotate(-24)">
          <rect width="64" height="0.7" y="0.2" fill="#FFFFFF" opacity={lit ? 0.3 : 0.1} />
          <rect width="64" height="0.5" y="1.4" fill="#3A2402" opacity={lit ? 0.16 : 0.12} />
        </pattern>
        <clipPath id={id('face-clip')}>
          <circle cx="32" cy="32" r="22" />
        </clipPath>
      </defs>

      {/* aro externo e serrilha */}
      <circle cx="32" cy="32" r="30" fill={ref('rim')} stroke={lit ? '#5E3A04' : '#2F2C27'} strokeWidth="1.3" />
      <circle
        cx="32"
        cy="32"
        r="28.2"
        fill="none"
        stroke={lit ? '#6F4505' : '#2F2C27'}
        strokeOpacity={lit ? 0.5 : 0.45}
        strokeWidth="1.5"
        strokeDasharray="1.1 1.7"
      />

      {/* chanfro interno: luz vem do alto à esquerda */}
      <circle cx="32" cy="32" r="25.4" fill={ref('bevel')} />
      <circle cx="32" cy="32" r="25.4" fill="none" stroke={lit ? '#4F3003' : '#2F2C27'} strokeOpacity="0.55" strokeWidth="0.8" />

      {/* face de metal escovado */}
      <circle cx="32" cy="32" r="22" fill={ref('face')} />
      <circle cx="32" cy="32" r="22" fill={ref('brush')} />

      {/* estrela gravada em baixo-relevo: borda de luz embaixo, sombra em cima */}
      <polygon
        points={STAR}
        transform="translate(0.9 1)"
        fill={lit ? '#FFEFA6' : '#8C877A'}
        opacity={lit ? 0.85 : 0.35}
      />
      <polygon
        points={STAR}
        fill={ref('engrave')}
        stroke={lit ? '#5E3A04' : '#2A2823'}
        strokeWidth="0.7"
        strokeLinejoin="round"
      />

      {lit && (
        <g clipPath={ref('face-clip')}>
          {/* reflexo especular */}
          <ellipse cx="23.5" cy="20.5" rx="12.5" ry="5.2" transform="rotate(-34 23.5 20.5)" fill={ref('spec')} opacity="0.55" />
          {/* fio de luz no aro */}
          <path d="M12 24 A21 21 0 0 1 28 11.5" fill="none" stroke="#FFFFFF" strokeOpacity="0.55" strokeWidth="1.3" strokeLinecap="round" />
        </g>
      )}
    </svg>
  )
}

const HEART_PATH =
  'M16 28.2 C16 28.2 3.2 20.6 3.2 11.6 C3.2 7.5 6.4 4.6 10.1 4.6 C12.7 4.6 14.9 6 16 8.2 C17.1 6 19.3 4.6 21.9 4.6 C25.6 4.6 28.8 7.5 28.8 11.6 C28.8 20.6 16 28.2 16 28.2 Z'

/** Coração de esmalte, parente da moeda: cheio tem brilho e sombra; vazio é só contorno apagado. */
export function ArcadeHeart({ filled }: { filled: boolean }) {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '')
  const gid = `heart-${uid}`
  return (
    <svg
      viewBox="0 0 32 32"
      className="w-full h-full overflow-visible"
      style={filled ? { filter: 'drop-shadow(0 2px 1.5px rgba(40, 6, 24, 0.45))' } : undefined}
      aria-hidden="true"
    >
      {filled && (
        <defs>
          <linearGradient id={gid} x1="0.15" y1="0" x2="0.85" y2="1">
            <stop offset="0" stopColor="#FF7FA3" />
            <stop offset="0.5" stopColor="#E5285E" />
            <stop offset="1" stopColor="#A5123F" />
          </linearGradient>
        </defs>
      )}
      <path
        d={HEART_PATH}
        fill={filled ? `url(#${gid})` : 'rgba(90, 70, 110, 0.1)'}
        stroke={filled ? '#6E0B2E' : '#9A8CA8'}
        strokeWidth={filled ? 1.6 : 1.5}
        strokeDasharray={filled ? undefined : '2.4 2.2'}
        strokeLinejoin="round"
      />
      {filled && (
        <>
          <path
            d={HEART_PATH}
            transform="translate(16 16) scale(0.8) translate(-16 -16)"
            fill="none"
            stroke="#FFC2D2"
            strokeOpacity="0.55"
            strokeWidth="0.9"
          />
          <ellipse cx="10.4" cy="10.2" rx="3.6" ry="2" transform="rotate(-38 10.4 10.2)" fill="#FFFFFF" opacity="0.65" />
        </>
      )}
    </svg>
  )
}
