import { useMemo } from 'react'
import { SheetPage } from '../sheet/SheetPage'
import { createGuestSource } from './guestSheet'

/**
 * Ficha de convidado: o editor completo rodando só no navegador. Sem conta, sem sessão e sem
 * gravação; a ficha vive no estado da página e some ao fechar ou recarregar a aba.
 */
export function GuestSheetPage() {
  // Identidade estável: o editor recarrega a ficha quando a fonte muda.
  const source = useMemo(() => createGuestSource(), [])
  return <SheetPage source={source} />
}
