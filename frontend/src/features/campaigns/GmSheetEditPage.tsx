import { useEffect, useMemo, useState } from 'react'
import { Navigate, useLocation, useNavigate, useParams } from 'react-router-dom'
import { Loader2 } from 'lucide-react'
import { api, ApiError } from '../../lib/api'
import { SheetPage, type SheetSource } from '../sheet/SheetPage'
import { useAuth } from '../auth/AuthContext'

/**
 * Ficha de um jogador aberta pelo mestre: o mesmo editor do dono (`SheetPage`), com outra fonte de dados
 * (`GET`/`PUT /api/campaigns/:id/sheets/:sheetId`). Jogador ou mesa arquivada voltam para a mesa.
 * O botão de voltar leva ao escudo quando a ficha foi aberta de lá; senão, à página da mesa.
 */
export function GmSheetEditPage() {
  const { id: idParam, sheetId } = useParams<{ id: string; sheetId: string }>()
  const campaignId = Number(idParam)
  const valid = Number.isInteger(campaignId) && campaignId > 0 && !!sheetId
  const { clearSession } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const gmScreenPath = `/campaigns/${campaignId}/escudo`
  const fromGmScreen = (location.state as { from?: unknown } | null)?.from === gmScreenPath
  const [state, setState] = useState<'loading' | 'ok' | 'denied'>('loading')
  const [ownerUsername, setOwnerUsername] = useState('')

  useEffect(() => {
    if (!valid) return
    let cancelled = false
    api.campaigns
      .get(campaignId)
      .then((c) => {
        if (cancelled) return
        if (c.role !== 'gm' || c.archived) {
          setState('denied')
          return
        }
        setOwnerUsername(c.members.find((m) => m.sheet?.id === sheetId)?.username ?? 'jogador')
        setState('ok')
      })
      .catch((err: unknown) => {
        if (cancelled) return
        if (err instanceof ApiError && err.status === 401) {
          clearSession()
          navigate('/login', { replace: true })
          return
        }
        setState('denied')
      })
    return () => {
      cancelled = true
    }
  }, [valid, campaignId, sheetId, clearSession, navigate])

  const source = useMemo<SheetSource | null>(() => {
    if (!valid || !sheetId || state !== 'ok') return null
    return {
      sheetId,
      get: () => api.campaigns.getSheet(campaignId, sheetId),
      update: (version, data) => api.campaigns.updateSheet(campaignId, sheetId, version, data),
      gm: {
        campaignId,
        ownerUsername,
        backTo: fromGmScreen ? gmScreenPath : `/campaigns/${campaignId}`,
        backLabel: fromGmScreen ? 'Escudo' : 'Mesa',
      },
    }
  }, [valid, campaignId, sheetId, state, ownerUsername, fromGmScreen, gmScreenPath])

  if (!valid) return <Navigate to="/campaigns" replace />
  if (state === 'denied') return <Navigate to={`/campaigns/${campaignId}`} replace />
  if (!source) {
    return (
      <div className="min-h-screen bg-[#120822] text-[#F3EADB] flex items-center justify-center gap-3">
        <Loader2 className="w-6 h-6 animate-spin text-[#F2C230]" aria-hidden="true" />
        <span className="text-base font-medium">Abrindo ficha...</span>
      </div>
    )
  }
  return <SheetPage source={source} />
}
