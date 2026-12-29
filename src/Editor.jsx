import { useEffect, useRef, useState } from 'react'
import { useEditor, EditorContent } from '@tiptap/react'
import StarterKit from '@tiptap/starter-kit'
import Underline from '@tiptap/extension-underline'
import Placeholder from '@tiptap/extension-placeholder'
import Collaboration from '@tiptap/extension-collaboration'
import Focus from '@tiptap/extension-focus'
import { ySyncPluginKey } from 'y-prosemirror'
import { Tag, Mention, ParagraphStyle, WordSelect, ESTILOS, Revision, Travessao, BulletListNoDash } from './editor/extensions.js'
import { chapterDoc, saveVersion, isMissing } from './lib/docs.js'
import { cloud, onSyncState } from './lib/sync.js'
import { analyze, countWords, TAGS } from './lib/text.js'
import { maps, putItem, logWriting, createCharacter, chaptersOf } from './lib/store.js'
import { withDayStart } from './lib/goals.js'
import { Icon } from './ui.jsx'

export const FONTS = { serif: 'Literata, Georgia, serif', classica: '"Crimson Text", Georgia, serif', sans: 'Inter, system-ui, sans-serif', mono: '"IBM Plex Mono", ui-monospace, monospace' }
export const WIDTHS = { estreita: 560, media: 680, larga: 840 }
const isMac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform)
const ALT = isMac ? '⌥' : 'Alt+'

export default function ChapterEditor({ chapter, book, characters, onEditor, onStats, onOpenCharacter, focusMode, typewriter, jump, onJumped, toast, look = {}, revision = false }) {
  const { ydoc, ready } = chapterDoc(chapter.id)
  const [loaded, setLoaded] = useState(false)
  const [missing, setMissing] = useState(false) // o texto ainda não chegou neste aparelho
  const base = useRef(null) // contagem no início da sessão deste capítulo
  const lastWords = useRef(null) // última contagem medida aqui
  const notMine = useRef(0) // palavras que vieram da nuvem, de versões ou de juntar capítulos (não contam como escritas)
  const typed = useRef(false)
  const secs = useRef(0)
  const lastSnap = useRef({ words: null, at: Date.now(), edits: 0 })
  const lastEdit = useRef(0)
  const timer = useRef(null)
  const editorRef = useRef(null)
  const loadedRef = useRef(false)
  loadedRef.current = loaded
  const onOpenCharacterRef = useRef(onOpenCharacter)
  onOpenCharacterRef.current = onOpenCharacter
  const isNew = useRef(!chapter.words && Date.now() - (chapter.createdAt || 0) < 8000).current

  useEffect(() => { let on = true; ready.then(() => { if (!on) return; cloud.focus('c:' + chapter.id); setLoaded(true) }); return () => { on = false } }, [ready])
  useEffect(() => {
    if (!loaded) return
    const check = () => setMissing(isMissing(chapter.id))
    check()
    ydoc.on('update', check)
    const off = onSyncState(check)
    return () => { ydoc.off('update', check); off() }
  }, [loaded])

  const editor = useEditor({
    extensions: [
      StarterKit.configure({ history: false, heading: { levels: [2, 3] }, bulletList: false }),
      BulletListNoDash.configure({ dash: book.kind === 'caderno' }), Travessao,
      Underline,
      Placeholder.configure({ placeholder: 'Comece a escrever…' }),
      Collaboration.configure({ document: ydoc, field: 'default' }),
      Focus.configure({ className: 'has-focus', mode: 'deepest' }),
      Tag, Mention, ParagraphStyle.configure({ dialog: book.kind !== 'caderno' }), WordSelect,
      Revision.configure({ ignored: chapter.revIgnore || [] }),
    ],
    editorProps: {
      attributes: { class: 'manuscript', spellcheck: 'true', lang: 'pt-BR', 'aria-label': 'Texto do capítulo' },
      // títulos colados de outros programas entram nos dois níveis que o app usa
      transformPastedHTML: (h) => h.replace(/<(\/?)h1\b/gi, '<$1h2').replace(/<(\/?)h[4-6]\b/gi, '<$1h3'),
      // Colar texto em Markdown (ex.: vindo do Ulysses) já formatado
      handlePaste(view, event) {
        const dt = event.clipboardData
        if (!dt || dt.types.includes('text/html')) return false
        const txt = dt.getData('text/plain')
        if (!txt || !/(^|\n)#{1,3} \S|\*\*[^*\n]+\*\*|==[^=\n]+==/.test(txt)) return false
        const { from, to } = view.state.selection
        import('marked').then(({ marked }) => {
          // cada linha é um parágrafo (como em qualquer editor); "- " no começo continua sendo fala
          const md = txt.replace(/\r/g, '').split('\n').map((l) => l.replace(/^(\s*)-\s/, '$1— ')).join('\n\n')
          const html = marked.parse(md.replace(/==([^=\n]+)==/g, '<span data-tag="ideia">$1</span>').replace(/^#\s/gm, '## '), { breaks: false })
          editorRef.current?.chain().focus().insertContentAt({ from, to }, html).run()
        }).catch(() => editorRef.current?.chain().focus().insertContentAt({ from, to }, txt.split(/\n+/).map((l) => ({ type: 'paragraph', content: l ? [{ type: 'text', text: l }] : [] }))).run())
        return true
      },
      // clique ou toque num nome marcado abre a ficha (o evento 'click' funciona também no toque)
      handleDOMEvents: {
        click: (view, event) => {
          const m = event.target.closest?.('.mention')
          if (m && m.dataset.char) onOpenCharacterRef.current?.(m.dataset.char, { fromText: true })
          return false
        },
      },
    },
    onUpdate({ editor, transaction }) {
      const remote = transaction.getMeta(ySyncPluginKey)?.isChangeOrigin
      if (remote || transaction.getMeta('naoContar')) {
        const n = (d) => countWords(d.textBetween(0, d.content.size, '\n', ' '))
        notMine.current += n(transaction.doc) - n(transaction.before)
      }
      if (!remote) {
        typed.current = true
        lastSnap.current.edits++
        const now = Date.now()
        const gap = (now - lastEdit.current) / 1000
        if (lastEdit.current && gap < 120) secs.current += gap
        lastEdit.current = now
      }
      clearTimeout(timer.current)
      timer.current = setTimeout(() => measure(editor), 600)
    },
  }, [chapter.id])

  function measure(ed) {
    // sem o texto carregado (ou ainda não baixado), medir gravaria "0 palavras" por cima da contagem certa
    if (!ed || ed.isDestroyed || !loadedRef.current) return
    const a = analyze(ed.state.doc)
    if (!a.words && isMissing(chapter.id)) return
    if (base.current == null) base.current = a.words
    const prev = maps.chapters.get(chapter.id)?.words ?? 0
    // metas: guarda quanto havia no começo do dia
    const g = withDayStart(maps.chapters.get(chapter.id)?.goal, prev)
    if (g) putItem(maps.chapters, chapter.id, { goal: g })
    const bk = maps.books.get(chapter.bookId)
    if (bk?.goal) {
      const bw = chaptersOf(maps.chapters.toJSON(), bk.id).reduce((s, c) => s + (c.words || 0), 0)
      const bg = withDayStart(bk.goal, bw)
      if (bg) putItem(maps.books, bk.id, { goal: bg })
    }
    const mine = lastWords.current == null ? 0 : a.words - lastWords.current - notMine.current
    const spent = Math.floor(secs.current)
    if (typed.current && (mine > 0 || spent > 0)) { logWriting({ words: Math.max(0, mine), seconds: spent, bookId: chapter.bookId }); secs.current -= spent }
    lastWords.current = a.words; notMine.current = 0; typed.current = false
    const tagList = a.tagList.slice(0, 60).map((t) => ({ kind: t.kind, text: t.text.slice(0, 120), pos: t.pos }))
    const cur = maps.chapters.get(chapter.id) || {}
    if (cur.words !== a.words || cur.preview !== a.preview || JSON.stringify(cur.tags) !== JSON.stringify(a.tags) || JSON.stringify(cur.mentions) !== JSON.stringify(a.mentions) || JSON.stringify(cur.tagList) !== JSON.stringify(tagList))
      putItem(maps.chapters, chapter.id, { words: a.words, chars: a.chars, tags: a.tags, mentions: a.mentions, tagList, preview: a.preview })
    onStats?.({ ...a, session: a.words - base.current })
    // versão automática a cada 10 minutos de escrita, se algo mudou
    if (lastSnap.current.words == null) lastSnap.current.words = a.words
    // (conta também quem reescreve sem mudar o total de palavras)
    if (Date.now() - lastSnap.current.at > 10 * 60 * 1000 && lastSnap.current.edits >= 40) {
      saveVersion(chapter.id, ed.getJSON(), { auto: true, words: a.words })
      lastSnap.current = { words: a.words, at: Date.now(), edits: 0 }
    }
  }

  useEffect(() => {
    if (!editor) return
    editorRef.current = editor
    try { if (localStorage.getItem('escrita.debug') === '1') window.escritaEditor = editor } catch {}
    onEditor(editor)
    return () => {
      // ao sair do capítulo, registra o que faltou contar e guarda uma versão se mudou bastante
      clearTimeout(timer.current)
      if (typed.current) measure(editor)
      const a = analyze(editor.state.doc)
      if (lastSnap.current.words != null && lastSnap.current.edits >= 10 && (Math.abs(a.words - lastSnap.current.words) >= 30 || lastSnap.current.edits >= 150)) saveVersion(chapter.id, editor.getJSON(), { auto: true, words: a.words })
      onEditor(null)
    }
  }, [editor])

  // mede assim que o texto do aparelho estiver carregado
  useEffect(() => { if (!editor || !loaded) return; const t = setTimeout(() => measure(editor), 60); return () => clearTimeout(t) }, [editor, loaded])

  // No PC, ao abrir um capítulo o cursor já fica no fim do texto, pronto para escrever
  useEffect(() => {
    if (!editor || !loaded || isNew || jump != null) return
    let fine = false
    try { fine = window.matchMedia('(pointer: fine)').matches } catch {}
    if (fine) setTimeout(() => { if (!editor.isDestroyed && !document.activeElement?.closest('input,textarea,select')) editor.commands.focus('end') }, 120)
  }, [editor, loaded])

  // Modo revisão ligado/desligado
  useEffect(() => { if (editor && !editor.isDestroyed) editor.commands.setRevision(revision) }, [editor, revision])

  // Pular para uma marcação
  useEffect(() => {
    if (!editor || !loaded || jump == null) return
    const t = setTimeout(() => {
      const pos = Math.min(jump, editor.state.doc.content.size)
      editor.chain().focus().setTextSelection(pos).scrollIntoView().run()
      onJumped?.()
    }, 250)
    return () => clearTimeout(t)
  }, [editor, loaded, jump])

  // Modo máquina de escrever: mantém a linha atual no meio da tela
  useEffect(() => {
    if (!editor || !typewriter) return
    const h = () => {
      try {
        const { top } = editor.view.coordsAtPos(editor.state.selection.head)
        const sc = editor.view.dom.closest('.editor-scroll')
        if (!sc) return
        const r = sc.getBoundingClientRect()
        sc.scrollBy({ top: top - (r.top + r.height / 2), behavior: 'smooth' })
      } catch {}
    }
    editor.on('selectionUpdate', h)
    return () => editor.off('selectionUpdate', h)
  }, [editor, typewriter])

  return (
    <div className={'editor-wrap' + (focusMode ? ' focus-mode' : '') + (look.paged ? ' paged' : '') + (look.markdown ? ' show-md' : '') + (look.autoIndent ? ' auto-recuo' : '') + (look.gutter === false ? '' : ' gutter')}
      style={{ '--ed-font': FONTS[look.font || 'serif'], '--ed-size': (look.size || 19) + 'px', '--ed-width': (WIDTHS[look.width || 'media']) + 'px', '--ed-line': look.line || 1.75 }}>
      {editor && <Toolbar editor={editor} characters={characters} book={book} toast={toast} onOpenCharacter={onOpenCharacter} />}
      <div className="editor-scroll" onMouseDown={(e) => {
        // clicar no espaço em branco da página continua a escrita (no fim do texto), em vez de tirar o cursor
        if (!editor || e.button !== 0 || e.target.closest('.manuscript, .chapter-title, button, a')) return
        const box = e.currentTarget
        if (e.clientX > box.getBoundingClientRect().left + box.clientWidth) return // barra de rolagem
        e.preventDefault()
        const below = e.clientY > editor.view.dom.getBoundingClientRect().bottom
        editor.view.dom.focus({ preventScroll: true })
        if (below) editor.commands.setTextSelection(editor.state.doc.content.size)
      }}>
        <article className="page">
          <div className="chapter-kicker">{book.kind === 'caderno' ? 'Nota' : 'Capítulo'}</div>
          <ChapterTitle chapter={chapter} editor={editor} autoFocus={isNew} />
          {!loaded && <p className="muted">Carregando…</p>}
          {loaded && missing && <p className="notice">Este capítulo tem texto, mas ele ainda não foi baixado neste aparelho. {navigator.onLine ? 'Baixando…' : 'Ele aparece assim que a internet voltar.'} O que você escrever agora será juntado ao que já existe.</p>}
          <EditorContent editor={editor} />
        </article>
      </div>
    </div>
  )
}

// Botão da barra: não tira o foco do texto (nem no toque) e não é recriado a cada tecla
function TB({ on, active, label, children, cls = '' }) {
  return (
    <button type="button" className={'tb ' + cls + (active ? ' on' : '')} aria-label={label} title={label} aria-pressed={!!active}
      onPointerDown={(e) => e.preventDefault()} onMouseDown={(e) => e.preventDefault()} onClick={on}>{children}</button>
  )
}

function ChapterTitle({ chapter, editor, autoFocus }) {
  const [v, setV] = useState(chapter.title)
  const t = useRef(null)
  const ref = useRef(null)
  const focused = useRef(false)
  useEffect(() => { if (!focused.current) setV(chapter.title) }, [chapter.id, chapter.title])
  useEffect(() => { if (autoFocus) setTimeout(() => { ref.current?.focus(); ref.current?.select() }, 50) }, [chapter.id])
  const save = (val) => { const x = val.trim(); if (x && x !== maps.chapters.get(chapter.id)?.title) putItem(maps.chapters, chapter.id, { title: x }) }
  return (
    <input ref={ref} className="chapter-title" aria-label="Título do capítulo" value={v} enterKeyHint="next"
      onFocus={() => { focused.current = true }}
      onChange={(e) => { setV(e.target.value); clearTimeout(t.current); const val = e.target.value; t.current = setTimeout(() => save(val), 600) }}
      onBlur={() => { focused.current = false; clearTimeout(t.current); save(v) }}
      onKeyDown={(e) => { if (e.key === 'Enter' || (e.key === 'ArrowDown')) { e.preventDefault(); save(v); editor?.view.dom.focus(); editor?.commands.focus('start') } }} />
  )
}

function Toolbar({ editor, characters, book, toast, onOpenCharacter }) {
  const [, force] = useState(0)
  const [mentionOpen, setMentionOpen] = useState(false)
  useEffect(() => {
    const f = () => force((x) => x + 1)
    editor.on('transaction', f)
    return () => editor.off('transaction', f)
  }, [editor])
  const estilo = editor.getAttributes('paragraph').estilo || null
  const blockVal = editor.isActive('heading', { level: 2 }) ? 'h2' : editor.isActive('heading', { level: 3 }) ? 'h3' : (estilo && estilo !== 'normal' ? estilo : '')
  const setBlock = (v) => {
    const c = editor.chain().focus()
    if (v === 'h2' || v === 'h3') c.setNode('heading', { level: v === 'h2' ? 2 : 3 }).run()
    else { if (editor.isActive('heading')) c.setNode('paragraph'); c.setEstilo(v || null).run() }
  }
  // Abre o menu de personagem guardando o trecho selecionado (ou a palavra sob o cursor)
  const [range, setRange] = useState(null)
  const [name, setName] = useState('')
  const openMention = () => {
    if (mentionOpen) { setMentionOpen(false); return }
    if (editor.state.selection.empty) editor.commands.extendToWord()
    const { from, to } = editor.state.selection
    const text = editor.state.doc.textBetween(from, to, ' ').trim()
    setRange(from < to ? { from, to } : null)
    setName(text.length <= 40 ? text : '')
    setMentionOpen(true)
  }
  const markWith = (id) => {
    if (range) editor.chain().focus().setTextSelection(range).setMark('mention', { charId: id }).setTextSelection(range.to).run()
    setMentionOpen(false)
  }
  const createAndMark = (e) => {
    e.preventDefault()
    const n = name.trim()
    if (!n) return
    const id = createCharacter(book.id, n)
    markWith(id)
    toast(`Ficha de ${n} criada`)
    onOpenCharacter(id, { quiet: true })
  }
  const chars = Object.values(characters).filter((c) => c.bookId === book.id && !c.deleted).sort((a, b) => (a.name || '').localeCompare(b.name || ''))
  const q = name.trim().toLowerCase()
  const matches = chars.filter((c) => !q || c.name.toLowerCase().includes(q) || String(c.aliases || '').toLowerCase().includes(q))
  const exact = chars.some((c) => c.name.toLowerCase() === q)
  return (
    <div className="toolbar" role="toolbar" aria-label="Formatação">
      <div className="fmt">
        <TB label="Desfazer" on={() => editor.chain().focus().undo().run()}><Icon n="undo" s={16} /></TB>
        <TB label="Refazer" on={() => editor.chain().focus().redo().run()}><Icon n="redo" s={16} /></TB>
        <span className="sep" />
        <select className="tb-select" aria-label="Estilo do parágrafo" title={`Estilo do parágrafo onde está o cursor (${ALT}Shift+0 a 5). Enter volta para Parágrafo.`} value={blockVal} onChange={(e) => setBlock(e.target.value)}>
          {ESTILOS.map((s) => <option key={s.id || 'p'} value={s.id || ''}>{s.label}</option>)}
          <option value="h2">Título de seção</option>
          <option value="h3">Subtítulo</option>
        </select>
        <TB label="Negrito" active={editor.isActive('bold')} on={() => editor.chain().focus().toggleBold().run()}><b>B</b></TB>
        <TB label="Itálico" active={editor.isActive('italic')} on={() => editor.chain().focus().toggleItalic().run()}><i className="serif">I</i></TB>
        <TB label="Sublinhado" active={editor.isActive('underline')} on={() => editor.chain().focus().toggleUnderline().run()}><u>U</u></TB>
        <TB label="Citação" active={editor.isActive('blockquote')} on={() => editor.chain().focus().toggleBlockquote().run()}><Icon n="quote" s={16} /></TB>
        <TB label="Lista" active={editor.isActive('bulletList')} on={() => editor.chain().focus().toggleBulletList().run()}><Icon n="list" s={16} /></TB>
        <TB label="Recuo da primeira linha (Tab)" active={editor.getAttributes('paragraph').recuo === true} on={() => editor.chain().focus().updateAttributes('paragraph', { recuo: editor.getAttributes('paragraph').recuo === true ? false : true }).run()}><Icon n="indent" s={16} /></TB>
        <TB label="Quebra de cena" on={() => editor.chain().focus().setHorizontalRule().run()} cls="wide">* * *</TB>
        <span className="sep hide-narrow" />
      </div>
      <div className="tagrow">
        {TAGS.map((t) => (
          <TB key={t.kind} label={`${t.label} (${ALT}${t.key})`} cls={`chip chip-${t.kind}`} active={editor.isActive('tag', { kind: t.kind })}
            on={() => editor.chain().focus().toggleTag(t.kind).run()}>{t.label}<span className="kbd">{ALT}{t.key}</span></TB>
        ))}
        <div className="menu-wrap">
          <TB label="Marcar personagem" cls="chip chip-mention" active={editor.isActive('mention') || mentionOpen} on={openMention}>@<span className="hide-xs"> Personagem</span></TB>
          {mentionOpen && (
            <div className="menu mention-menu" role="dialog" aria-label="Marcar personagem">
              {!range && <p className="tiny muted pad">Toque numa palavra ou selecione o nome no texto.</p>}
              {range && editor.isActive('mention') && <button onClick={() => { editor.chain().focus().setTextSelection(range).extendMarkRange('mention').unsetMark('mention').run(); setMentionOpen(false) }}>Tirar a marcação deste trecho</button>}
              {range && (
                <form className="new-char" onSubmit={createAndMark}>
                  <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Nome do personagem" aria-label="Nome do personagem" autoFocus={!name} />
                  {!exact && <button type="submit" className="btn primary small" disabled={!name.trim()}>Criar ficha</button>}
                </form>
              )}
              {range && matches.length > 0 && <div className="tiny muted pad">{q ? 'Ou ligar a uma ficha que já existe' : 'Ligar a uma ficha'}</div>}
              {range && matches.map((c) => <button key={c.id} onClick={() => markWith(c.id)}><span className="avatar sm">{(c.name || '?')[0]}</span>{c.name}</button>)}
              <button className="muted" onClick={() => setMentionOpen(false)}>Fechar</button>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
