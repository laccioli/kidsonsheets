import { useEffect, useRef, useState, type Dispatch, type SetStateAction } from 'react'
import { Dices, MessageCircle, Pin, Plus, Trash2 } from 'lucide-react'
import { GmExpandButton } from './GmExpandButton'
import { EXPANDED_LIST } from './sceneSupport'
import { GmSceneTitle } from './GmSceneTitle'
import { api, ApiError } from '../../lib/api'
import { hookSceneDraft, isInScene, pinToScene, unpinFromScene, type SetSceneCards } from './sceneCards'
import type { CampaignHook, HookStatus, SceneCard } from '../../types/campaign'

interface ScenePinButtonProps {
  testId: string
  inScene: boolean
  onPin: () => void
  onUnpin: () => void
  className: string
}

/** Alfinete "Jogar na cena": preenchido quando o item já está na cena; clicar de novo tira. */
export function ScenePinButton({ testId, inScene, onPin, onUnpin, className }: ScenePinButtonProps) {
  const label = inScene ? 'Tirar da cena' : 'Jogar na cena'
  return (
    <button
      type="button"
      data-testid={testId}
      aria-pressed={inScene}
      aria-label={label}
      title={label}
      onClick={() => (inScene ? onUnpin() : onPin())}
      className={`${className} ${inScene ? '!text-[#0F4D46]' : ''}`}
    >
      <Pin className="w-4 h-4" fill={inScene ? 'currentColor' : 'none'} aria-hidden="true" />
    </button>
  )
}

interface ConfirmDeleteButtonProps {
  label: string
  disabled?: boolean
  onConfirm: () => void
}

/** Excluir em dois toques: o primeiro pede confirmação, que some sozinha. */
export function ConfirmDeleteButton({ label, disabled, onConfirm }: ConfirmDeleteButtonProps) {
  const [armed, setArmed] = useState(false)

  useEffect(() => {
    if (!armed) return
    const timer = window.setTimeout(() => setArmed(false), 3000)
    return () => window.clearTimeout(timer)
  }, [armed])

  return (
    <button
      type="button"
      disabled={disabled}
      aria-label={armed ? `Confirmar: ${label}` : label}
      onClick={() => {
        if (armed) {
          setArmed(false)
          onConfirm()
        } else {
          setArmed(true)
        }
      }}
      onBlur={() => setArmed(false)}
      className={`shrink-0 inline-flex items-center justify-center rounded-full cursor-pointer focus-visible:outline-2 focus-visible:outline-[#E5348B] disabled:opacity-40 disabled:cursor-not-allowed ${
        armed
          ? 'min-h-[28px] max-[70rem]:min-h-[44px] px-2.5 max-[70rem]:px-3 whitespace-nowrap text-sm font-bold border-2 border-[#17111F] bg-[#EF5B5B] text-[#17111F]'
          : 'h-7 w-7 max-[70rem]:h-11 max-[70rem]:w-11 text-[#8E2A2A] hover:bg-[#FBE3E1]'
      }`}
    >
      {armed ? 'Excluir?' : <Trash2 className="w-4 h-4" aria-hidden="true" />}
    </button>
  )
}

interface GmHooksTableProps {
  campaignId: number
  archived: boolean
  hooks: CampaignHook[] | null
  setHooks: Dispatch<SetStateAction<CampaignHook[] | null>>
  loadError: string | null
  onRetry: () => void
  onAuthError: (err: unknown) => boolean
  sceneCards: SceneCard[]
  setSceneCards: SetSceneCards
  expanded: boolean
  onToggleExpand: () => void
}

const STATUS_NEXT: Record<HookStatus, HookStatus> = { open: 'heard', heard: 'debunked', debunked: 'open' }
const STATUS_SHORT: Record<HookStatus, string> = { open: 'Em aberto', heard: 'Ouviram', debunked: 'Desmentido' }
const STATUS_LONG: Record<HookStatus, string> = {
  open: 'Em aberto',
  heard: 'Os jogadores ouviram',
  debunked: 'Desmentido',
}
const STATUS_STYLE: Record<HookStatus, string> = {
  open: 'bg-[#FFFDF7]',
  heard: 'bg-[#3FB5A8]',
  debunked: 'bg-[#EF5B5B]',
}

/** Rumores, boatos e ganchos da mesa: marcar como usado e excluir. */
export function GmHooksTable({
  campaignId,
  archived,
  hooks,
  setHooks,
  loadError,
  onRetry,
  onAuthError,
  sceneCards,
  setSceneCards,
  expanded,
  onToggleExpand,
}: GmHooksTableProps) {
  const [text, setText] = useState('')
  const [adding, setAdding] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [highlightId, setHighlightId] = useState<number | null>(null)
  const highlightTimer = useRef<number | null>(null)
  const listRef = useRef<HTMLDivElement | null>(null)

  useEffect(
    () => () => {
      if (highlightTimer.current !== null) window.clearTimeout(highlightTimer.current)
    },
    [],
  )

  const fail = (err: unknown) => {
    if (onAuthError(err)) return
    setError(err instanceof ApiError ? err.message : 'Não foi possível salvar. Tente de novo.')
  }

  const add = async () => {
    const value = text.trim()
    if (!value || adding || archived) return
    setAdding(true)
    setError(null)
    try {
      const created = await api.campaigns.addHook(campaignId, value)
      setHooks((prev) => [...(prev ?? []), created])
      setText('')
    } catch (err) {
      fail(err)
    } finally {
      setAdding(false)
    }
  }

  // A situação passa para a seguinte na hora e volta atrás se o servidor recusar.
  const cycle = async (hook: CampaignHook) => {
    if (archived) return
    const status = STATUS_NEXT[hook.status]
    const used = status !== 'open'
    setError(null)
    setHooks((prev) => prev?.map((h) => (h.id === hook.id ? { ...h, status, used } : h)) ?? prev)
    try {
      await api.campaigns.updateHook(campaignId, hook.id, { status })
    } catch (err) {
      setHooks(
        (prev) =>
          prev?.map((h) => (h.id === hook.id ? { ...h, status: hook.status, used: hook.used } : h)) ?? prev,
      )
      fail(err)
    }
  }

  const draw = () => {
    const open = (hooks ?? []).filter((h) => h.status === 'open')
    if (open.length === 0) return
    const pick = open[Math.floor(Math.random() * open.length)]
    setHighlightId(pick.id)
    if (highlightTimer.current !== null) window.clearTimeout(highlightTimer.current)
    highlightTimer.current = window.setTimeout(() => setHighlightId(null), 2500)
    listRef.current
      ?.querySelector(`[data-id="${pick.id}"]`)
      ?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
  }

  const remove = async (hook: CampaignHook) => {
    setError(null)
    try {
      await api.campaigns.deleteHook(campaignId, hook.id)
      setHooks((prev) => prev?.filter((h) => h.id !== hook.id) ?? prev)
    } catch (err) {
      fail(err)
    }
  }

  return (
    <section
      data-testid="gm-hooks"
      aria-labelledby="gm-hooks-h"
      className="kob-paper-sheet rounded-xl p-4 text-[#17111F] min-w-0 min-[70rem]:h-full min-[70rem]:flex min-[70rem]:flex-col min-[70rem]:min-h-0"
    >
      <div className="flex items-center justify-between gap-2">
        <GmSceneTitle id="gm-hooks-h" icon={<MessageCircle aria-hidden="true" />} seal="text-[#B51766]">
          Rumores, boatos e ganchos
        </GmSceneTitle>
        <div className="flex items-center gap-2 shrink-0">
        <button
          type="button"
          data-testid="gm-hook-draw"
          disabled={!(hooks ?? []).some((h) => h.status === 'open')}
          onClick={draw}
          className="min-h-[36px] max-[70rem]:min-h-[44px] shrink-0 inline-flex items-center gap-1.5 px-3 max-[70rem]:px-3.5 text-sm font-bold whitespace-nowrap rounded-lg border-2 border-[#17111F] bg-[#3FB5A8] hover:bg-[#2F9E91] shadow-[2px_2px_0_#17111F] cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline-2 focus-visible:outline-[#E5348B]"
        >
          <Dices className="w-4 h-4" aria-hidden="true" />
          Sortear
        </button>
        <GmExpandButton label="Rumores, boatos e ganchos" expanded={expanded} onToggle={onToggleExpand} className="max-[44rem]:hidden" />
        </div>
      </div>

      {!archived && (
        <form
          className="mt-3 flex flex-wrap items-center gap-2"
          onSubmit={(e) => {
            e.preventDefault()
            void add()
          }}
        >
          <label className="flex-1 min-w-[10rem]">
            <span className="sr-only">Novo rumor, boato ou gancho</span>
            <input
              type="text"
              data-testid="gm-hook-input"
              maxLength={300}
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder="Novo rumor, boato ou gancho"
              className="w-full min-h-[36px] max-[70rem]:min-h-[44px] rounded-lg border-2 border-[#17111F] bg-[#FFFDF7] px-3 text-sm max-[70rem]:text-[16px] focus:outline-none focus:border-[#6B3FA0]"
            />
          </label>
          <button
            type="submit"
            data-testid="gm-hook-add"
            disabled={adding || !text.trim()}
            className="min-h-[36px] max-[70rem]:min-h-[44px] shrink-0 inline-flex items-center gap-1.5 rounded-lg border-2 border-[#17111F] bg-[#F2C230] hover:bg-[#F7CF52] px-3 text-sm font-bold text-[#17111F] whitespace-nowrap shadow-[2px_2px_0_#17111F] cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline-2 focus-visible:outline-[#E5348B]"
          >
            <Plus className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Adicionar</span>
          </button>
        </form>
      )}

      {error && (
        <p role="alert" className="mt-2 mb-0 text-sm font-medium text-[#B8282E]">
          {error}
        </p>
      )}

      <div ref={listRef} className={`mt-3 max-h-72 max-[44rem]:max-h-none min-[70rem]:max-h-none min-[70rem]:flex-1 min-[70rem]:min-h-0 overflow-y-auto max-[44rem]:overflow-visible pr-1 max-[44rem]:pr-0 ${expanded ? EXPANDED_LIST : ''}`}>
        {hooks === null ? (
          loadError ? (
            <p role="alert" className="m-0 text-sm font-medium text-[#B8282E]">
              {loadError}{' '}
              <button
                type="button"
                onClick={onRetry}
                className="font-bold underline underline-offset-2 cursor-pointer"
              >
                Tentar de novo
              </button>
            </p>
          ) : (
            <p className="m-0 text-sm text-[#4A3B5C]">Carregando...</p>
          )
        ) : hooks.length === 0 ? (
          <p className="m-0 font-brush text-xl leading-tight text-[#5E4E70]">Nenhum rumor anotado ainda.</p>
        ) : (
          <ul className="m-0 p-0 list-none flex flex-col">
            {hooks.map((hook) => (
              <li
                key={hook.id}
                data-testid="gm-hook-item"
                data-id={hook.id}
                data-used={hook.used}
                className={`flex items-start gap-2 rounded py-1.5 max-[70rem]:py-2 max-[70rem]:min-h-[44px] border-t border-dashed border-[#C7B9A1] first:border-t-0 ${
                  highlightId === hook.id
                    ? 'outline-2 outline-[#E5348B] bg-[#FBE3EF]'
                    : hook.status !== 'open'
                      ? 'bg-[#F3EADB]/70'
                      : ''
                }`}
              >
                <button
                  type="button"
                  data-testid="gm-hook-status"
                  aria-label={`Situação: ${STATUS_LONG[hook.status]}`}
                  title="Clique para mudar"
                  disabled={archived}
                  onClick={() => void cycle(hook)}
                  className={`shrink-0 whitespace-nowrap min-h-[24px] max-[70rem]:min-h-[44px] px-2.5 rounded-full border-2 border-[#17111F] text-[11px] font-bold text-[#17111F] cursor-pointer disabled:cursor-not-allowed disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-[#E5348B] ${STATUS_STYLE[hook.status]}`}
                >
                  {STATUS_SHORT[hook.status]}
                </button>
                <p
                  className={`m-0 flex-1 min-w-0 text-sm leading-snug break-words ${
                    hook.status !== 'open' ? 'line-through text-[#8A7B99]' : ''
                  }`}
                >
                  {hook.text}
                </p>
                {!archived && (
                  <ScenePinButton
                    testId="gm-hook-pin"
                    inScene={isInScene(sceneCards, 'hook', hook.id)}
                    onPin={() => {
                      setError(null)
                      void pinToScene(campaignId, hookSceneDraft(hook), setSceneCards).catch(fail)
                    }}
                    onUnpin={() => {
                      setError(null)
                      void unpinFromScene(campaignId, sceneCards, 'hook', hook.id, setSceneCards).catch(fail)
                    }}
                    className="shrink-0 h-7 w-7 max-[70rem]:h-11 max-[70rem]:w-11 inline-flex items-center justify-center rounded-full cursor-pointer text-[#6B3FA0] hover:bg-[#F3EADB] focus-visible:outline-2 focus-visible:outline-[#E5348B]"
                  />
                )}
                {!archived && (
                  <ConfirmDeleteButton
                    label="Excluir rumor"
                    onConfirm={() => void remove(hook)}
                  />
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  )
}
