import { useEffect, useRef, useState } from 'react'

/**
 * Contador que sobe sempre que `value` muda depois da primeira renderização.
 * Serve de `key` para reiniciar uma animação CSS só quando o valor mudou (nunca na entrada).
 */
export function useBump(value: unknown): number {
  const prev = useRef(value)
  const [n, setN] = useState(0)
  useEffect(() => {
    if (prev.current !== value) {
      prev.current = value
      setN((x) => x + 1)
    }
  }, [value])
  return n
}
