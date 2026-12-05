/** Chave de comparação de nomes: sem maiúsculas, sem acentos, sem espaços nas pontas. */
export function nameKey(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .replace(/\s+/g, ' ')
    .toLowerCase()
}
