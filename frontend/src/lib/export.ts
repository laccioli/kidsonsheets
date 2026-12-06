import type { ExportedSheetFile } from '../types/api'
import type { IntimacyRules } from '../types/presets'
import {
  createBlankSheetData,
  isAttributeId,
  isValidIntimacyId,
  MAX_INJURIES,
  MAX_NOTEBOOK_PAGES,
  type AgeGroupId,
  type Injury,
  type IntimacyOptionId,
  type Notebook,
  type NotebookPage,
  type SheetData,
  type TiptapDocument,
} from '../types/sheet'
import { DEFAULT_INTIMACY_RULES, sanitizeIntimacy } from './intimacy'

export function buildExportPayload(data: SheetData, portraitDataUrl: string | null): ExportedSheetFile {
  return {
    format: 'kob-sheets',
    format_version: 1,
    exported_at: new Date().toISOString(),
    sheet: { data },
    portrait: portraitDataUrl,
  }
}

export function downloadJsonFile(payload: ExportedSheetFile, characterName: string): void {
  const safeName =
    characterName
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9-_]+/gi, '-')
      .replace(/^-+|-+$/g, '') || 'ficha-kob'

  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `${safeName}.kob.json`
  document.body.appendChild(a)
  a.click()
  a.remove()
  URL.revokeObjectURL(url)
}

function asString(value: unknown, max: number): string {
  return typeof value === 'string' ? value.slice(0, max) : ''
}

function normalizeInjuries(raw: unknown): Injury[] {
  if (!Array.isArray(raw)) return []
  const seen = new Set<string>()
  const result: Injury[] = []
  for (const item of raw) {
    if (result.length >= MAX_INJURIES) break
    if (!item || typeof item !== 'object') continue
    const rec = item as Record<string, unknown>
    const id = typeof rec.id === 'string' ? rec.id.trim().slice(0, 64) : ''
    const name = typeof rec.name === 'string' ? rec.name.trim().slice(0, 60) : ''
    if (!id || !name || seen.has(id)) continue
    seen.add(id)
    const stat = isAttributeId(rec.stat) ? rec.stat : null
    const rawPenalty =
      typeof rec.penalty === 'number' && Number.isFinite(rec.penalty) ? Math.round(rec.penalty) : 1
    const penalty = Math.max(1, Math.min(5, rawPenalty))
    result.push({ id, name, stat, penalty })
  }
  return result
}

function isDoc(value: unknown): value is TiptapDocument {
  return (
    !!value && typeof value === 'object' && !Array.isArray(value) && (value as { type?: unknown }).type === 'doc'
  )
}

/** Caderno de qualquer época: null, documento único ou {pages}. */
export function normalizeNotebook(raw: unknown): Notebook {
  if (isDoc(raw)) {
    return { pages: [{ id: 'page-1', title: '', content: raw }] }
  }
  if (!raw || typeof raw !== 'object' || !Array.isArray((raw as { pages?: unknown }).pages)) {
    return { pages: [] }
  }
  const seen = new Set<string>()
  const all: NotebookPage[] = []
  for (const item of (raw as { pages: unknown[] }).pages) {
    if (!item || typeof item !== 'object') continue
    const rec = item as Record<string, unknown>
    let id = typeof rec.id === 'string' && rec.id.length > 0 ? rec.id.slice(0, 40) : ''
    if (!id || seen.has(id)) id = `page-${all.length + 1}-${Math.random().toString(36).slice(2, 7)}`
    seen.add(id)
    all.push({
      id,
      title: asString(rec.title, 60),
      content: isDoc(rec.content) ? rec.content : null,
    })
  }
  if (all.length <= MAX_NOTEBOOK_PAGES) return { pages: all }

  // Mais páginas que o limite (ficha da v1.2): mantém as primeiras como estão e junta o excedente
  // no fim da última, igual ao servidor: título como H3 (se houver) e depois o conteúdo.
  const pages = all.slice(0, MAX_NOTEBOOK_PAGES)
  const last = pages[MAX_NOTEBOOK_PAGES - 1]
  const merged: unknown[] = []
  for (const page of all.slice(MAX_NOTEBOOK_PAGES - 1)) {
    const title = page.title.trim()
    if (page !== last && title) {
      merged.push({ type: 'heading', attrs: { level: 3 }, content: [{ type: 'text', text: title }] })
    }
    const nodes = (page.content as { content?: unknown } | null)?.content
    if (Array.isArray(nodes)) merged.push(...nodes)
  }
  pages[MAX_NOTEBOOK_PAGES - 1] = {
    ...last,
    content: merged.length > 0 ? ({ type: 'doc', content: merged } as unknown as TiptapDocument) : null,
  }
  return { pages }
}

export function normalizeSheetData(
  raw: unknown,
  rules: IntimacyRules = DEFAULT_INTIMACY_RULES,
): SheetData {
  const blank = createBlankSheetData()
  if (!raw || typeof raw !== 'object') {
    throw new Error('Estrutura de ficha inválida.')
  }
  const obj = raw as Partial<SheetData> & { notebook?: unknown }

  // Intimidade: só ids válidos, sem repetição, e depois a regra da seção 4.1.
  const rawIntimacy = Array.isArray(obj.consent?.intimacy) ? obj.consent.intimacy : []
  const seenIntimacy = new Set<IntimacyOptionId>()
  const cleanIntimacy: IntimacyOptionId[] = []
  for (const item of rawIntimacy) {
    if (isValidIntimacyId(item) && !seenIntimacy.has(item) && cleanIntimacy.length < 5) {
      seenIntimacy.add(item)
      cleanIntimacy.push(item)
    }
  }

  const identityRaw = (
    obj.identity && typeof obj.identity === 'object' ? obj.identity : {}
  ) as unknown as Record<string, unknown>
  const asGroup = (v: unknown): AgeGroupId | null =>
    v === 'child' || v === 'teen' || v === 'adult' ? v : null
  const identity = {
    ...blank.identity,
    ...identityRaw,
    age_group: asGroup(identityRaw.age_group),
    age_bonus_group: asGroup(identityRaw.age_bonus_group),
  } as SheetData['identity']
  const rawBike = (obj.bike && typeof obj.bike === 'object' ? obj.bike : {}) as Record<string, unknown>

  return {
    schema_version: 1,
    identity,
    attributes: {
      brains: { ...blank.attributes.brains, ...(obj.attributes?.brains ?? {}) },
      brawn: { ...blank.attributes.brawn, ...(obj.attributes?.brawn ?? {}) },
      fight: { ...blank.attributes.fight, ...(obj.attributes?.fight ?? {}) },
      flight: { ...blank.attributes.flight, ...(obj.attributes?.flight ?? {}) },
      charm: { ...blank.attributes.charm, ...(obj.attributes?.charm ?? {}) },
      grit: { ...blank.attributes.grit, ...(obj.attributes?.grit ?? {}) },
    },
    // Moedas acesas fora de ordem (ficha antiga) são mostradas pela quantidade, em sequência.
    tokens:
      Array.isArray(obj.tokens) && obj.tokens.length === 5
        ? (Array.from({ length: 5 }, (_, i) => i < obj.tokens!.filter(Boolean).length) as SheetData['tokens'])
        : blank.tokens,
    strengths: Array.isArray(obj.strengths) ? obj.strengths : blank.strengths,
    injuries: normalizeInjuries((obj as { injuries?: unknown }).injuries),
    // Só os campos que o servidor conhece (ele recusa campo extra com 422).
    bike: {
      color: asString(rawBike.color, 40),
      color_effect: asString(rawBike.color_effect, 300),
      upgrade: asString(rawBike.upgrade, 300),
      upgrade_effect: asString(rawBike.upgrade_effect, 300),
      description: asString(rawBike.description, 1000),
      damaged: Boolean(rawBike.damaged),
      damage_notes: asString(rawBike.damage_notes, 300),
    },
    details: {
      ...blank.details,
      ...(obj.details && typeof obj.details === 'object' ? obj.details : {}),
      questions: Array.isArray(obj.details?.questions) ? obj.details.questions : [],
    },
    backpack: Array.isArray(obj.backpack)
      ? obj.backpack.map((item) => ({ ...item, favorite: item?.favorite === true }))
      : blank.backpack,
    money:
      typeof obj.money === 'number' && Number.isFinite(obj.money)
        ? Math.round(Math.min(999999.99, Math.max(0, obj.money)) * 100) / 100
        : 0,
    relationships: Array.isArray(obj.relationships)
      ? obj.relationships.map((rel) => {
          const raw = rel as unknown as Record<string, unknown>
          const h = typeof raw.hearts === 'number' && Number.isFinite(raw.hearts) ? Math.round(raw.hearts) : 0
          const kind = raw.kind === 'positive' || raw.kind === 'negative' || raw.kind === 'unknown' ? raw.kind : null
          return {
            ...rel,
            icon: raw.icon === 'skull' ? ('skull' as const) : ('heart' as const),
            hearts: Math.max(0, Math.min(5, h)),
            kind,
            question: asString(raw.question, 300),
            answer: asString(raw.answer, 1000),
            tag: asString(raw.tag, 30).trim(),
          }
        })
      : blank.relationships,
    notebook: normalizeNotebook(obj.notebook),
    consent: {
      ...blank.consent,
      ...(obj.consent && typeof obj.consent === 'object' ? obj.consent : {}),
      intimacy: sanitizeIntimacy(cleanIntimacy, rules, identity.age_group, identity.age),
      lines: Array.isArray(obj.consent?.lines) ? obj.consent.lines : [],
      veils: Array.isArray(obj.consent?.veils) ? obj.consent.veils : [],
    },
  }
}

export function parseImportedSheetFile(text: string): { data: SheetData; portrait: string | null } {
  let parsed: unknown
  try {
    parsed = JSON.parse(text)
  } catch {
    throw new Error('O arquivo selecionado não é um JSON válido.')
  }

  if (!parsed || typeof parsed !== 'object') {
    throw new Error('Arquivo inválido: formato não reconhecido.')
  }

  const record = parsed as Partial<ExportedSheetFile>
  if (record.format !== 'kob-sheets' || record.format_version !== 1 || !record.sheet?.data) {
    throw new Error('Este arquivo não é uma ficha exportada pelo Kids on Sheets (v1).')
  }

  const data = normalizeSheetData(record.sheet.data)
  const portrait =
    typeof record.portrait === 'string' && record.portrait.startsWith('data:image/')
      ? record.portrait
      : null

  return { data, portrait }
}
