import { nameKey } from '../../lib/text'
import type { CampaignNpc } from '../../types/campaign'
import { DEFAULT_NAME_OPTIONS, NAME_DECADES, randomName, type NameGender, type NameOptions } from './names'

/** Categorias prontas de NPC, na ordem da guia de NPCs. */
export const FIXED_NPC_CATEGORIES = ['Professores', 'Adolescentes', 'Policiais', 'Moradores']

const GENDER_IDS: readonly NameGender[] = ['any', 'male', 'female']

/** Sorteia um nome com as opções gravadas pelo gerador de nomes (sem o traço); sem nada gravado, as padrão. */
export function rollSceneName(): string {
  let options: NameOptions = DEFAULT_NAME_OPTIONS
  try {
    const raw = window.localStorage.getItem('kob:gm-names')
    const data: unknown = raw ? JSON.parse(raw) : null
    if (typeof data === 'object' && data !== null) {
      const rec = data as Record<string, unknown>
      options = {
        gender: GENDER_IDS.find((g) => g === rec.gender) ?? DEFAULT_NAME_OPTIONS.gender,
        decades: Array.isArray(rec.decades)
          ? NAME_DECADES.filter((d) => (rec.decades as unknown[]).includes(d))
          : [],
        middleName: rec.middleName === true,
      }
    }
  } catch {
    options = DEFAULT_NAME_OPTIONS
  }
  return randomName(options)
}

/** Copia a imagem para a área de transferência como PNG. */
export async function copyImageToClipboard(url: string): Promise<void> {
  const res = await fetch(url, { credentials: 'same-origin' })
  if (!res.ok) throw new Error('fetch')
  let blob = await res.blob()
  if (blob.type !== 'image/png') {
    const bitmap = await createImageBitmap(blob)
    const canvas = document.createElement('canvas')
    canvas.width = bitmap.width
    canvas.height = bitmap.height
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('canvas')
    ctx.drawImage(bitmap, 0, 0)
    blob = await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('png'))), 'image/png'),
    )
  }
  await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })])
}

/** NPCs por categoria (fixas primeiro, depois as outras em ordem alfabética), filtrados pela busca. */
export function groupNpcs(list: CampaignNpc[], query: string) {
  const q = nameKey(query)
  const shown = new Map<string, string>()
  for (const c of FIXED_NPC_CATEGORIES) shown.set(nameKey(c), c)
  const extras = new Map<string, string>()
  for (const npc of list) {
    const key = nameKey(npc.category)
    if (!shown.has(key) && !extras.has(key)) extras.set(key, npc.category.trim())
  }
  const sorted = [...extras.entries()].sort((a, b) => a[0].localeCompare(b[0], 'pt-BR'))
  const all = [...shown.entries(), ...sorted].map(([key, label]) => ({ key, label }))
  return {
    categories: all.map((c) => c.label),
    groups: all
      .map((c) => ({
        ...c,
        items: list.filter(
          (n) =>
            nameKey(n.category) === c.key &&
            (q === '' || [n.name, n.trope, n.note].some((text) => nameKey(text).includes(q))),
        ),
      }))
      .filter((g) => g.items.length > 0),
  }
}

const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/

/** Só números; os dois-pontos entram sozinhos ao digitar o segundo dígito e não travam o apagar. */
export function maskTime(raw: string, prev = ''): string {
  const digits = raw.replace(/\D/g, '').slice(0, 4)
  if (digits.length > 2) return `${digits.slice(0, 2)}:${digits.slice(2)}`
  if (digits.length === 2 && raw.length > prev.length) return `${digits}:`
  return digits
}

/** Completa ao sair do campo: "9" vira 09:00, "15" ou "15:" vira 15:00, "15:3" vira 15:30. */
export function completeTime(value: string): string {
  const digits = value.replace(/\D/g, '').slice(0, 4)
  if (digits === '') return ''
  if (digits.length === 1) return `0${digits}:00`
  if (digits.length === 2) return `${digits}:00`
  if (digits.length === 3) return `${digits.slice(0, 2)}:${digits[2]}0`
  return `${digits.slice(0, 2)}:${digits.slice(2)}`
}

/** Vazio ou HH:MM entre 00:00 e 23:59. */
export function isValidTime(value: string): boolean {
  return value === '' || TIME_RE.test(value)
}

/** Valor antigo ("22h15", "9:05") vira HH:MM quando dá; senão, vazio. */
export function legacyTime(value: string): string {
  const v = value.trim()
  if (TIME_RE.test(v)) return v
  const m = /^(\d{1,2})\s*[h:]\s*(\d{2})?$/i.exec(v)
  if (!m) return ''
  const out = `${m[1].padStart(2, '0')}:${m[2] ?? '00'}`
  return TIME_RE.test(out) ? out : ''
}

const SHORT_MONTHS = ['jan.', 'fev.', 'mar.', 'abr.', 'mai.', 'jun.', 'jul.', 'ago.', 'set.', 'out.', 'nov.', 'dez.']

/** AAAA-MM-DD vira "6 de out. de 1986". */
export function formatLongDate(iso: string): string {
  const m = /^(\d{1,4})-(\d{2})-(\d{2})$/.exec(iso)
  if (!m) return iso
  return `${+m[3]} de ${SHORT_MONTHS[+m[2] - 1] ?? m[2]} de ${+m[1]}`
}

/** Tempo decorrido como MM:SS e, passando de uma hora, H:MM:SS. */
export function formatElapsed(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000))
  const h = Math.floor(total / 3600)
  const mm = String(Math.floor((total % 3600) / 60)).padStart(2, '0')
  const ss = String(total % 60).padStart(2, '0')
  return h > 0 ? `${h}:${mm}:${ss}` : `${mm}:${ss}`
}

/** Nome da foto sem a extensão, aparado e cortado em 80: vira o nome da pista. */
export function fileTitle(file: File): string {
  return file.name.replace(/\.[^./\\]+$/, '').trim().slice(0, 80)
}

/** Botão de ação com texto: mesma medida do "Gerar" do gerador de nomes. */
export const BTN_ACTION =
  'min-h-[36px] max-[70rem]:min-h-[44px] shrink-0 inline-flex items-center justify-center gap-1.5 px-3 text-sm font-bold whitespace-nowrap rounded-lg border-2 border-[#17111F] shadow-[2px_2px_0_#17111F] cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline-2 focus-visible:outline-[#E5348B]'

/** Botão quadrado com ícone e fundo (o dado de sortear). */
export const BTN_SQUARE =
  'h-9 w-9 max-[70rem]:h-11 max-[70rem]:w-11 shrink-0 inline-flex items-center justify-center rounded-lg border-2 border-[#17111F] shadow-[2px_2px_0_#17111F] cursor-pointer disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-[#E5348B]'

/** Lista de cartão expandido: abaixo de 70rem, perde o teto de altura e cresce com a página. */
export const EXPANDED_LIST = 'max-[70rem]:!max-h-none'

/** Campo ao lado de botão: a mesma altura dos botões. */
export const FIELD_BESIDE =
  'w-full min-w-0 min-h-[36px] max-[70rem]:min-h-[44px] rounded-lg border-2 border-[#17111F] bg-[#FFFDF7] px-3 text-sm max-[70rem]:text-[16px] text-[#17111F] placeholder:text-[#8A7B9B] focus:outline-none focus:border-[#6B3FA0]'
