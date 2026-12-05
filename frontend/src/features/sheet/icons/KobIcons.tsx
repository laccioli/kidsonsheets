interface IconProps {
  className?: string
}

const INK = '#17111F'

/** Aba 1: Carteirinha / Página de Anuário */
export function TabDetailsIcon({ className = 'w-6 h-6' }: IconProps) {
  return (
    <svg viewBox="0 0 40 40" className={className} aria-hidden="true">
      <rect x="5" y="7" width="31" height="27" rx="3" fill={INK} opacity="0.85" />
      <rect
        x="4"
        y="5"
        width="30"
        height="27"
        rx="3"
        fill="#FFFDF7"
        stroke={INK}
        strokeWidth="2.4"
      />
      <rect x="4" y="5" width="30" height="7" rx="2" fill="#A77BD9" stroke={INK} strokeWidth="2.2" />
      <rect x="8" y="15" width="9" height="11" rx="1.5" fill="#3FB5A8" stroke={INK} strokeWidth="2" />
      <circle cx="12.5" cy="19" r="2.2" fill="#FFFDF7" stroke={INK} strokeWidth="1.6" />
      <path d="M9.5 25.5c.8-2.2 5.2-2.2 6 0" fill="#FFFDF7" stroke={INK} strokeWidth="1.6" />
      <line x1="20" y1="17" x2="30" y2="17" stroke={INK} strokeWidth="2.2" strokeLinecap="round" />
      <line x1="20" y1="21.5" x2="29" y2="21.5" stroke={INK} strokeWidth="2" strokeLinecap="round" />
      <polygon
        points="27,24 28.2,26.4 30.8,26.8 28.9,28.6 29.4,31.2 27,29.9 24.6,31.2 25.1,28.6 23.2,26.8 25.8,26.4"
        fill="#F2C230"
        stroke={INK}
        strokeWidth="1.4"
        strokeLinejoin="round"
      />
    </svg>
  )
}

/** Aba 2: Mochila Escolar Anos 80 */
export function TabBackpackIcon({ className = 'w-6 h-6' }: IconProps) {
  return (
    <svg viewBox="0 0 40 40" className={className} aria-hidden="true">
      <path d="M15 8c0-3 10-3 10 0" fill="none" stroke={INK} strokeWidth="2.8" strokeLinecap="round" />
      <rect x="8" y="10" width="25" height="26" rx="8" fill={INK} opacity="0.85" />
      <path
        d="M8 17c0-5.5 4.5-9 12-9s12 3.5 12 9v15a3 3 0 0 1-3 3H11a3 3 0 0 1-3-3V17z"
        fill="#EF5B5B"
        stroke={INK}
        strokeWidth="2.4"
      />
      <path
        d="M9 17h22v4H9z"
        fill="#C93838"
      />
      <rect
        x="12"
        y="21"
        width="16"
        height="11"
        rx="2.5"
        fill="#F2C230"
        stroke={INK}
        strokeWidth="2.2"
      />
      <line x1="14" y1="25" x2="26" y2="25" stroke={INK} strokeWidth="2" strokeLinecap="round" />
      <rect x="18.5" y="14" width="3" height="6" rx="1" fill="#3FB5A8" stroke={INK} strokeWidth="1.8" />
    </svg>
  )
}

/** Aba 3: Dois Walkie-Talkies / Sinal de Amizade */
export function TabRelationshipsIcon({ className = 'w-6 h-6' }: IconProps) {
  return (
    <svg viewBox="0 0 40 40" className={className} aria-hidden="true">
      {/* Ondas de rádio */}
      <path d="M17 9c2-2 4-2 6 0" fill="none" stroke="#E5348B" strokeWidth="2.2" strokeLinecap="round" />
      <path d="M15 6c3.2-3 6.8-3 10 0" fill="none" stroke="#F2C230" strokeWidth="2" strokeLinecap="round" />
      {/* Rádio esquerdo */}
      <line x1="11" y1="7" x2="10" y2="15" stroke={INK} strokeWidth="2.4" strokeLinecap="round" />
      <rect
        x="5"
        y="14"
        width="12"
        height="21"
        rx="2.5"
        transform="rotate(-7 11 24)"
        fill="#3FB5A8"
        stroke={INK}
        strokeWidth="2.3"
      />
      <rect
        x="7.5"
        y="17"
        width="7"
        height="6"
        rx="1"
        transform="rotate(-7 11 20)"
        fill="#FFFDF7"
        stroke={INK}
        strokeWidth="1.6"
      />
      {/* Rádio direito */}
      <line x1="29" y1="7" x2="30" y2="15" stroke={INK} strokeWidth="2.4" strokeLinecap="round" />
      <rect
        x="23"
        y="14"
        width="12"
        height="21"
        rx="2.5"
        transform="rotate(7 29 24)"
        fill="#A77BD9"
        stroke={INK}
        strokeWidth="2.3"
      />
      <rect
        x="25.5"
        y="17"
        width="7"
        height="6"
        rx="1"
        transform="rotate(7 29 20)"
        fill="#F2C230"
        stroke={INK}
        strokeWidth="1.6"
      />
    </svg>
  )
}

/** Aba 4: Caderno Espiral com Caneta */
export function TabNotebookIcon({ className = 'w-6 h-6' }: IconProps) {
  return (
    <svg viewBox="0 0 40 40" className={className} aria-hidden="true">
      <rect x="9" y="7" width="23" height="29" rx="2.5" fill={INK} opacity="0.85" />
      <rect
        x="8"
        y="5"
        width="22"
        height="29"
        rx="2.5"
        fill="#F2C230"
        stroke={INK}
        strokeWidth="2.4"
      />
      <rect x="8" y="5" width="5" height="29" fill="#6B3FA0" stroke={INK} strokeWidth="2" />
      <rect x="15" y="11" width="11" height="7" rx="1" fill="#FFFDF7" stroke={INK} strokeWidth="1.8" />
      {[9, 14, 19, 24, 29].map((y) => (
        <line key={y} x1="5" y1={y} x2="10" y2={y} stroke={INK} strokeWidth="2.2" strokeLinecap="round" />
      ))}
      {/* Caneta inclinada */}
      <g transform="rotate(28 30 22)">
        <rect x="28" y="9" width="4.5" height="21" rx="1.2" fill="#E5348B" stroke={INK} strokeWidth="2" />
        <polygon points="28,30 32.5,30 30.25,35" fill="#FFFDF7" stroke={INK} strokeWidth="1.8" strokeLinejoin="round" />
      </g>
    </svg>
  )
}

/** Bloco: Bicicleta BMX com Facho de Farol */
export function BikeBlockIcon({ damaged = false, className = 'w-9 h-9' }: IconProps & { damaged?: boolean }) {
  return (
    <svg viewBox="0 0 48 40" className={className} aria-hidden="true">
      {/* Facho de farol quando inteira */}
      {!damaged && (
        <polygon
          points="35,14 48,7 48,23"
          fill="#F2C230"
          opacity="0.7"
        />
      )}
      {/* Rodas */}
      <circle cx="11" cy="28" r="8" fill="#FAF5EC" stroke={INK} strokeWidth="2.6" />
      <circle cx="11" cy="28" r="3" fill={damaged ? '#EF5B5B' : '#3FB5A8'} stroke={INK} strokeWidth="1.6" />
      <circle cx="35" cy="28" r="8" fill="#FAF5EC" stroke={INK} strokeWidth="2.6" />
      <circle cx="35" cy="28" r="3" fill={damaged ? '#EF5B5B' : '#3FB5A8'} stroke={INK} strokeWidth="1.6" />
      {/* Quadro BMX */}
      <polyline
        points="11,28 20,17 32,17 22,28 11,28"
        fill="none"
        stroke={damaged ? '#EF5B5B' : '#E5348B'}
        strokeWidth="3"
        strokeLinejoin="round"
      />
      <line x1="20" y1="17" x2="22" y2="28" stroke={INK} strokeWidth="2.5" />
      {/* Guidão alto e garfo */}
      <polyline
        points="35,28 31,11 27,10"
        fill="none"
        stroke={INK}
        strokeWidth="2.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {/* Selim */}
      <line x1="17" y1="14" x2="23" y2="14" stroke={INK} strokeWidth="3.2" strokeLinecap="round" />
      {/* Farol */}
      <circle
        cx="34"
        cy="14"
        r="2.8"
        fill={damaged ? '#8C857B' : '#D9E04A'}
        stroke={INK}
        strokeWidth="1.8"
      />
    </svg>
  )
}

/** Bloco: Ícone de Token / Farol */
export function TokenBlockIcon({ className = 'w-6 h-6' }: IconProps) {
  return (
    <svg viewBox="0 0 40 40" className={className} aria-hidden="true">
      <circle cx="20" cy="20" r="17" fill="#D9E04A" opacity="0.25" />
      <circle cx="20" cy="20" r="13" fill="#D9E04A" stroke={INK} strokeWidth="2.5" />
      <circle cx="20" cy="20" r="9" fill="#FAFFAD" stroke={INK} strokeWidth="1.6" strokeDasharray="3 2" />
      <polygon
        points="20,13 22,17.6 27,18.1 23.2,21.4 24.3,26.3 20,23.7 15.7,26.3 16.8,21.4 13,18.1 18,17.6"
        fill="#17111F"
      />
    </svg>
  )
}

/** Bloco: Consentimento (Escudo + Coração) */
export function ConsentBlockIcon({ className = 'w-6 h-6' }: IconProps) {
  return (
    <svg viewBox="0 0 40 40" className={className} aria-hidden="true">
      <path
        d="M20 5 L33 10 V20 C33 28.5 27 34 20 36.5 C13 34 7 28.5 7 20 V10 Z"
        fill="#3FB5A8"
        stroke={INK}
        strokeWidth="2.5"
        strokeLinejoin="round"
      />
      <path
        d="M20 28.5 C20 28.5 12.5 23.5 12.5 18.2 C12.5 15.8 14.4 14 16.7 14 C18.2 14 19.4 14.8 20 16 C20.6 14.8 21.8 14 23.3 14 C25.6 14 27.5 15.8 27.5 18.2 C27.5 23.5 20 28.5 20 28.5 Z"
        fill="#E5348B"
        stroke={INK}
        strokeWidth="2"
        strokeLinejoin="round"
      />
    </svg>
  )
}

/** Os 8 Itens Rápidos Ilustrados da Mochila */
export function QuickItemIcon({ itemId, className = 'w-6 h-6' }: { itemId: string; className?: string }) {
  switch (itemId) {
    case 'walkie-talkie':
      return (
        <svg viewBox="0 0 36 36" className={className} aria-hidden="true">
          <line x1="13" y1="4" x2="13" y2="11" stroke={INK} strokeWidth="2.5" strokeLinecap="round" />
          <rect x="9" y="10" width="18" height="22" rx="3" fill="#3FB5A8" stroke={INK} strokeWidth="2.2" />
          <rect x="12" y="13" width="12" height="7" rx="1" fill="#FFFDF7" stroke={INK} strokeWidth="1.7" />
          <line x1="13" y1="24" x2="23" y2="24" stroke={INK} strokeWidth="1.8" strokeLinecap="round" />
          <line x1="13" y1="27.5" x2="23" y2="27.5" stroke={INK} strokeWidth="1.8" strokeLinecap="round" />
        </svg>
      )

    case 'flashlight':
    case 'lanterna':
      return (
        <svg viewBox="0 0 36 36" className={className} aria-hidden="true">
          <polygon points="22,12 35,6 35,30 22,24" fill="#F2C230" opacity="0.85" />
          <rect x="4" y="14" width="13" height="8" rx="2" fill="#EF5B5B" stroke={INK} strokeWidth="2.2" />
          <polygon points="17,13 23,11 23,25 17,23" fill="#A77BD9" stroke={INK} strokeWidth="2.2" strokeLinejoin="round" />
          <rect x="9" y="16" width="3.5" height="4" rx="0.8" fill="#FFFDF7" stroke={INK} strokeWidth="1.4" />
        </svg>
      )

    case 'chocolate-bar':
    case 'barra-de-chocolate':
      return (
        <svg viewBox="0 0 36 36" className={className} aria-hidden="true">
          <rect x="7" y="6" width="22" height="24" rx="2.5" fill="#7A3E26" stroke={INK} strokeWidth="2.2" />
          <line x1="18" y1="6" x2="18" y2="19" stroke={INK} strokeWidth="1.8" />
          <line x1="7" y1="13" x2="29" y2="13" stroke={INK} strokeWidth="1.8" />
          <polygon points="6,18 30,16 30,31 6,31" fill="#E5348B" stroke={INK} strokeWidth="2.2" strokeLinejoin="round" />
          <polyline points="7,18 12,15 17,18 23,15 29,17" fill="#FFFDF7" stroke={INK} strokeWidth="1.6" strokeLinejoin="round" />
        </svg>
      )

    case 'chewing-gum':
    case 'chiclete':
      return (
        <svg viewBox="0 0 36 36" className={className} aria-hidden="true">
          <polygon points="4,14 9,18 4,22" fill="#FF85C8" stroke={INK} strokeWidth="2" strokeLinejoin="round" />
          <polygon points="32,14 27,18 32,22" fill="#FF85C8" stroke={INK} strokeWidth="2" strokeLinejoin="round" />
          <rect x="9" y="11" width="18" height="14" rx="4" fill="#FF85C8" stroke={INK} strokeWidth="2.2" />
          <rect x="13" y="11" width="10" height="14" fill="#F2C230" stroke={INK} strokeWidth="1.8" />
        </svg>
      )

    case 'sports-ball':
    case 'bola-esportiva':
      return (
        <svg viewBox="0 0 36 36" className={className} aria-hidden="true">
          <circle cx="18" cy="18" r="13" fill="#F28C28" stroke={INK} strokeWidth="2.3" />
          <path d="M5 18h26M18 5v26" stroke={INK} strokeWidth="2" />
          <path d="M9 8c4 4 4 16 0 20M27 8c-4 4-4 16 0 20" fill="none" stroke={INK} strokeWidth="1.8" />
        </svg>
      )

    case 'cigarettes':
    case 'cigarros':
      return (
        <svg viewBox="0 0 36 36" className={className} aria-hidden="true">
          <rect x="12" y="5" width="4" height="9" fill="#FFFDF7" stroke={INK} strokeWidth="1.8" />
          <rect x="12" y="5" width="4" height="3.5" fill="#F28C28" />
          <rect x="19" y="7" width="4" height="8" fill="#FFFDF7" stroke={INK} strokeWidth="1.8" />
          <rect x="19" y="7" width="4" height="3.5" fill="#F28C28" />
          <rect x="9" y="13" width="18" height="19" rx="2" fill="#FFFDF7" stroke={INK} strokeWidth="2.2" />
          <polygon points="9,18 27,18 27,27 9,24" fill="#EF5B5B" stroke={INK} strokeWidth="1.8" strokeLinejoin="round" />
        </svg>
      )

    case 'lighter':
    case 'isqueiro':
      return (
        <svg viewBox="0 0 36 36" className={className} aria-hidden="true">
          <path
            d="M18 4 C22 9 23 13 18 15 C13 13 14 9 18 4 Z"
            fill="#F2C230"
            stroke={INK}
            strokeWidth="2"
            strokeLinejoin="round"
          />
          <rect x="11" y="15" width="14" height="17" rx="2.5" fill="#3FB5A8" stroke={INK} strokeWidth="2.2" />
          <line x1="11" y1="20" x2="25" y2="20" stroke={INK} strokeWidth="2" />
          <circle cx="15" cy="17.5" r="1.3" fill="#FFFDF7" />
        </svg>
      )

    case 'watch':
    case 'relogio':
    default:
      return (
        <svg viewBox="0 0 36 36" className={className} aria-hidden="true">
          <rect x="13" y="3" width="10" height="30" rx="2" fill="#6B3FA0" stroke={INK} strokeWidth="2" />
          <polygon
            points="11,10 25,10 28,13 28,23 25,26 11,26 8,23 8,13"
            fill="#26153F"
            stroke={INK}
            strokeWidth="2.2"
            strokeLinejoin="round"
          />
          <rect x="11.5" y="13.5" width="13" height="9" rx="1" fill="#D9E04A" stroke={INK} strokeWidth="1.6" />
          <line x1="14" y1="18" x2="22" y2="18" stroke={INK} strokeWidth="2" strokeDasharray="2 1.5" />
        </svg>
      )
  }
}

/** Gerador determinístico: o céu e a mata saem sempre iguais, sem depender de imagem. */
function seededRandom(seed: number): () => number {
  let s = seed >>> 0
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0
    return s / 4294967296
  }
}

const SKY_W = 1600
const SKY_H = 560

/** Estrelas: pontos nítidos, mais densos no alto do céu, com brilhos diferentes. */
const NIGHT_STARS = (() => {
  const rand = seededRandom(1986)
  return Array.from({ length: 110 }, () => {
    const depth = rand()
    const big = rand() > 0.9
    return {
      x: Math.round(rand() * SKY_W * 10) / 10,
      y: Math.round(Math.pow(depth, 1.7) * SKY_H * 10) / 10,
      r: Math.round((big ? 1.5 + rand() * 0.6 : 0.5 + rand() * 0.7) * 100) / 100,
      o: Math.round((0.22 + rand() * 0.68) * (1 - depth * 0.55) * 100) / 100,
    }
  })
})()

const RIDGE_W = 2400
const RIDGE_H = 240

interface RidgeOptions {
  seed: number
  /** Altura média do chão da camada (0 = topo da faixa). */
  base: number
  /** Ondulação das colinas. */
  amp: number
  stepMin: number
  stepMax: number
  /** Altura das copas; sem `tree`, a camada é só colina. */
  tree?: [number, number]
}

/** Uma camada do horizonte: colina ondulada com copas de pinheiro em silhueta. */
function ridgePath({ seed, base, amp, stepMin, stepMax, tree }: RidgeOptions): string {
  const rand = seededRandom(seed)
  const p1 = rand() * Math.PI * 2
  const p2 = rand() * Math.PI * 2
  const ground = (x: number) => base + Math.sin(x / 270 + p1) * amp + Math.sin(x / 96 + p2) * amp * 0.34
  const n = (v: number) => (Math.round(v * 10) / 10).toString()
  let d = `M0 ${RIDGE_H} L0 ${n(ground(0))}`
  let x = 0
  while (x < RIDGE_W) {
    const step = stepMin + rand() * (stepMax - stepMin)
    const cx = x + step / 2
    const g = ground(cx)
    if (tree && rand() > 0.1) {
      const h = tree[0] + rand() * (tree[1] - tree[0])
      const hw = Math.min(step * 0.5, h * 0.25)
      const mid = g - h * 0.48
      d +=
        ` L${n(cx - hw)} ${n(g)} L${n(cx - hw * 0.4)} ${n(mid)} L${n(cx - hw * 0.68)} ${n(mid)}` +
        ` L${n(cx)} ${n(g - h)}` +
        ` L${n(cx + hw * 0.68)} ${n(mid)} L${n(cx + hw * 0.4)} ${n(mid)} L${n(cx + hw)} ${n(g)}`
    } else {
      d += ` L${n(cx)} ${n(g)}`
    }
    x += step
  }
  return `${d} L${RIDGE_W} ${n(ground(RIDGE_W))} L${RIDGE_W} ${RIDGE_H} Z`
}

const RIDGE_LAYERS = [
  { fill: '#1b0b30', d: ridgePath({ seed: 11, base: 104, amp: 24, stepMin: 22, stepMax: 30 }) },
  { fill: '#150829', d: ridgePath({ seed: 23, base: 138, amp: 16, stepMin: 11, stepMax: 20, tree: [14, 32] }) },
  { fill: '#0e051c', d: ridgePath({ seed: 37, base: 182, amp: 12, stepMin: 15, stepMax: 28, tree: [26, 60] }) },
]

/**
 * Fundo da noite, só com CSS e formas simples: céu em gradiente (index.css), estrelas, um halo de luz
 * de cidade pequena no horizonte, três camadas de colinas com pinheiros na base e granulação de filme.
 * Sem pessoas, bicicletas ou imagem externa.
 */
export function SuburbanNightBackdrop({ variant = 'sheet' }: { variant?: 'cover' | 'list' | 'sheet' }) {
  return (
    <div className="kob-bg-night print:hidden" data-variant={variant} aria-hidden="true">
      <svg className="kob-bg-stars" viewBox={`0 0 ${SKY_W} ${SKY_H}`} preserveAspectRatio="xMidYMin slice" focusable="false">
        {NIGHT_STARS.map((s, i) => (
          <circle key={i} cx={s.x} cy={s.y} r={s.r} fill="#FFF6E5" opacity={s.o} />
        ))}
      </svg>
      <div className="kob-bg-haze" />
      <svg className="kob-bg-ridge" viewBox={`0 0 ${RIDGE_W} ${RIDGE_H}`} preserveAspectRatio="xMidYMax slice" focusable="false">
        {RIDGE_LAYERS.map((layer) => (
          <path key={layer.fill} d={layer.d} fill={layer.fill} />
        ))}
      </svg>
      <div className="kob-bg-grain" />
    </div>
  )
}

/** Destino "Ficha" da barra do celular: personagem de anuário com bicicleta ao fundo */
export function TabSheetIcon({ className = 'w-6 h-6' }: IconProps) {
  return (
    <svg viewBox="0 0 40 40" className={className} aria-hidden="true">
      <rect x="7" y="8" width="29" height="28" rx="3" fill={INK} opacity="0.85" />
      <rect x="5" y="5" width="29" height="28" rx="3" fill="#FFFDF7" stroke={INK} strokeWidth="2.4" />
      <rect x="9" y="9" width="12" height="14" rx="1.5" fill="#E5348B" stroke={INK} strokeWidth="2" />
      <circle cx="15" cy="14.5" r="3" fill="#FFFDF7" stroke={INK} strokeWidth="1.7" />
      <path d="M10.5 22c1-3.4 7-3.4 8 0" fill="#FFFDF7" stroke={INK} strokeWidth="1.7" />
      <line x1="24" y1="11" x2="30" y2="11" stroke={INK} strokeWidth="2.2" strokeLinecap="round" />
      <line x1="24" y1="16" x2="30" y2="16" stroke={INK} strokeWidth="2" strokeLinecap="round" />
      <line x1="24" y1="21" x2="28" y2="21" stroke={INK} strokeWidth="2" strokeLinecap="round" />
      <circle cx="12" cy="28.5" r="2.4" fill="#D9E04A" stroke={INK} strokeWidth="1.6" />
      <circle cx="20" cy="28.5" r="2.4" fill="#D9E04A" stroke={INK} strokeWidth="1.6" />
      <circle cx="28" cy="28.5" r="2.4" fill="#D9E04A" stroke={INK} strokeWidth="1.6" />
    </svg>
  )
}

/** Gráfico da Ficha de Fliperama / Farol de Bicicleta (58px+) */
export function HeadlightTokenGraphic({ lit, index }: { lit: boolean; index: number }) {
  const rayAngles = [0, 30, 60, 90, 120, 150, 180, 210, 240, 270, 300, 330]
  return (
    <svg viewBox="0 0 68 68" className="w-full h-full overflow-visible" aria-hidden="true">
      {lit ? (
        <g>
          {/* Halo de retícula estilo farol da capa da 2ª edição */}
          {rayAngles.map((deg) => {
            const rad = (deg * Math.PI) / 180
            const r1 = 27
            const r2 = 32.5
            return (
              <g key={`${index}-${deg}`}>
                <circle
                  cx={34 + Math.cos(rad) * r1}
                  cy={34 + Math.sin(rad) * r1}
                  r="1.9"
                  fill="#D9E04A"
                  opacity="0.9"
                />
                <circle
                  cx={34 + Math.cos(rad + 0.26) * r2}
                  cy={34 + Math.sin(rad + 0.26) * r2}
                  r="1.2"
                  fill="#FAFFAD"
                  opacity="0.72"
                />
              </g>
            )
          })}
          <circle cx="35.5" cy="36" r="22" fill={INK} />
          <circle cx="34" cy="34" r="22" fill="#D9E04A" stroke={INK} strokeWidth="2.8" />
          <circle
            cx="34"
            cy="34"
            r="16.5"
            fill="#FAFFAD"
            stroke={INK}
            strokeWidth="1.8"
            strokeDasharray="4 2.5"
          />
          <polygon
            points="34,21 37.3,29.2 46,29.9 39.3,35.6 41.4,44.2 34,39.5 26.6,44.2 28.7,35.6 22,29.9 30.7,29.2"
            fill="#F2C230"
            stroke={INK}
            strokeWidth="2.2"
            strokeLinejoin="round"
          />
        </g>
      ) : (
        <g>
          <circle cx="35.5" cy="36" r="21" fill="#0E071A" />
          <circle cx="34" cy="34" r="21" fill="#32204D" stroke="#5E3FA3" strokeWidth="2.4" />
          <circle
            cx="34"
            cy="34"
            r="15.5"
            fill="#241539"
            stroke="#5E3FA3"
            strokeWidth="1.5"
            strokeDasharray="3 3"
          />
          <polygon
            points="34,23 36.8,29.8 44,30.4 38.4,35.1 40.2,42.2 34,38.3 27.8,42.2 29.6,35.1 24,30.4 31.2,29.8"
            fill="#4B3273"
            stroke="#17111F"
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
        </g>
      )}
    </svg>
  )
}
