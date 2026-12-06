import inlineLogo from '../assets/logo-kids-on-sheets-inline.svg'
import { LOGO_STACKED_LETTERS, LOGO_STACKED_VIEWBOX } from './logoStackedLetters'

interface KidsOnSheetsLogoProps {
  /** `hero`: versão empilhada, como na capa do livro (login). `nav`: versão em uma linha (barra do anuário); abaixo de 640 px, a empilhada. */
  size?: 'hero' | 'nav'
  as?: 'h1' | 'span'
}

/**
 * Onda do login: as letras sobem uma depois da outra, na ordem de leitura. O ciclo dura exatamente
 * (número de letras x intervalo), então quando a onda sai do último S ela já está entrando no K:
 * não há pausa entre as passadas. O atraso é negativo para a onda já nascer em andamento.
 * `WAVE_STEP_MS` x 12 tem de bater com a duração de `.kob-logo-letter` no `index.css` (1800 ms).
 */
const WAVE_STEP_MS = 150

function waveDelay(index: number): string {
  return `${index * WAVE_STEP_MS - LOGO_STACKED_LETTERS.length * WAVE_STEP_MS}ms`
}

/** Proporção da arte da barra (viewBox do SVG), para o navegador reservar o espaço antes de a imagem chegar. */
const NAV_ART = { src: inlineLogo, width: 4528, height: 1003 } as const

/**
 * Logotipo "Kids on Sheets" em SVG branco, com o desenho das letras do logotipo de Kids on Bikes
 * (irregulares, condensadas, com textura gasta).
 *
 * `hero` é desenhado letra por letra dentro da página (`logoStackedLetters.ts`), para a onda do login
 * (`.kob-logo-letter` no `index.css`) subir uma letra de cada vez. `nav` continua sendo a imagem em uma linha.
 */
export function KidsOnSheetsLogo({ size = 'hero', as: Tag = 'span' }: KidsOnSheetsLogoProps) {
  if (size === 'hero') {
    return (
      <Tag className="kob-logo" data-size={size}>
        <svg
          data-testid="app-logo"
          className="kob-logo-img kob-logo-wave"
          viewBox={LOGO_STACKED_VIEWBOX}
          role="img"
          aria-label="Kids on Sheets"
          fill="#fff"
          fillRule="evenodd"
        >
          <title>Kids on Sheets</title>
          {LOGO_STACKED_LETTERS.map((d, i) => (
            <path
              key={i}
              d={d}
              className="kob-logo-letter"
              style={{ animationDelay: waveDelay(i) }}
            />
          ))}
        </svg>
      </Tag>
    )
  }
  return (
    <Tag className="kob-logo" data-size={size}>
      <img
        data-testid="app-logo"
        className="kob-logo-img"
        src={NAV_ART.src}
        width={NAV_ART.width}
        height={NAV_ART.height}
        alt="Kids on Sheets"
        draggable={false}
      />
      {/* No celular a barra não comporta a arte em uma linha: entra a empilhada, parada (regra no index.css). */}
      <svg
        className="kob-logo-stacked-nav"
        viewBox={LOGO_STACKED_VIEWBOX}
        role="img"
        aria-label="Kids on Sheets"
        fill="#fff"
        fillRule="evenodd"
      >
        {LOGO_STACKED_LETTERS.map((d, i) => (
          <path key={i} d={d} />
        ))}
      </svg>
    </Tag>
  )
}
