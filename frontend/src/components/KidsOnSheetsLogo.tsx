interface KidsOnSheetsLogoProps {
  /** `hero`: duas linhas, para o topo do login. `nav`: uma linha, para a barra de navegação. */
  size?: 'hero' | 'nav'
  as?: 'h1' | 'span'
}

/** Logotipo "Kids on Sheets": KIDS ON condensado em cima, SHEETS com contorno e sombra retrô. Só tipografia e CSS. */
export function KidsOnSheetsLogo({ size = 'hero', as: Tag = 'span' }: KidsOnSheetsLogoProps) {
  return (
    <Tag className="kob-logo" data-size={size} data-testid="app-logo">
      <span className="kob-logo-top">Kids on</span>{' '}
      <span className="kob-logo-main">Sheets</span>
    </Tag>
  )
}
