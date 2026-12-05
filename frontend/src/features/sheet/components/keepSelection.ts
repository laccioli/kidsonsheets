import { Extension, type Editor } from '@tiptap/react'
import { Plugin, PluginKey } from '@tiptap/pm/state'
import { Decoration, DecorationSet } from '@tiptap/pm/view'

const keepKey = new PluginKey<boolean>('kobKeepSelection')

/**
 * Mantém a seleção do editor visível enquanto um campo da barra (tamanho, hex, fonte) tem o foco:
 * o navegador apaga o destaque nativo quando o editor perde o foco, então a seleção do ProseMirror
 * ganha uma decoração com a cor de seleção. O estado interno do editor não muda (a seleção continua a mesma).
 */
export const KeepSelection = Extension.create({
  name: 'kobKeepSelection',
  addProseMirrorPlugins() {
    return [
      new Plugin<boolean>({
        key: keepKey,
        state: {
          init: () => false,
          apply: (tr, value) => {
            const meta = tr.getMeta(keepKey) as boolean | undefined
            return meta === undefined ? value : meta
          },
        },
        props: {
          decorations(state) {
            if (!keepKey.getState(state)) return null
            const { from, to, empty } = state.selection
            if (empty) return null
            return DecorationSet.create(state.doc, [Decoration.inline(from, to, { class: 'kob-sel-keep' })])
          },
          handleDOMEvents: {
            focus(view) {
              if (keepKey.getState(view.state)) view.dispatch(view.state.tr.setMeta(keepKey, false))
              return false
            },
          },
        },
      }),
    ]
  },
})

/** Liga ou desliga a decoração de seleção (só vale enquanto o editor está sem foco). */
export function setKeepSelection(editor: Editor, keep: boolean) {
  if (editor.isDestroyed) return
  const { view } = editor
  if (keepKey.getState(view.state) === keep) return
  view.dispatch(view.state.tr.setMeta(keepKey, keep))
}
