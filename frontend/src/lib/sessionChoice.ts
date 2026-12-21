import { useCallback, useState } from 'react'

function read(key: string | null): string | null {
  if (!key) return null
  try {
    return sessionStorage.getItem(key)
  } catch {
    return null
  }
}

function write(key: string | null, value: string): void {
  if (!key) return
  try {
    sessionStorage.setItem(key, value)
  } catch {
    // Sem armazenamento (modo restrito): a escolha vale só até recarregar.
  }
}

/**
 * Estado de uma escolha entre opções fixas (guia, visão) que sobrevive a recarregar a página
 * na mesma aba do navegador. Sem chave, funciona como um estado comum.
 */
export function useSessionChoice<T extends string>(
  key: string | null,
  allowed: readonly T[],
  fallback: T,
): [T, (value: T) => void] {
  const [value, setValue] = useState<T>(() => {
    const saved = read(key)
    return saved !== null && (allowed as readonly string[]).includes(saved) ? (saved as T) : fallback
  })
  const set = useCallback(
    (next: T) => {
      setValue(next)
      write(key, next)
    },
    [key],
  )
  return [value, set]
}

/** O mesmo, para um índice inteiro a partir de zero (página atual de uma lista). */
export function useSessionIndex(key: string | null): [number, (value: number) => void] {
  const [value, setValue] = useState<number>(() => {
    const saved = Number(read(key))
    return Number.isInteger(saved) && saved > 0 ? saved : 0
  })
  const set = useCallback(
    (next: number) => {
      setValue(next)
      write(key, String(next))
    },
    [key],
  )
  return [value, set]
}
