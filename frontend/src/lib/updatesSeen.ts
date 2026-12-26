import { useSyncExternalStore } from 'react'
import { CHANGELOG } from './changelog'

const KEY = 'kob:updates-seen'
const listeners = new Set<() => void>()

/** Sem poder gravar, o aviso nunca sumiria: nesse caso ele nem aparece. */
let canStore = probe()

function probe(): boolean {
  const key = `${KEY}:probe`
  try {
    localStorage.setItem(key, '1')
    localStorage.removeItem(key)
    return true
  } catch {
    return false
  }
}

function keyFor(userId: number): string {
  return `${KEY}:${userId}`
}

function isUnseen(userId: number | undefined): boolean {
  const latest = CHANGELOG[0]?.version
  if (userId === undefined || !latest || !canStore) return false
  try {
    return localStorage.getItem(keyFor(userId)) !== latest
  } catch {
    return false
  }
}

/** Guarda que a conta já viu a versão mais recente das notas. */
export function markUpdatesSeen(userId: number): void {
  const latest = CHANGELOG[0]?.version
  if (!latest) return
  try {
    localStorage.setItem(keyFor(userId), latest)
  } catch {
    canStore = false
  }
  listeners.forEach((fn) => fn())
}

function subscribe(fn: () => void): () => void {
  // A chave vem nula quando outra aba limpa todo o armazenamento.
  const onStorage = (e: StorageEvent) => {
    if (e.key === null || e.key.startsWith(`${KEY}:`)) fn()
  }
  listeners.add(fn)
  window.addEventListener('storage', onStorage)
  return () => {
    listeners.delete(fn)
    window.removeEventListener('storage', onStorage)
  }
}

/** Há versão nas notas de atualização que a conta ainda não abriu neste navegador. */
export function useUnseenUpdates(userId: number | undefined): boolean {
  return useSyncExternalStore(subscribe, () => isUnseen(userId))
}
