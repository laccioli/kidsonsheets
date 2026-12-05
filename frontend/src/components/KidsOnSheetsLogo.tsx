import inlineLogo from '../assets/logo-kids-on-sheets-inline.svg'
import stackedLogo from '../assets/logo-kids-on-sheets-stacked.svg'

interface KidsOnSheetsLogoProps {
  /** `hero`: versão empilhada, como na capa do livro (login). `nav`: versão em uma linha (barra do anuário). */
  size?: 'hero' | 'nav'
  as?: 'h1' | 'span'
}

/** Proporção de cada arte (viewBox do SVG), para o navegador reservar o espaço antes de a imagem chegar. */
const ART = {
  hero: { src: stackedLogo, width: 2601, height: 1734 },
  nav: { src: inlineLogo, width: 4528, height: 1003 },
} as const

/**
 * Logotipo "Kids on Sheets" em SVG branco, com o desenho das letras do logotipo de Kids on Bikes
 * (irregulares, condensadas, com textura gasta). O texto está no `alt` da imagem.
 */
export function KidsOnSheetsLogo({ size = 'hero', as: Tag = 'span' }: KidsOnSheetsLogoProps) {
  const art = ART[size]
  return (
    <Tag className="kob-logo" data-size={size}>
      <img
        data-testid="app-logo"
        className="kob-logo-img"
        src={art.src}
        width={art.width}
        height={art.height}
        alt="Kids on Sheets"
        draggable={false}
      />
    </Tag>
  )
}
