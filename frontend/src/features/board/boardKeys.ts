import type { BoardLettering } from '../../types/board'

/** No Mac, `Cmd` faz o papel do `Ctrl`. */
const MAC = /Mac|iPhone|iPad/.test(navigator.platform)
export const COMMAND_KEY = MAC ? 'Cmd' : 'Ctrl'

/** Computador: é onde os atalhos aparecem. A mesma regra está no CSS. */
export const DESKTOP = '(hover: hover) and (pointer: fine)'

export const ARROWS: Partial<Record<string, readonly [number, number]>> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
}

export const LETTERING_KEYS: Partial<Record<string, Exclude<keyof BoardLettering, 'font'>>> = {
  b: 'bold',
  i: 'italic',
  u: 'underline',
}

/** `Ctrl` (ou `Cmd`) sozinho: com `Shift` ou `Alt` o atalho é do navegador, e `AltGr` conta como os dois. */
export function isCommand(e: KeyboardEvent): boolean {
  const [main, other] = MAC ? [e.metaKey, e.ctrlKey] : [e.ctrlKey, e.metaKey]
  return main && !other && !e.altKey && !e.shiftKey
}
