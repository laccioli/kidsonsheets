import type { SheetData } from '../types/sheet'

export interface SheetDraft {
  base_version: number
  data: SheetData
  saved_at: string
}

export function draftKey(sheetId: string): string {
  return `kob-sheets:draft:${sheetId}`
}

export function loadDraft(sheetId: string): SheetDraft | null {
  try {
    const raw = localStorage.getItem(draftKey(sheetId))
    if (!raw) return null
    const parsed = JSON.parse(raw) as Partial<SheetDraft>
    if (
      typeof parsed.base_version === 'number' &&
      parsed.data &&
      typeof parsed.data === 'object' &&
      typeof parsed.saved_at === 'string'
    ) {
      return parsed as SheetDraft
    }
    return null
  } catch {
    return null
  }
}

export function saveDraft(sheetId: string, baseVersion: number, data: SheetData): void {
  try {
    const payload: SheetDraft = {
      base_version: baseVersion,
      data,
      saved_at: new Date().toISOString(),
    }
    localStorage.setItem(draftKey(sheetId), JSON.stringify(payload))
  } catch {
    // Ignora falha de cota do localStorage
  }
}

export function clearDraft(sheetId: string): void {
  try {
    localStorage.removeItem(draftKey(sheetId))
  } catch {
    // Ignora erro ao limpar
  }
}
