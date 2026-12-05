import { Extension } from '@tiptap/react'

export const MIN_FONT_SIZE = 10
export const MAX_FONT_SIZE = 64
export const FONT_SIZE_PRESETS = [12, 14, 16, 18, 20, 24, 28, 32, 40, 48]
export const DEFAULT_FONT_SIZE = 16

/**
 * Fator da altura de linha do texto em px: a caixa da linha tem de caber a letra com ascendentes altas
 * (medido: as fontes do seletor vão de 1,14 a 1,39 vezes o tamanho; Patrick Hand é a mais alta). O resultado sobe para o proximo multiplo do passo da pauta.
 */
export const FONT_LINE_FACTOR = 1.4

/** Quantas linhas da pauta um texto de `size` px ocupa (1, 2 ou 3). */
export function linesForFontSize(size: number): number {
  const steps = Math.ceil((size * FONT_LINE_FACTOR) / 30 - 1e-9)
  return Math.max(1, steps)
}

export function clampFontSize(size: number): number {
  return Math.max(MIN_FONT_SIZE, Math.min(MAX_FONT_SIZE, Math.round(size)))
}

declare module '@tiptap/core' {
  interface Commands<ReturnType> {
    notebookFontSize: {
      setNotebookFontSize: (size: number) => ReturnType
      unsetNotebookFontSize: () => ReturnType
    }
  }
}

/** Atributo `fontSize` (px) em cima do TextStyle. O line-height do trecho vai junto, em multiplo do passo (`--nb-line`). */
export const FontSize = Extension.create({
  name: 'notebookFontSize',

  addGlobalAttributes() {
    return [
      {
        types: ['textStyle'],
        attributes: {
          fontSize: {
            default: null,
            parseHTML: (element: HTMLElement) => {
              const value = parseFloat(element.style.fontSize)
              return Number.isFinite(value) && value > 0 ? clampFontSize(value) : null
            },
            renderHTML: (attributes: Record<string, unknown>) => {
              const raw = attributes.fontSize
              const size = typeof raw === 'number' ? raw : Number(raw)
              if (!Number.isFinite(size) || size <= 0) return {}
              const px = clampFontSize(size)
              const lines = linesForFontSize(px)
              if (lines <= 1) return { style: `font-size:${px}px` }
              // Texto de 2 ou 3 linhas da pauta: a caixa da linha tem altura exata (multiplo do passo) e fica
              // encostada embaixo da linha (vertical-align: bottom), entao a linha de base do bloco continua na
              // linha de baixo e a caixa cresce para cima. Tamanhos e fontes misturados na mesma linha nunca somam
              // fracao, porque a altura nao depende da metrica da fonte. O glifo e levado de volta para a linha
              // de base do bloco por 'top' (so visual).
              return {
                style: `font-size:${px}px;line-height:calc(var(--nb-line) * ${lines});vertical-align:bottom;position:relative;top:calc(var(--nb-line) * ${lines / 2} - 0.34em - var(--nb-below, 9.5px));background-color:var(--nb-paper);padding:0 3px;border-radius:2px`,
              }
            },
          },
        },
      },
    ]
  },

  addCommands() {
    return {
      setNotebookFontSize:
        (size: number) =>
        ({ chain }) =>
          chain().setMark('textStyle', { fontSize: clampFontSize(size) }).run(),
      unsetNotebookFontSize:
        () =>
        ({ chain }) =>
          chain().setMark('textStyle', { fontSize: null }).removeEmptyTextStyle().run(),
    }
  },
})
