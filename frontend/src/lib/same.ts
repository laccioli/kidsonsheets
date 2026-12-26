/** Devolve o valor anterior quando o novo tem o mesmo conteúdo: guardado no estado, a tela não se redesenha. */
export function keepIfSame<T>(prev: T, next: T): T {
  return JSON.stringify(prev) === JSON.stringify(next) ? prev : next
}
