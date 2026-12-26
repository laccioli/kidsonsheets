import { memo, useId } from 'react'

const HEART_PATH =
  'M16 28.2 C16 28.2 3.2 20.6 3.2 11.6 C3.2 7.5 6.4 4.6 10.1 4.6 C12.7 4.6 14.9 6 16 8.2 C17.1 6 19.3 4.6 21.9 4.6 C25.6 4.6 28.8 7.5 28.8 11.6 C28.8 20.6 16 28.2 16 28.2 Z'

const SKULL_PATH =
  'M16 3.8 C9.6 3.8 5.2 8.2 5.2 13.8 C5.2 17.2 6.9 19.7 9.4 21.2 L9.4 25.8 C9.4 26.9 10.3 27.8 11.4 27.8 L20.6 27.8 C21.7 27.8 22.6 26.9 22.6 25.8 L22.6 21.2 C25.1 19.7 26.8 17.2 26.8 13.8 C26.8 8.2 22.4 3.8 16 3.8 Z'

/** Coração de esmalte: cheio tem brilho e sombra; vazio é só contorno apagado. */
export const ArcadeHeart = memo(function ArcadeHeart({ filled }: { filled: boolean }) {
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
})

/** Caveira irmã do coração: mesmo traço, mesma sombra, mesmo brilho; vazia é só contorno tracejado. */
export const ArcadeSkull = memo(function ArcadeSkull({ filled }: { filled: boolean }) {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '')
  const gid = `skull-${uid}`
  const ink = '#2A1B3D'
  return (
    <svg
      viewBox="0 0 32 32"
      className="w-full h-full overflow-visible"
      style={filled ? { filter: 'drop-shadow(0 2px 1.5px rgba(30, 14, 44, 0.45))' } : undefined}
      aria-hidden="true"
    >
      {filled && (
        <defs>
          <linearGradient id={gid} x1="0.15" y1="0" x2="0.85" y2="1">
            <stop offset="0" stopColor="#FFFBEF" />
            <stop offset="0.55" stopColor="#E6DAB8" />
            <stop offset="1" stopColor="#B9A77E" />
          </linearGradient>
        </defs>
      )}
      <path
        d={SKULL_PATH}
        fill={filled ? `url(#${gid})` : 'rgba(90, 70, 110, 0.1)'}
        stroke={filled ? ink : '#9A8CA8'}
        strokeWidth={filled ? 1.6 : 1.5}
        strokeDasharray={filled ? undefined : '2.4 2.2'}
        strokeLinejoin="round"
      />
      {filled ? (
        <>
          <circle cx="11.6" cy="14.2" r="3" fill={ink} />
          <circle cx="20.4" cy="14.2" r="3" fill={ink} />
          <path d="M16 17.6 L14.5 20.6 L17.5 20.6 Z" fill={ink} strokeLinejoin="round" stroke={ink} strokeWidth="0.8" />
          <path d="M13.2 24.2 V27.6 M16 24.2 V27.6 M18.8 24.2 V27.6" stroke={ink} strokeWidth="1.3" strokeLinecap="round" />
          <ellipse cx="10.2" cy="8.6" rx="3.2" ry="1.8" transform="rotate(-38 10.2 8.6)" fill="#FFFFFF" opacity="0.7" />
        </>
      ) : (
        <>
          <circle cx="11.6" cy="14.2" r="2.6" fill="none" stroke="#9A8CA8" strokeWidth="1.2" />
          <circle cx="20.4" cy="14.2" r="2.6" fill="none" stroke="#9A8CA8" strokeWidth="1.2" />
        </>
      )}
    </svg>
  )
})
