import { useEffect } from 'react'

const APP_TITLE = 'Kids on Sheets'

/**
 * Título da aba do navegador: "Kids on Sheets · <tela>". Sem nome de tela (login), só "Kids on Sheets".
 * Ao sair da página o título volta ao nome do site, para uma tela sem este hook não herdar o da anterior.
 */
export function usePageTitle(screen?: string | null): void {
  useEffect(() => {
    const name = screen?.trim()
    document.title = name ? `${APP_TITLE} · ${name}` : APP_TITLE
    return () => {
      document.title = APP_TITLE
    }
  }, [screen])
}
