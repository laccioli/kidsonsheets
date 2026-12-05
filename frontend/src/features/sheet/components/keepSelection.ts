import { Extension, type Editor } from '@tiptap/react'
import { Plugin, PluginKey } from '@tiptap/pm/state'
import { Decoration, DecorationSet } from '@tiptap/pm/view'

interface KeptRange {
  from: number
  to: number
}

const keepKey = new PluginKey<KeptRange | null>('kobKeepSelection')

/**
 * Mantém a seleção do editor visível enquanto um campo da barra ou popover de cor tem o foco:
 * o navegador apaga o destaque nativo quando o editor perde o foco, então pintamos o intervalo
 * guardado ({ from, to }) com `.kob-sel-keep` até o editor voltar a receber foco.
 */
export const KeepSelection = Extension.create({
  name: 'kobKeepSelection',
  addProseMirrorPlugins() {
    return [
      new Plugin<KeptRange | null>({
        key: keepKey,
        state: {
          init: () => null,
          apply: (tr, value) => {
            const meta = tr.getMeta(keepKey) as KeptRange | null | undefined
            if (meta !== undefined) return meta
            if (!value) return null
            if (!tr.docChanged) return value
            const max = tr.doc.content.size
            const from = Math.max(0, Math.min(tr.mapping.map(value.from), max))
            const to = Math.max(from, Math.min(tr.mapping.map(value.to), max))
            return from < to ? { from, to } : null
          },
        },
        props: {
          decorations(state) {
            const kept = keepKey.getState(state)
            if (!kept) return null
            const max = state.doc.content.size
            const from = Math.max(0, Math.min(kept.from, max))
            const to = Math.max(from, Math.min(kept.to, max))
            if (from >= to) return null
            return DecorationSet.create(state.doc, [Decoration.inline(from, to, { class: 'kob-sel-keep' })])
          },
          handleDOMEvents: {
            focus(view) {
              if (keepKey.getState(view.state)) view.dispatch(view.state.tr.setMeta(keepKey, null))
              return false
            },
          },
        },
      }),
    ]
  },
})

/** Liga ou desliga a decoração de seleção usando o intervalo guardado (ou a seleção atual se não vazia). */
export function setKeepSelection(
  editor: Editor,
  keep: boolean,
  savedRange?: { from: number; to: number } | null,
) {
  if (editor.isDestroyed) return
  const { view } = editor
  const cur = keepKey.getState(view.state)
  if (!keep) {
    if (!cur) return
    view.dispatch(view.state.tr.setMeta(keepKey, null))
    return
  }
  const sel = view.state.selection
  const range =
    !sel.empty
      ? { from: sel.from, to: sel.to }
      : savedRange && savedRange.from < savedRange.to
        ? savedRange
        : null
  if (!range) return
  if (cur && cur.from === range.from && cur.to === range.to) return
  view.dispatch(view.state.tr.setMeta(keepKey, range))
}
