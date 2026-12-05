import { useEffect, useRef, useState } from 'react'
import { TriangleAlert } from 'lucide-react'
import { api, EXPECTED_API } from '../lib/api'

/**
 * Avisa quando o servidor no ar é mais antigo que a tela (foi a causa do "erro ao salvar":
 * servidor da manhã ainda aberto com a tela nova). Só aparece se `GET /api/health` respondeu
 * com uma versão que não começa por EXPECTED_API.
 */
export function ApiVersionBanner() {
  const [version, setVersion] = useState<string | null>(null)
  const ref = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    let cancelled = false
    api
      .health()
      .then((h) => {
        if (!cancelled && typeof h?.version === 'string' && !(h.version === EXPECTED_API || h.version.startsWith(`${EXPECTED_API}.`))) {
          setVersion(h.version)
        }
      })
      .catch(() => {
        // Sem resposta do health: as outras telas já mostram os próprios erros.
      })
    return () => {
      cancelled = true
    }
  }, [])

  // Guarda a altura da faixa numa variável CSS para a ficha (altura da janela) descontá-la.
  useEffect(() => {
    const root = document.documentElement
    if (!version || !ref.current) {
      root.style.removeProperty('--api-banner-h')
      return
    }
    const el = ref.current
    const update = () => root.style.setProperty('--api-banner-h', `${el.offsetHeight}px`)
    update()
    const observer = new ResizeObserver(update)
    observer.observe(el)
    return () => {
      observer.disconnect()
      root.style.removeProperty('--api-banner-h')
    }
  }, [version])

  if (!version) return null

  return (
    <div
      ref={ref}
      role="alert"
      data-testid="api-outdated"
      className="relative z-[60] w-full bg-[#F2C230] text-[#17111F] border-b-[3px] border-[#17111F] px-4 py-2 flex items-start gap-2.5 text-[15px] font-bold leading-snug print:hidden"
    >
      <TriangleAlert className="w-5 h-5 mt-0.5 shrink-0" aria-hidden="true" />
      <span>
        O servidor está numa versão antiga ({version}). Feche a janela do servidor e abra de novo para conseguir salvar.
      </span>
    </div>
  )
}
