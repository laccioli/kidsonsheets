import { useRef, useState, type FormEvent, type PointerEvent as ReactPointerEvent } from 'react'
import {
  ArrowDown,
  ArrowDownAZ,
  ArrowDownZA,
  ArrowUp,
  ChevronDown,
  ChevronsDownUp,
  ChevronsUpDown,
  DollarSign,
  GripVertical,
  Minus,
  Plus,
  Search,
  Star,
  Trash2,
  X,
} from 'lucide-react'
import { nameKey } from '../../../lib/text'
import type { BackpackSort } from '../sheetReducer'
import { usePointerReorder } from '../usePointerReorder'
import type { PresetItem } from '../../../types/presets'
import type { BackpackItem } from '../../../types/sheet'
import { useBump } from '../../../lib/motion'
import { QuickItemIcon, TabBackpackIcon } from '../icons/KobIcons'

interface BackpackTabProps {
  items: BackpackItem[]
  quickItems: PresetItem[]
  onQuickAdd: (name: string) => void
  onAddCustom: (item: BackpackItem) => void
  onUpdate: (id: string, patch: Partial<Omit<BackpackItem, 'id'>>) => void
  onRemove: (id: string) => void
  onMove: (id: string, toIndex: number) => void
  onSort: (by: BackpackSort) => void
  money: number
  onMoney: (money: number) => void
  sheetId?: string
}

/** Preferência de tela (não vai para o servidor): ids dos itens recolhidos, por ficha. */
function collapsedKey(sheetId: string): string {
  return `kob-sheets:backpack-collapsed:${sheetId}`
}

function loadCollapsed(sheetId?: string): Set<string> {
  if (!sheetId) return new Set()
  try {
    const raw = JSON.parse(localStorage.getItem(collapsedKey(sheetId)) ?? '[]') as unknown
    return new Set(Array.isArray(raw) ? raw.filter((v): v is string => typeof v === 'string') : [])
  } catch {
    return new Set()
  }
}

const formatMoney = (n: number) =>
  n.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2, useGrouping: false })

/** Lê "12,5", "12.50" ou "1.234,56"; devolve null se não for número. Limita a 0–999999,99 e a duas casas. */
/**
 * Nome do item. O servidor não aceita nome vazio, então o campo apagado fica só na tela (rascunho) enquanto a
 * pessoa digita o nome novo; se ela sair com o campo vazio, volta o nome que estava.
 */
function ItemNameField({ name, onName }: { name: string; onName: (name: string) => void }) {
  const [draft, setDraft] = useState<{ text: string; before: string } | null>(null)
  return (
    <input
      type="text"
      data-testid="backpack-item-name"
      maxLength={60}
      aria-label="Nome do item"
      value={draft ? draft.text : name}
      onChange={(e) => {
        const text = e.target.value.slice(0, 60)
        if (text.trim()) {
          setDraft(null)
          onName(text)
        } else {
          setDraft((d) => ({ text, before: d ? d.before : name }))
        }
      }}
      onBlur={() => {
        if (!draft) return
        if (draft.before !== name) onName(draft.before)
        setDraft(null)
      }}
      className="kob-ink-field flex-1 min-w-0 truncate px-1.5 py-0.5 text-[16px] font-bold text-[#17111F]"
    />
  )
}

function parseMoney(text: string): number | null {
  let t = text.trim().replace(/\s|\$/g, '')
  if (!t) return 0 // campo apagado = carteira vazia
  if (t.includes(',')) t = t.replace(/\./g, '').replace(',', '.')
  if (!/^\d*\.?\d*$/.test(t) || t === '.') return null
  const n = Number(t)
  if (!Number.isFinite(n)) return null
  return Math.round(Math.min(999999.99, Math.max(0, n)) * 100) / 100
}

function MoneyField({ money, onMoney }: { money: number; onMoney: (n: number) => void }) {
  const [text, setText] = useState<string | null>(null)
  const commit = () => {
    if (text === null) return
    const n = parseMoney(text)
    if (n !== null) onMoney(n)
    setText(null)
  }
  return (
    <label
      data-testid="backpack-wallet"
      className="shrink-0 inline-flex items-center gap-1.5 h-11 pl-2 pr-1.5 rounded-lg border-2 border-[#17111F] bg-[#5DBB73] shadow-[2px_2px_0_#17111F] text-[#17111F] cursor-text"
    >
      <DollarSign className="w-5 h-5 shrink-0" strokeWidth={2.5} aria-hidden="true" />
      <input
        type="text"
        inputMode="decimal"
        data-testid="backpack-money"
        aria-label="Dinheiro em dólares"
        value={text ?? formatMoney(money)}
        onFocus={(e) => {
          setText(formatMoney(money))
          e.currentTarget.select()
        }}
        onChange={(e) => setText(e.target.value.slice(0, 12))}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === 'Enter') e.currentTarget.blur()
        }}
        // O alvo de toque é o retângulo inteiro (o rótulo); o campo fica menor que ele, com verde em volta.
        style={{ minHeight: 0 }}
        className="w-[6.2rem] h-[30px] rounded border-2 border-[#17111F] bg-[#FFFDF7] px-1.5 py-0 text-right font-display text-base tabular-nums text-[#17111F] focus:outline-none focus:border-[#6B3FA0]"
      />
    </label>
  )
}

export function BackpackTab({
  items,
  quickItems,
  onQuickAdd,
  onAddCustom,
  onUpdate,
  onRemove,
  onMove,
  onSort,
  money,
  onMoney,
  sheetId,
}: BackpackTabProps) {
  const [newName, setNewName] = useState('')
  const [query, setQuery] = useState('')
  const q = nameKey(query)
  const listRef = useRef<HTMLDivElement | null>(null)
  const barRef = useRef<HTMLDivElement | null>(null)
  const { dragId, dragTo, registerCard, startDrag, moveDrag, endDrag } = usePointerReorder({
    ids: items.map((i) => i.id),
    listRef,
    barRef,
    onMove,
  })
  const [lastSort, setLastSort] = useState<BackpackSort | null>(null)
  const nameNext: BackpackSort = lastSort === 'name' ? 'name-desc' : 'name'
  const applySort = (by: BackpackSort) => {
    setLastSort(by)
    onSort(by)
  }
  const [collapsed, setCollapsed] = useState<Set<string>>(() => loadCollapsed(sheetId))
  const updateCollapsed = (next: Set<string>) => {
    setCollapsed(next)
    if (!sheetId) return
    try {
      const saved = new Set(items.map((i) => i.id))
      const ids = [...next].filter((id) => saved.has(id))
      if (ids.length === 0) localStorage.removeItem(collapsedKey(sheetId))
      else localStorage.setItem(collapsedKey(sheetId), JSON.stringify(ids))
    } catch {
      // Sem armazenamento: a preferência vale só até recarregar.
    }
  }
  const toggleOne = (id: string) => {
    const next = new Set(collapsed)
    if (next.has(id)) next.delete(id)
    else next.add(id)
    updateCollapsed(next)
  }
  const allCollapsed = items.length > 0 && items.every((i) => collapsed.has(i.id))
  const visible = items.filter(
    (i) => !q || nameKey(i.name).includes(q) || nameKey(i.notes ?? '').includes(q),
  )
  const reorderOn = !q

  const handleAdd = (e: FormEvent) => {
    e.preventDefault()
    const trimmed = newName.trim()
    if (!trimmed) return
    onAddCustom({
      id: crypto.randomUUID(),
      name: trimmed.slice(0, 60),
      quantity: 1,
      notes: '',
      favorite: false,
    })
    setNewName('')
  }

  return (
    <div className="space-y-3">
      {/* Bloco fixo único: Bolso Rápido, novo item, carteira, ordenações e busca. */}
      <div
        ref={barRef}
        data-testid="backpack-bar"
        className="sticky -top-4 max-lg:top-[62px] z-10 -mx-3.5 sm:-mx-4 -mt-3.5 sm:-mt-4 px-3.5 sm:px-4 pt-3.5 sm:pt-4 pb-2 bg-[#F3EADB] border-b-2 border-[#17111F]/15 flex flex-col gap-2 max-sm:gap-1.5"
      >
        {/* 8 itens rápidos com ícones ilustrados (fileira horizontal no celular, 4 colunas no desktop) */}
        <div>
          <div className="flex flex-col sm:flex-row sm:items-baseline sm:justify-between gap-x-2 mb-1.5 max-sm:mb-1">
            <h3 className="font-display text-lg uppercase tracking-wide text-[#17111F] leading-none">
              Bolso Rápido Anos 80
            </h3>
            <span className="max-sm:hidden text-xs font-medium text-[#5E4E70]">
              1 clique adiciona · repetir soma
            </span>
          </div>
          <div className="flex flex-nowrap overflow-x-auto snap-x snap-mandatory gap-1.5 pb-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden sm:grid sm:grid-cols-4 sm:gap-2 sm:overflow-visible sm:pb-0">
            {quickItems.map((preset) => (
              <button
                key={preset.id}
                type="button"
                data-testid={`backpack-quick-${preset.id}`}
                onClick={() => onQuickAdd(preset.name)}
                className="min-h-[44px] max-sm:shrink-0 max-sm:snap-start flex items-center gap-2 px-2.5 py-1.5 rounded-lg border-2 border-[#17111F] bg-[#FAF5EC] hover:bg-[#F2C230]/40 text-left text-xs font-bold text-[#17111F] shadow-[2px_2px_0_#17111F] active:translate-x-[1px] active:translate-y-[1px] transition-all cursor-pointer focus-visible:outline-2 focus-visible:outline-[#E5348B]"
              >
                <QuickItemIcon itemId={preset.id} className="w-6 h-6 shrink-0" />
                <span className="leading-tight whitespace-nowrap sm:whitespace-normal sm:line-clamp-2">{preset.name}</span>
              </button>
            ))}
          </div>
        </div>

        {/* Novo item livre */}
        <form onSubmit={handleAdd} className="flex items-center gap-2">
          <input
            type="text"
            data-testid="backpack-add-name"
            maxLength={60}
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder="Outro item..."
            aria-label="Nome do novo item"
            className="flex-1 min-w-0 min-h-[40px] rounded-lg border-2 border-[#17111F] bg-[#FFFDF7] px-3 py-1.5 text-[15px] text-[#17111F] placeholder:text-[#6E5D80] focus:outline-none focus:border-[#6B3FA0]"
          />
          <button
            type="submit"
            data-testid="backpack-add"
            disabled={!newName.trim() || items.length >= 60}
            className="min-h-[40px] inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg border-2 border-[#17111F] bg-[#3FB5A8] hover:bg-[#2F9E91] disabled:opacity-50 font-display text-base uppercase tracking-wide text-[#17111F] shadow-[2px_2px_0_#17111F] cursor-pointer shrink-0"
          >
            <Plus className="w-4 h-4" aria-hidden="true" />
            <span>Guardar</span>
          </button>
        </form>

        {/* Linha 1 da mochila: título (encolhe) e carteira (não quebra). */}
        <div className="flex items-center justify-between gap-2">
          <h3 className="min-w-0 flex-1 truncate font-display text-lg uppercase tracking-wide text-[#17111F]">
            <span className="max-sm:hidden">Dentro da </span>Mochila ({items.length}/60)
          </h3>
          <MoneyField money={money} onMoney={onMoney} />
        </div>
        {/* Linha 2: recolher/abrir (largura fixa) à esquerda; estrela e A–Z à direita. */}
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            data-testid="backpack-collapse-all"
            disabled={items.length === 0}
            onClick={() => updateCollapsed(allCollapsed ? new Set() : new Set(items.map((i) => i.id)))}
            className="w-[40px] sm:w-[10.5rem] min-h-[40px] inline-flex items-center justify-center gap-1.5 px-0 sm:px-2 py-1.5 rounded-lg border-2 border-[#17111F] bg-[#FFFDF7] hover:bg-[#EAE0CE] disabled:opacity-50 text-sm font-bold text-[#17111F] cursor-pointer shrink-0"
          >
            {allCollapsed ? <ChevronsUpDown className="w-4 h-4" aria-hidden="true" /> : <ChevronsDownUp className="w-4 h-4" aria-hidden="true" />}
            <span className="max-sm:sr-only">{allCollapsed ? 'Abrir todos' : 'Recolher todos'}</span>
          </button>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              data-testid="backpack-sort-favorite"
              aria-label="Favoritos primeiro"
              title="Favoritos primeiro"
              disabled={items.length < 2}
              onClick={() => applySort('favorite')}
              className="h-[40px] w-[40px] inline-flex items-center justify-center rounded-lg border-2 border-[#17111F] bg-[#FFFDF7] hover:bg-[#EAE0CE] disabled:opacity-50 cursor-pointer text-[#17111F] focus-visible:outline-3 focus-visible:outline-[#E5348B]"
            >
              <Star className="w-5 h-5 fill-[#F2C230]" aria-hidden="true" />
            </button>
            <button
              type="button"
              data-testid="backpack-sort"
              data-next={nameNext}
              title={nameNext === 'name' ? 'Organizar de A a Z' : 'Organizar de Z a A'}
              aria-label={nameNext === 'name' ? 'Organizar de A a Z' : 'Organizar de Z a A'}
              disabled={items.length < 2}
              onClick={() => applySort(nameNext)}
              className="min-h-[40px] min-w-[4.6rem] inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-lg border-2 border-[#17111F] bg-[#FFFDF7] hover:bg-[#EAE0CE] disabled:opacity-50 text-sm font-bold text-[#17111F] cursor-pointer shrink-0"
            >
              {nameNext === 'name' ? <ArrowDownAZ className="w-4 h-4" aria-hidden="true" /> : <ArrowDownZA className="w-4 h-4" aria-hidden="true" />}
              <span>{nameNext === 'name' ? 'A–Z' : 'Z–A'}</span>
            </button>
          </div>
        </div>
        {/* Linha 3: busca na largura toda. */}
        <div className="relative">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#5E4E70]" aria-hidden="true" />
          <input
            type="text"
            data-testid="backpack-search"
            aria-label="Buscar na mochila"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar por nome ou anotação..."
            className="w-full min-h-[38px] rounded-lg border-2 border-[#17111F] bg-[#FFFDF7] pl-8 pr-9 py-1 text-[15px] text-[#17111F] placeholder:text-[#7D6E8F] focus:outline-none focus:border-[#6B3FA0]"
          />
          {query && (
            <button
              type="button"
              data-testid="backpack-search-clear"
              aria-label="Limpar busca"
              onClick={() => setQuery('')}
              className="absolute right-1 top-1/2 -translate-y-1/2 h-8 w-8 inline-flex items-center justify-center rounded text-[#4A3B5C] hover:bg-[#EAE0CE] cursor-pointer"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          )}
        </div>
      </div>

      {items.length === 0 ? (
        <div className="rounded-xl border-2 border-dashed border-[#B8A990] bg-[#FAF5EC]/70 p-6 text-center">
          <TabBackpackIcon className="w-10 h-10 mx-auto mb-2" />
          <p className="text-[15px] font-medium text-[#5E4E70]">
            Sua mochila está vazia. Pegue uma lanterna ou walkie-talkie antes de sair!
          </p>
        </div>
      ) : (
        <div ref={listRef} data-drag-to={dragTo ?? undefined} className="space-y-2">
          {visible.length === 0 && (
            <p data-testid="backpack-search-empty" className="text-[15px] italic text-[#5E4E70] py-2">
              Nenhum item encontrado.
            </p>
          )}
          {visible.map((item) => {
            const isCollapsed = collapsed.has(item.id)
            const index = items.findIndex((i) => i.id === item.id)
            const dragging = dragId === item.id
            const fav = !!item.favorite
            return (
              <div
                key={item.id}
                ref={(el) => registerCard(item.id, el)}
                data-testid="backpack-item"
                data-favorite={fav ? 'true' : 'false'}
                data-collapsed={isCollapsed ? 'true' : 'false'}
                data-dragging={dragging ? 'true' : 'false'}
                className={`relative kob-slide-in rounded-lg border-2 border-[#17111F] bg-[#FAF5EC] px-3 py-2 ${
                  dragging ? 'shadow-[6px_8px_0_#17111F]' : 'shadow-[2px_2px_0_#17111F]'
                }`}
              >
                <div className="flex items-center gap-x-1 lg:gap-x-1.5">
                  {reorderOn && (
                    <span className="inline-flex items-center shrink-0">
                      <span className="inline-flex lg:flex-col">
                        <button
                          type="button"
                          data-testid="backpack-move-up"
                          aria-label="Mover para cima"
                          title="Mover para cima"
                          disabled={index <= 0}
                          onClick={() => onMove(item.id, index - 1)}
                          className="min-h-[34px] min-w-[24px] lg:min-h-0 lg:h-[17px] lg:min-w-[22px] inline-flex items-center justify-center rounded text-[#17111F] hover:bg-[#EAE0CE] disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer"
                        >
                          <ArrowUp className="w-4 h-4" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          data-testid="backpack-move-down"
                          aria-label="Mover para baixo"
                          title="Mover para baixo"
                          disabled={index >= items.length - 1}
                          onClick={() => onMove(item.id, index + 1)}
                          className="min-h-[34px] min-w-[24px] lg:min-h-0 lg:h-[17px] lg:min-w-[22px] inline-flex items-center justify-center rounded text-[#17111F] hover:bg-[#EAE0CE] disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer"
                        >
                          <ArrowDown className="w-4 h-4" aria-hidden="true" />
                        </button>
                      </span>
                      <span
                        data-testid="backpack-drag"
                        title="Arrastar para mudar a ordem"
                        aria-hidden="true"
                        onPointerDown={(e: ReactPointerEvent<HTMLElement>) => startDrag(item.id, e)}
                        onPointerMove={moveDrag}
                        onPointerUp={(e) => endDrag(e, true)}
                        onPointerCancel={(e) => endDrag(e, false)}
                        onLostPointerCapture={(e) => endDrag(e, false)}
                        style={{ touchAction: 'none' }}
                        className="inline-flex min-h-[34px] max-lg:min-h-[44px] min-w-[24px] lg:min-w-[22px] items-center justify-center rounded text-[#5E4E70] hover:bg-[#EAE0CE] cursor-grab active:cursor-grabbing"
                      >
                        <GripVertical className="w-4 h-4" aria-hidden="true" />
                      </span>
                    </span>
                  )}
                  <button
                    type="button"
                    data-testid="backpack-collapse"
                    aria-expanded={!isCollapsed}
                    aria-label={isCollapsed ? 'Abrir item' : 'Recolher item'}
                    title={isCollapsed ? 'Abrir' : 'Recolher'}
                    onClick={() => toggleOne(item.id)}
                    className="min-h-[34px] min-w-[28px] lg:min-w-[34px] inline-flex items-center justify-center rounded text-[#17111F] hover:bg-[#EAE0CE] cursor-pointer shrink-0 focus-visible:outline-3 focus-visible:outline-[#E5348B]"
                  >
                    <ChevronDown className={`w-5 h-5 kob-chevron ${isCollapsed ? '-rotate-90' : ''}`} aria-hidden="true" />
                  </button>

                  <ItemNameField name={item.name} onName={(name) => onUpdate(item.id, { name })} />

                  {/* Controle compacto de quantidade, imediatamente à esquerda da estrela. */}
                  <div className="inline-flex items-center rounded-md border-2 border-[#17111F] bg-[#F2C230] shrink-0">
                    <button
                      type="button"
                      aria-label={`Diminuir quantidade de ${item.name}`}
                      onClick={() => onUpdate(item.id, { quantity: Math.max(1, item.quantity - 1) })}
                      className="w-6 lg:w-7 h-7 inline-flex items-center justify-center text-[#17111F] hover:bg-[#E5B320] cursor-pointer"
                    >
                      <Minus className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                    <QuantityInput
                      name={item.name}
                      quantity={item.quantity}
                      onChange={(quantity) => onUpdate(item.id, { quantity })}
                    />
                    <button
                      type="button"
                      aria-label={`Aumentar quantidade de ${item.name}`}
                      onClick={() => onUpdate(item.id, { quantity: Math.min(99, item.quantity + 1) })}
                      className="w-6 lg:w-7 h-7 inline-flex items-center justify-center text-[#17111F] hover:bg-[#E5B320] cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  </div>

                  <button
                    type="button"
                    data-testid="backpack-favorite"
                    aria-pressed={fav}
                    aria-label={fav ? `Tirar ${item.name} dos favoritos` : `Favoritar ${item.name}`}
                    title={fav ? 'Favorito' : 'Favoritar'}
                    onClick={() => onUpdate(item.id, { favorite: !fav })}
                    className="min-h-[34px] min-w-[28px] lg:min-w-[34px] inline-flex items-center justify-center rounded text-[#17111F] hover:bg-[#EAE0CE] cursor-pointer shrink-0 focus-visible:outline-3 focus-visible:outline-[#E5348B]"
                  >
                    <Star className={`w-5 h-5 ${fav ? 'fill-[#F2C230]' : ''}`} aria-hidden="true" />
                  </button>
                  {!isCollapsed && (
                    <button
                      type="button"
                      aria-label={`Remover ${item.name}`}
                      onClick={() => onRemove(item.id)}
                      className="min-h-[34px] min-w-[26px] lg:min-w-[34px] inline-flex items-center justify-center rounded text-[#B8282E] hover:bg-[#FDECEB] cursor-pointer shrink-0"
                    >
                      <Trash2 className="w-4 h-4" aria-hidden="true" />
                    </button>
                  )}
                </div>

                {!isCollapsed && (
                  <input
                    type="text"
                    maxLength={200}
                    aria-label={`Notas sobre ${item.name}`}
                    value={item.notes}
                    onChange={(e) => onUpdate(item.id, { notes: e.target.value })}
                    placeholder="Anotação (pilhas, onde achou...)"
                    className="kob-ink-field w-full mt-1 px-1.5 py-0.5 text-[15px] text-[#4A3B5C]"
                  />
                )}
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}

/** Quantidade do item: dá um pulso quando o número muda (somar item repetido, + ou -). */
function QuantityInput({
  name,
  quantity,
  onChange,
}: {
  name: string
  quantity: number
  onChange: (quantity: number) => void
}) {
  const bump = useBump(quantity)
  // Rascunho enquanto digita. Gravar a cada tecla remontava o campo (a animação usa `key`) e tirava o foco
  // depois do primeiro dígito; agora o valor só é gravado ao sair do campo ou no Enter.
  const [draft, setDraft] = useState<string | null>(null)
  const commit = () => {
    if (draft === null) return
    const n = Number.parseInt(draft, 10)
    setDraft(null)
    if (!Number.isNaN(n)) onChange(Math.max(1, Math.min(99, n)))
  }
  return (
    <span key={bump} className={`inline-flex ${bump > 0 && draft === null ? 'kob-bump' : ''}`}>
      <input
        type="text"
        inputMode="numeric"
        data-testid="backpack-quantity"
        aria-label={`Quantidade de ${name}`}
        value={draft ?? String(quantity)}
        onFocus={(e) => {
          setDraft(String(quantity))
          e.currentTarget.select()
        }}
        onChange={(e) => setDraft(e.target.value.replace(/[^0-9]/g, '').slice(0, 2))}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === 'Enter') e.currentTarget.blur()
        }}
        className="w-7 lg:w-9 bg-transparent text-center font-display text-base text-[#17111F] focus:outline-none"
      />
    </span>
  )
}
