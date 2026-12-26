import { matchPath } from 'react-router-dom'

export type ScreenId =
  | 'anuario'
  | 'ficha'
  | 'mesas'
  | 'mesa'
  | 'escudo'
  | 'quadro'
  | 'ficha-mestre'
  | 'convidado'
  | 'atualizacoes'
  | 'senha'
  | 'entrada'
  | 'admin'
  | 'outra'

interface Screen {
  id: ScreenId
  name: string
  /** Rotas que abrem a tela, no formato do roteador. */
  paths: string[]
}

/** Telas do site, na ordem do seletor. O servidor só aceita estes ids: tela nova entra aqui e lá. */
export const SCREENS: readonly Screen[] = [
  { id: 'anuario', name: 'Anuário', paths: ['/'] },
  { id: 'ficha', name: 'Ficha', paths: ['/sheets/:id'] },
  { id: 'mesas', name: 'Mesas', paths: ['/campaigns'] },
  { id: 'mesa', name: 'Página da mesa', paths: ['/campaigns/:id'] },
  { id: 'escudo', name: 'Escudo do mestre', paths: ['/campaigns/:id/escudo'] },
  { id: 'quadro', name: 'Quadro de investigação', paths: ['/campaigns/:id/quadro'] },
  {
    id: 'ficha-mestre',
    name: 'Ficha aberta pelo mestre',
    paths: ['/campaigns/:id/sheets/:sheetId', '/campaigns/:id/sheets/:sheetId/edit'],
  },
  { id: 'convidado', name: 'Ficha de convidado', paths: ['/convidado'] },
  { id: 'atualizacoes', name: 'Notas de atualização', paths: ['/atualizacoes'] },
  { id: 'senha', name: 'Trocar senha', paths: ['/password'] },
  { id: 'entrada', name: 'Entrar', paths: ['/login'] },
  { id: 'admin', name: 'Admin', paths: ['/admin'] },
  { id: 'outra', name: 'Outra tela ou não sei', paths: [] },
]

/** Tela da rota atual; rota desconhecida vira `outra`. */
export function screenOf(pathname: string): ScreenId {
  return SCREENS.find((s) => s.paths.some((path) => matchPath(path, pathname)))?.id ?? 'outra'
}

/** Nome da tela gravada num relato; vazio ou id que não existe mais devolve `undefined`. */
export function screenName(id: string): string | undefined {
  return SCREENS.find((s) => s.id === id)?.name
}
