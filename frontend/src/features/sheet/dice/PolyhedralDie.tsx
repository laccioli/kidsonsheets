import { memo, useId } from 'react'
import type { DieType } from '../../../types/sheet'

export interface DiePalette {
  light: string
  mid: string
  shadow: string
  deep: string
}

export const DIE_PALETTES: Record<DieType, DiePalette> = {
  d20: { light: '#FF85C8', mid: '#E5348B', shadow: '#9E195B', deep: '#5C0B33' },
  d12: { light: '#C49BF0', mid: '#8A52CC', shadow: '#54298A', deep: '#2E1252' },
  d10: { light: '#7CE8DC', mid: '#34B0A3', shadow: '#1B6E66', deep: '#0D3D38' },
  d8: { light: '#FFE169', mid: '#E8AC24', shadow: '#A36D0B', deep: '#5C3B04' },
  d6: { light: '#FF9B91', mid: '#EB5750', shadow: '#9E2924', deep: '#59120F' },
  d4: { light: '#E6F06E', mid: '#B5C429', shadow: '#6E7A0F', deep: '#3B4205' },
}

const PRINT_PALETTE: DiePalette = {
  light: '#FFFFFF',
  mid: '#E6E2DC',
  shadow: '#C2BBB0',
  deep: '#8C857B',
}

const DIE_MAX_NUM: Record<DieType, string> = {
  d4: '4',
  d6: '6',
  d8: '8',
  d10: '10',
  d12: '12',
  d20: '20',
}

interface PolyhedralDieProps {
  die: DieType | null
  face?: number
  monochrome?: boolean
  className?: string
}

export const PolyhedralDie = memo(function PolyhedralDie({
  die,
  face,
  monochrome = false,
  className = 'w-[92px] h-[92px]',
}: PolyhedralDieProps) {
  const uid = useId().replace(/:/g, '')
  const patternId = `die-dots-${uid}`
  const ink = monochrome ? '#111111' : '#17111F'

  if (!die) {
    return (
      <svg
        viewBox="0 0 100 100"
        className={className}
        aria-hidden="true"
        focusable="false"
      >
        <polygon
          points="50,8 87,28 87,72 50,92 13,72 13,28"
          fill={monochrome ? '#F5F5F5' : 'rgba(107, 63, 160, 0.08)'}
          stroke={monochrome ? '#777777' : 'var(--die-empty, #7D5BA6)'}
          strokeWidth="2.8"
          strokeDasharray="6 5"
          strokeLinejoin="round"
        />
        <text
          x="50"
          y="57"
          textAnchor="middle"
          fill={monochrome ? '#555555' : 'var(--color-grape)'}
          fontFamily="var(--font-display)"
          fontSize="26"
          fontWeight="900"
        >
          ?
        </text>
      </svg>
    )
  }

  const pal = monochrome ? PRINT_PALETTE : DIE_PALETTES[die]

  return (
    <svg
      viewBox="0 0 100 100"
      className={className}
      aria-hidden="true"
      focusable="false"
    >
      <defs>
        <pattern
          id={patternId}
          width="6"
          height="6"
          patternUnits="userSpaceOnUse"
          patternTransform="rotate(25)"
        >
          <circle cx="2" cy="2" r="1.15" fill={pal.deep} opacity={monochrome ? '0.35' : '0.55'} />
        </pattern>
      </defs>

      {/* Tetraedro em vista 3/4 (d4) */}
      {die === 'd4' && (
        <g>
          {!monochrome && (
            <polygon
              points="48,11 91,69 59,93 11,79"
              fill={ink}
              opacity="0.9"
            />
          )}
          {/* Face frontal-esquerda iluminada */}
          <polygon
            points="48,8 10,76 58,90"
            fill={pal.light}
            stroke={ink}
            strokeWidth="3.2"
            strokeLinejoin="round"
          />
          {/* Bisel inferior sutil */}
          <polygon
            points="10,76 58,90 43,72"
            fill={pal.mid}
            opacity="0.55"
          />
          {/* Face direita em sombra com retícula */}
          <polygon
            points="48,8 58,90 90,66"
            fill={pal.shadow}
            stroke={ink}
            strokeWidth="3.2"
            strokeLinejoin="round"
          />
          <polygon points="48,8 58,90 90,66" fill={`url(#${patternId})`} />
          {/* Contorno externo reforçado e brilho especular */}
          <line
            x1="46"
            y1="14"
            x2="15"
            y2="71"
            stroke="#FFFFFF"
            strokeWidth="2"
            strokeLinecap="round"
            opacity={monochrome ? '0' : '0.65'}
          />
          <polygon
            points="48,8 90,66 58,90 10,76"
            fill="none"
            stroke={ink}
            strokeWidth="3.4"
            strokeLinejoin="round"
          />
        </g>
      )}

      {/* Cubo isométrico em 3/4 (d6) */}
      {die === 'd6' && (
        <g>
          {!monochrome && (
            <polygon
              points="45,12 89,27 89,73 59,93 15,76 15,30"
              fill={ink}
              opacity="0.9"
            />
          )}
          {/* Topo iluminado */}
          <polygon
            points="44,9 87,24 57,42 13,27"
            fill={pal.light}
            stroke={ink}
            strokeWidth="3"
            strokeLinejoin="round"
          />
          {/* Face frontal principal (média-clara, ampla para o 6) */}
          <polygon
            points="13,27 57,42 57,90 13,73"
            fill={pal.mid}
            stroke={ink}
            strokeWidth="3"
            strokeLinejoin="round"
          />
          {/* Face direita em sombra */}
          <polygon
            points="57,42 87,24 87,70 57,90"
            fill={pal.shadow}
            stroke={ink}
            strokeWidth="3"
            strokeLinejoin="round"
          />
          <polygon points="57,42 87,24 87,70 57,90" fill={`url(#${patternId})`} />
          <line
            x1="17"
            y1="26"
            x2="43"
            y2="12"
            stroke="#FFFFFF"
            strokeWidth="2"
            strokeLinecap="round"
            opacity={monochrome ? '0' : '0.7'}
          />
          <polygon
            points="44,9 87,24 87,70 57,90 13,73 13,27"
            fill="none"
            stroke={ink}
            strokeWidth="3.4"
            strokeLinejoin="round"
          />
        </g>
      )}

      {/* Octaedro 3/4 (d8) */}
      {die === 'd8' && (
        <g>
          {!monochrome && (
            <polygon
              points="52,9 91,51 52,97 13,51"
              fill={ink}
              opacity="0.9"
            />
          )}
          {/* Asa superior esquerda */}
          <polygon points="50,6 11,48 25,55" fill={pal.light} stroke={ink} strokeWidth="2.4" strokeLinejoin="round" />
          {/* Asa superior direita */}
          <polygon points="50,6 75,55 89,48" fill={pal.mid} stroke={ink} strokeWidth="2.4" strokeLinejoin="round" />
          {/* Asa inferior esquerda */}
          <polygon points="11,48 25,55 50,94" fill={pal.mid} stroke={ink} strokeWidth="2.4" strokeLinejoin="round" />
          {/* Face inferior central */}
          <polygon points="25,55 75,55 50,94" fill={pal.shadow} stroke={ink} strokeWidth="2.4" strokeLinejoin="round" />
          {/* Asa inferior direita com retícula */}
          <polygon points="75,55 89,48 50,94" fill={pal.shadow} stroke={ink} strokeWidth="2.4" strokeLinejoin="round" />
          <polygon points="25,55 89,48 50,94" fill={`url(#${patternId})`} />
          {/* Grande face triangular frontal */}
          <polygon
            points="50,6 75,55 25,55"
            fill={pal.light}
            stroke={ink}
            strokeWidth="2.8"
            strokeLinejoin="round"
          />
          <line
            x1="47"
            y1="12"
            x2="16"
            y2="46"
            stroke="#FFFFFF"
            strokeWidth="2"
            strokeLinecap="round"
            opacity={monochrome ? '0' : '0.7'}
          />
          <polygon
            points="50,6 89,48 50,94 11,48"
            fill="none"
            stroke={ink}
            strokeWidth="3.4"
            strokeLinejoin="round"
          />
        </g>
      )}

      {/* Trapezoedro em pipa (d10) */}
      {die === 'd10' && (
        <g>
          {!monochrome && (
            <polygon
              points="52,8 93,41 80,67 52,97 24,67 11,41"
              fill={ink}
              opacity="0.9"
            />
          )}
          {/* Asa superior esquerda */}
          <polygon points="50,5 10,38 26,46" fill={pal.light} stroke={ink} strokeWidth="2.4" strokeLinejoin="round" />
          {/* Asa superior direita */}
          <polygon points="50,5 74,46 90,38" fill={pal.mid} stroke={ink} strokeWidth="2.4" strokeLinejoin="round" />
          {/* Faces inferiores até o polo sul */}
          <polygon points="10,38 26,46 50,68 50,95 22,64" fill={pal.mid} stroke={ink} strokeWidth="2.4" strokeLinejoin="round" />
          <polygon points="74,46 90,38 78,64 50,95 50,68" fill={pal.shadow} stroke={ink} strokeWidth="2.4" strokeLinejoin="round" />
          <polygon points="74,46 90,38 78,64 50,95 50,68" fill={`url(#${patternId})`} />
          {/* Face frontal em forma de pipa (kite) */}
          <polygon
            points="50,5 74,46 50,68 26,46"
            fill={pal.light}
            stroke={ink}
            strokeWidth="2.8"
            strokeLinejoin="round"
          />
          <line
            x1="47"
            y1="11"
            x2="15"
            y2="37"
            stroke="#FFFFFF"
            strokeWidth="2"
            strokeLinecap="round"
            opacity={monochrome ? '0' : '0.7'}
          />
          <polygon
            points="50,5 90,38 78,64 50,95 22,64 10,38"
            fill="none"
            stroke={ink}
            strokeWidth="3.4"
            strokeLinejoin="round"
          />
        </g>
      )}

      {/* Dodecaedro com pentágono central + 5 faces ao redor (d12) */}
      {die === 'd12' && (
        <g>
          {!monochrome && (
            <polygon
              points="52,9 79,18 94,40 93,67 77,89 52,97 27,89 11,67 10,40 25,18"
              fill={ink}
              opacity="0.9"
            />
          )}
          {/* Topo-esquerda (luz) */}
          <polygon points="50,6 50,23 25,41 8,37 23,15" fill={pal.light} stroke={ink} strokeWidth="2.3" strokeLinejoin="round" />
          {/* Topo-direita (médio) */}
          <polygon points="50,6 77,15 92,37 75,41 50,23" fill={pal.mid} stroke={ink} strokeWidth="2.3" strokeLinejoin="round" />
          {/* Direita-baixo (sombra + retícula) */}
          <polygon points="92,37 91,64 75,86 65,70 75,41" fill={pal.shadow} stroke={ink} strokeWidth="2.3" strokeLinejoin="round" />
          <polygon points="92,37 91,64 75,86 65,70 75,41" fill={`url(#${patternId})`} />
          {/* Base (sombra) */}
          <polygon points="75,86 50,94 25,86 35,70 65,70" fill={pal.shadow} stroke={ink} strokeWidth="2.3" strokeLinejoin="round" />
          <polygon points="75,86 50,94 25,86 35,70 65,70" fill={`url(#${patternId})`} />
          {/* Esquerda-baixo (médio) */}
          <polygon points="25,86 9,64 8,37 25,41 35,70" fill={pal.mid} stroke={ink} strokeWidth="2.3" strokeLinejoin="round" />
          {/* Pentágono central iluminado */}
          <polygon
            points="50,23 75,41 65,70 35,70 25,41"
            fill={pal.light}
            stroke={ink}
            strokeWidth="2.8"
            strokeLinejoin="round"
          />
          <polyline
            points="12,36 25,17 49,9"
            fill="none"
            stroke="#FFFFFF"
            strokeWidth="2"
            strokeLinecap="round"
            opacity={monochrome ? '0' : '0.68'}
          />
          <polygon
            points="50,6 77,15 92,37 91,64 75,86 50,94 25,86 9,64 8,37 23,15"
            fill="none"
            stroke={ink}
            strokeWidth="3.4"
            strokeLinejoin="round"
          />
        </g>
      )}

      {/* Icosaedro com triângulo central + anel de 9 triângulos (d20) */}
      {die === 'd20' && (
        <g>
          {!monochrome && (
            <polygon
              points="52,8 91,30 91,76 52,98 13,76 13,30"
              fill={ink}
              opacity="0.9"
            />
          )}
          {/* Topo-esquerda e esquerda (luz) */}
          <polygon points="50,5 50,23 11,27" fill={pal.light} stroke={ink} strokeWidth="2.2" strokeLinejoin="round" />
          <polygon points="11,27 50,23 25,65" fill={pal.light} stroke={ink} strokeWidth="2.2" strokeLinejoin="round" />
          <polygon points="11,27 25,65 11,73" fill={pal.mid} stroke={ink} strokeWidth="2.2" strokeLinejoin="round" />
          {/* Topo-direita e direita */}
          <polygon points="50,5 89,27 50,23" fill={pal.mid} stroke={ink} strokeWidth="2.2" strokeLinejoin="round" />
          <polygon points="89,27 75,65 50,23" fill={pal.mid} stroke={ink} strokeWidth="2.2" strokeLinejoin="round" />
          <polygon points="89,27 89,73 75,65" fill={pal.shadow} stroke={ink} strokeWidth="2.2" strokeLinejoin="round" />
          {/* Base em sombra + retícula */}
          <polygon points="11,73 25,65 50,95" fill={pal.mid} stroke={ink} strokeWidth="2.2" strokeLinejoin="round" />
          <polygon points="25,65 75,65 50,95" fill={pal.shadow} stroke={ink} strokeWidth="2.2" strokeLinejoin="round" />
          <polygon points="75,65 89,73 50,95" fill={pal.shadow} stroke={ink} strokeWidth="2.2" strokeLinejoin="round" />
          <polygon points="75,65 89,27 89,73 50,95 25,65" fill={`url(#${patternId})`} />
          {/* Triângulo central frontal */}
          <polygon
            points="50,23 75,65 25,65"
            fill={pal.light}
            stroke={ink}
            strokeWidth="2.8"
            strokeLinejoin="round"
          />
          <polyline
            points="14,68 14,29 48,8"
            fill="none"
            stroke="#FFFFFF"
            strokeWidth="2"
            strokeLinecap="round"
            opacity={monochrome ? '0' : '0.68'}
          />
          <polygon
            points="50,5 89,27 89,73 50,95 11,73 11,27"
            fill="none"
            stroke={ink}
            strokeWidth="3.4"
            strokeLinejoin="round"
          />
        </g>
      )}

      {/* Número na face frontal (face rolada quando informada; senão o máximo do dado) */}
      <text
        x={die === 'd6' ? '35' : die === 'd4' ? '40' : '50'}
        y={
          die === 'd4'
            ? '68'
            : die === 'd6'
              ? '67'
              : die === 'd8'
                ? '47'
                : die === 'd10'
                  ? '49'
                  : die === 'd12'
                    ? '57'
                    : '59'
        }
        textAnchor="middle"
        fill={monochrome ? '#111111' : '#FFFDF7'}
        stroke={monochrome ? '#FFFFFF' : ink}
        strokeWidth={monochrome ? '3' : '5.5'}
        paintOrder="stroke fill"
        strokeLinejoin="round"
        fontFamily="var(--font-display)"
        fontSize={die === 'd20' ? '24' : die === 'd10' || die === 'd12' ? '25' : '28'}
        fontWeight="900"
      >
        {face !== undefined ? String(face) : DIE_MAX_NUM[die]}
      </text>
    </svg>
  )
})
