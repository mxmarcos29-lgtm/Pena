import { Mark, Extension, mergeAttributes, markInputRule, markPasteRule, textInputRule, wrappingInputRule, InputRule } from '@tiptap/core'
import { ySyncPluginKey } from 'y-prosemirror'
import BulletList from '@tiptap/extension-bullet-list'
import { TextSelection, Plugin, PluginKey } from '@tiptap/pm/state'
import { Decoration, DecorationSet } from '@tiptap/pm/view'
import { checkText } from '../lib/revisao.js'
import { TAGS } from '../lib/text.js'

// Marcação manual: Ideia, Provisório, Revisar, Pesquisar (Alt+1..4)
export const Tag = Mark.create({
  name: 'tag',
  inclusive: false,
  excludes: 'tag',
  addAttributes() {
    return { kind: { default: 'ideia', parseHTML: (el) => el.getAttribute('data-tag'), renderHTML: (a) => ({ 'data-tag': a.kind }) } }
  },
  parseHTML() { return [{ tag: 'span[data-tag]' }] },
  renderHTML({ HTMLAttributes }) { return ['span', mergeAttributes(HTMLAttributes, { class: `tag tag-${HTMLAttributes['data-tag']}` }), 0] },
  addCommands() {
    return {
      toggleTag: (kind) => ({ editor, commands, state }) => {
        if (state.selection.empty) commands.extendToWord?.()
        const active = editor.isActive('tag', { kind })
        return active ? commands.unsetMark('tag', { extendEmptyMarkRange: true }) : commands.setMark('tag', { kind })
      },
    }
  },
  // Markdown: ==texto== vira Ideia (como o "marcador" do Ulysses)
  addInputRules() { return [markInputRule({ find: /(?:^|\s)(==(?!\s+==)((?:[^=]+))==(?!\s+==))$/, type: this.type, getAttributes: () => ({ kind: 'ideia' }) })] },
  addPasteRules() { return [markPasteRule({ find: /(?:^|\s)(==(?!\s+==)((?:[^=]+))==(?!\s+==))/g, type: this.type, getAttributes: () => ({ kind: 'ideia' }) })] },
  addKeyboardShortcuts() {
    const out = {}
    for (const t of TAGS) out[`Alt-${t.key}`] = () => this.editor.commands.toggleTag(t.kind)
    out['Alt-0'] = () => this.editor.commands.unsetMark('tag', { extendEmptyMarkRange: true })
    return out
  },
})

// Marcação manual de personagem: liga um trecho a uma ficha
export const Mention = Mark.create({
  name: 'mention',
  inclusive: false,
  addAttributes() {
    return { charId: { default: null, parseHTML: (el) => el.getAttribute('data-char'), renderHTML: (a) => ({ 'data-char': a.charId }) } }
  },
  parseHTML() { return [{ tag: 'span[data-char]' }] },
  renderHTML({ HTMLAttributes }) { return ['span', mergeAttributes(HTMLAttributes, { class: 'mention' }), 0] },
})

// Estilos prontos de parágrafo (valem para o parágrafo onde está o cursor, ou para todos os selecionados)
export const ESTILOS = [
  { id: null, label: 'Parágrafo', key: '0' },
  { id: 'dialogo', label: 'Diálogo', key: '1' },
  { id: 'carta', label: 'Carta / bilhete', key: '2' },
  { id: 'epigrafe', label: 'Epígrafe', key: '3' },
  { id: 'centro', label: 'Centralizado', key: '4' },
  { id: 'sem-recuo', label: 'Sem recuo', key: '5' },
]
export const ParagraphStyle = Extension.create({
  name: 'paragraphStyle',
  addGlobalAttributes() {
    return [{
      types: ['paragraph'],
      attributes: {
        // Enter começa um parágrafo normal (não herda o estilo)
        estilo: {
          default: null,
          keepOnSplit: false,
          parseHTML: (el) => el.getAttribute('data-estilo'),
          renderHTML: (a) => (a.estilo && a.estilo !== 'normal' ? { 'data-estilo': a.estilo, class: `p-${a.estilo}` } : a.estilo === 'normal' ? { 'data-estilo': 'normal' } : {}),
        },
        // Recuo da primeira linha (Tab liga, Shift+Tab tira); o próximo parágrafo continua com recuo
        recuo: {
          default: null,
          keepOnSplit: true,
          parseHTML: (el) => (el.getAttribute('data-recuo') == null ? null : el.getAttribute('data-recuo') === 'sim'),
          renderHTML: (a) => (a.recuo == null ? {} : { 'data-recuo': a.recuo ? 'sim' : 'nao' }),
        },
      },
    }]
  },
  addCommands() {
    return {
      // Aplica um estilo aos parágrafos selecionados. Diálogo põe o travessão; Parágrafo numa fala vira 'normal'.
      setEstilo: (estilo) => ({ state, tr, dispatch }) => {
        const { from, to } = state.selection
        const items = []
        state.doc.nodesBetween(from, to, (n, pos) => { if (n.type.name === 'paragraph') { items.push([n, pos]); return false } return true })
        if (!items.length) return false
        if (!dispatch) return true
        for (const [n, pos] of items.reverse()) {
          const dash = DASH_START.test(n.textContent)
          let next = estilo
          if (estilo === 'dialogo' && !dash) tr.insertText('— ', pos + 1)
          if (!estilo && dash) next = 'normal'
          tr.setNodeMarkup(pos, undefined, { ...n.attrs, estilo: next, recuo: estilo === 'dialogo' && n.attrs.recuo === false ? null : n.attrs.recuo })
        }
        tr.setMeta('noAutoDialog', true)
        return true
      },
    }
  },
  addOptions() { return { dialog: true } },
  addStorage() { return { lastAuto: null } },
  // Diálogo automático: "- " no começo vira "— " e o parágrafo vira Diálogo.
  // Regra simples: Diálogo = parágrafo que começa com travessão. Escolher "Parágrafo" numa fala
  // marca o estilo 'normal' e ela não volta a virar diálogo.
  addProseMirrorPlugins() {
    const ext = this
    return [new Plugin({
      key: new PluginKey('autoDialogo'),
      appendTransaction(trs, _old, state) {
        if (!ext.options.dialog) return null
        if (!trs.some((t) => t.docChanged)) return null
        if (trs.some((t) => t.getMeta(ySyncPluginKey) || t.getMeta('composition') != null || t.getMeta('noAutoDialog'))) return null
        return normalizeDialog(state, changedRanges(trs), ext)
      },
      view: (view) => {
        // Celular: o teclado "compõe" as palavras; confere de novo quando a composição termina
        const onEnd = () => setTimeout(() => {
          if (!ext.options.dialog || view.isDestroyed || view.composing) return
          const { $from } = view.state.selection
          const tr = normalizeDialog(view.state, [[$from.start() - 1, $from.end() + 1]], ext)
          if (tr) view.dispatch(tr)
        }, 30)
        view.dom.addEventListener('compositionend', onEnd)
        return { destroy: () => view.dom.removeEventListener('compositionend', onEnd) }
      },
    })]
  },
  onCreate() {
    // Arruma textos antigos: Diálogo sem travessão volta a ser parágrafo; fala com travessão vira Diálogo
    setTimeout(() => {
      const ed = this.editor
      if (!this.options.dialog || !ed || ed.isDestroyed) return
      const tr = normalizeDialog(ed.state, null, this)
      if (tr) { tr.setMeta('addToHistory', false); ed.view.dispatch(tr) }
    }, 1500)
  },
  addKeyboardShortcuts() {
    const out = {
      // Backspace logo depois do travessão automático: volta a ser "- " normal
      Backspace: () => {
        const ed = this.editor, la = this.storage.lastAuto
        const { $from, empty } = ed.state.selection
        if (!empty || !la || Date.now() - la.at > 5000 || $from.parent.type.name !== 'paragraph') return false
        if ($from.parentOffset !== 2 || !$from.parent.textContent.startsWith('— ') || $from.before() !== la.pos) return false
        this.storage.lastAuto = null
        const tr = ed.state.tr.insertText('- ', $from.start(), $from.start() + 2)
        tr.setNodeMarkup($from.before(), undefined, { ...$from.parent.attrs, estilo: 'normal' }).setMeta('noAutoDialog', true)
        ed.view.dispatch(tr)
        return true
      },
      Tab: () => {
        const ed = this.editor
        if (ed.isActive('listItem')) return ed.commands.sinkListItem('listItem') || true
        if (ed.isActive('paragraph')) return ed.commands.updateAttributes('paragraph', { recuo: true })
        return true
      },
      'Shift-Tab': () => {
        const ed = this.editor
        if (ed.isActive('listItem')) return ed.commands.liftListItem('listItem') || true
        if (ed.isActive('paragraph')) return ed.commands.updateAttributes('paragraph', { recuo: false })
        return true
      },
    }
    for (const e of ESTILOS) out[`Alt-Shift-${e.key}`] = () => this.editor.chain().focus().setEstilo(e.id).run()
    return out
  },
})

// Trechos do documento final que mudaram nestas transações
function changedRanges(trs) {
  let ranges = []
  for (const tr of trs) {
    ranges = ranges.map(([a, b]) => [tr.mapping.map(a, -1), tr.mapping.map(b, 1)])
    tr.steps.forEach((step, i) => {
      const rest = tr.mapping.slice(i + 1)
      step.getMap().forEach((_os, _oe, ns, ne) => ranges.push([rest.map(ns, -1), rest.map(ne, 1)]))
    })
  }
  return ranges
}

const DASH_START = /^\s*[—–]/
const HYPHEN_START = /^(\s*)(--?|–) /
function normalizeDialog(state, ranges, ext) {
  let tr = null
  const T = () => (tr ||= state.tr)
  // só olha os parágrafos que mudaram (ou o texto todo, ao abrir o capítulo)
  const size = state.doc.content.size
  const lo = ranges ? Math.max(0, Math.min(...ranges.map((r) => r[0]))) : 0
  const hi = ranges ? Math.min(size, Math.max(...ranges.map((r) => r[1]))) : size
  if (ranges && !ranges.length) return null
  state.doc.nodesBetween(lo, hi, (node, pos) => {
    if (node.type.name !== 'paragraph') return node.isBlock && !node.isTextblock
    const text = node.textContent
    const touched = !ranges || ranges.some(([a, b]) => a <= pos + node.nodeSize && b >= pos)
    const est = node.attrs.estilo
    // travessão repetido no começo ("— —", "— - "): fica um só
    const dup = touched && ranges ? /^(\s*— )(?:[—–]|-{1,2})(?: |(?=\S))/.exec(text) : null
    if (dup && node.firstChild?.isText) {
      const from = (tr ? tr.mapping.map(pos) : pos) + 1 + dup[1].length
      T().delete(from, from + dup[0].length - dup[1].length)
      return false
    }
    const m = touched && ranges && est !== 'normal' ? HYPHEN_START.exec(text) : null
    // só converte se o começo do parágrafo é texto puro (sem nós especiais antes)
    if (m && node.firstChild?.isText) {
      const from = (tr ? tr.mapping.map(pos) : pos) + 1 + m[1].length
      T().insertText('— ', from, from + m[2].length + 1)
      T().setNodeMarkup(tr.mapping.map(pos), undefined, { ...node.attrs, estilo: 'dialogo', recuo: node.attrs.recuo || null })
      if (ext) ext.storage.lastAuto = { pos: tr.mapping.map(pos), at: Date.now() }
      return false
    }
    const dash = DASH_START.test(text)
    if (dash && !est) T().setNodeMarkup(tr ? tr.mapping.map(pos) : pos, undefined, { ...node.attrs, estilo: 'dialogo', recuo: node.attrs.recuo || null })
    else if (!dash && est === 'dialogo' && (touched || !ranges)) T().setNodeMarkup(tr ? tr.mapping.map(pos) : pos, undefined, { ...node.attrs, estilo: null })
    return false
  })
  return tr
}

// Seleciona a palavra sob o cursor (para marcar/sinônimos sem precisar selecionar)
export const WordSelect = Extension.create({
  name: 'wordSelect',
  addCommands() {
    return {
      extendToWord: () => ({ state, tr, dispatch }) => {
        const { $from } = state.selection
        const text = $from.parent.textContent
        const off = $from.parentOffset
        const isW = (c) => /[\p{L}\p{N}'’-]/u.test(c)
        let a = off, b = off
        while (a > 0 && isW(text[a - 1])) a--
        while (b < text.length && isW(text[b])) b++
        if (a === b) return false
        const start = $from.start() + a, end = $from.start() + b
        if (dispatch) tr.setSelection(TextSelection.create(tr.doc, start, end))
        return true
      },
    }
  },
})

// ---------- Modo revisão: destaca no texto os pontos encontrados pelas regras offline ----------
export const revKey = new PluginKey('revisao')

function computeRevision(ext, doc) {
  if (!ext.storage.on) { ext.storage.issues = []; return DecorationSet.empty }
  const issues = [], decos = []
  doc.descendants((node, pos) => {
    if (!node.isTextblock) return
    let text = ''
    const map = []
    node.forEach((child, off) => {
      if (child.isText) { for (let i = 0; i < child.text.length; i++) map.push(pos + 1 + off + i); text += child.text }
      else { map.push(pos + 1 + off); text += '\n' }
    })
    for (const r of checkText(text)) {
      const key = `${r.rule}|${text.slice(Math.max(0, r.from - 12), r.to + 12)}`
      if (ext.storage.ignored.has(key)) continue
      const from = map[r.from], to = map[r.to - 1] + 1
      issues.push({ ...r, from, to, key })
      decos.push(Decoration.inline(from, to, { class: 'rev rev-' + r.kind, title: r.msg }))
    }
    return false
  })
  ext.storage.issues = issues
  return DecorationSet.create(doc, decos)
}

export const Revision = Extension.create({
  name: 'revision',
  addOptions() { return { ignored: [] } },
  addStorage() { return { on: false, issues: [], ignored: new Set() } },
  onCreate() { this.storage.ignored = new Set(this.options.ignored || []) },
  addCommands() {
    return {
      setRevision: (on) => ({ tr }) => { this.storage.on = on; tr.setMeta(revKey, { refresh: true }); return true },
      ignoreIssue: (key) => ({ tr }) => { this.storage.ignored.add(key); tr.setMeta(revKey, { refresh: true }); return true },
    }
  },
  addProseMirrorPlugins() {
    const ext = this
    return [new Plugin({
      key: revKey,
      state: {
        init: (_, state) => computeRevision(ext, state.doc),
        apply: (tr, old, _o, ns) => (tr.docChanged || tr.getMeta(revKey) ? computeRevision(ext, ns.doc) : old),
      },
      props: { decorations: (state) => revKey.getState(state) },
    })]
  },
})

// Diálogo: "- " no começo vira travessão (e não lista); "--" vira travessão em qualquer lugar.
// Lista com marcadores continua disponível com "* " ou pelo botão.
export const Travessao = Extension.create({
  name: 'travessao',
  addInputRules() {
    return [
      // "--" depois de uma letra vira travessão (o caractere digitado entra no lugar do segundo hífen)
      new InputRule({ find: /[^\s-]--$/, handler: ({ state, range }) => { state.tr.insertText('—', range.to - 1, range.to) } }),
    ]
  },
})
export const BulletListNoDash = BulletList.extend({
  addOptions() { return { ...this.parent?.(), dash: false } },
  // nos livros, "- " é diálogo; lista com "* " ou "+ ". Nos cadernos, "- " também vira lista.
  addInputRules() { return [wrappingInputRule({ find: this.options.dash ? /^\s*([-+*])\s$/ : /^\s*([*+])\s$/, type: this.type })] },
})
