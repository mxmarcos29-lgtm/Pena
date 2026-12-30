import { useEffect, useRef, useState } from 'react'
import { lookup, matchCase } from './lib/thesaurus.js'
import { countWords, repetitions, tagLabel, TAGS, fmt, plural, readingTime } from './lib/text.js'
import { versionsOf, saveVersion, versionContent } from './lib/docs.js'
import { toPlain } from './lib/texto-puro.js'
import { maps, putItem, createCharacter, createKeyword, toggleChapterKeyword } from './lib/store.js'
import { Icon, Tabs, Back } from './ui.jsx'
import { GoalEditor } from './Goals.jsx'
import { KIND_LABEL } from './lib/revisao.js'

export function RightPanel({ tab, setTab, editor, stats, chapter, book, characters, keywords, charId, setCharId, toast, onClose, onOpenCharacterPage, revision, setRevision }) {
  const tabs = [['geral', 'Geral', 'chart'], ['sinonimos', 'Dicionário', 'book'], ['personagem', 'Fichas', 'user'], ['marcacoes', 'Marcações', 'tag'], ['revisao', 'Revisão', 'check'], ['versoes', 'Versões', 'clock']]
  return (
    <aside className="rpanel" aria-label="Ferramentas">
      <div className="tabs-bar">
        <Tabs label="Ferramentas" value={tab} options={tabs} onChange={setTab} />
        {onClose && <button className="icon-btn" aria-label="Fechar painel" onClick={onClose}><Icon n="x" /></button>}
      </div>
      <div className="rpanel-body" role="tabpanel" aria-label={tabs.find(([k]) => k === tab)?.[1]}>
        {tab === 'geral' && chapter && <Overview editor={editor} stats={stats} chapter={chapter} keywords={keywords} />}
        {tab === 'sinonimos' && <Synonyms editor={editor} stats={stats} />}
        {tab === 'personagem' && <CharacterPanel editor={editor} book={book} characters={characters} charId={charId} setCharId={setCharId} toast={toast} onOpenPage={onOpenCharacterPage} />}
        {tab === 'marcacoes' && <TagsPanel editor={editor} stats={stats} />}
        {tab === 'revisao' && chapter && <RevisionPanel editor={editor} chapter={chapter} on={revision} setOn={setRevision} />}
        {tab === 'versoes' && chapter && <Versions editor={editor} chapter={chapter} toast={toast} />}
      </div>
    </aside>
  )
}

// ---------- Visão geral (inspirada no painel do Ulysses) ----------
function Overview({ editor, stats, chapter, keywords }) {
  const w = stats?.words ?? chapter.words ?? 0
  const rows = [
    ['Palavras', fmt(w)],
    ['Caracteres', fmt(stats?.chars ?? chapter.chars)],
    ['Páginas de livro', `~${Math.max(1, Math.round(w / 280))}`],
    ['Tempo de leitura', readingTime(w)],
  ]
  const more = [
    ['Caracteres sem espaços', fmt(stats?.charsNoSpace)],
    ['Frases', fmt(stats?.sentences)],
    ['Parágrafos', fmt(stats?.paragraphs)],
    ['Palavras por frase', stats?.sentences ? (w / stats.sentences).toFixed(1).replace('.', ',') : '—'],
  ]
  const heads = stats?.headings || []
  return (
    <div className="stack wide-gap">
      <section>
        <dl className="stat-grid">{rows.map(([l, v]) => <div key={l}><dt>{l}</dt><dd>{v}</dd></div>)}</dl>
        <details className="more"><summary>Mais números</summary><dl className="more-grid">{more.map(([l, v]) => <div key={l}><dt>{l}</dt><dd>{v}</dd></div>)}</dl></details>
      </section>
      <section><h3 className="label">Meta do capítulo</h3><GoalEditor key={chapter.id} goal={chapter.goal} words={w} onSave={(goal) => putItem(maps.chapters, chapter.id, { goal })} /></section>
      <section><h3 className="label">Palavras-chave</h3><KeywordPicker chapter={chapter} keywords={keywords} /></section>
      <section><h3 className="label">Notas do capítulo</h3><ChapterNotes key={chapter.id} chapter={chapter} /></section>
      <section>
        <h3 className="label">Seções</h3>
        {heads.length === 0 && <p className="muted small">Digite <code>## </code> no começo de uma linha para criar um título de seção.</p>}
        {heads.map((h, i) => <button key={i} className={'outline-item l' + h.level} onClick={() => editor?.chain().focus().setTextSelection(h.pos).scrollIntoView().run()}>{h.text || '(sem texto)'}</button>)}
      </section>
    </div>
  )
}

export function KeywordPicker({ chapter, keywords }) {
  const [q, setQ] = useState('')
  const mine = (chapter.keywords || []).map((id) => keywords[id]).filter(Boolean)
  const others = Object.values(keywords).filter((k) => !(chapter.keywords || []).includes(k.id) && (!q || k.name.toLowerCase().includes(q.toLowerCase())))
  const add = (e) => { e.preventDefault(); const n = q.trim(); if (!n) return; toggleChapterKeyword(chapter.id, createKeyword(n)); setQ('') }
  return (
    <div className="stack tight">
      {mine.length > 0 && <div className="chips">{mine.map((k) => <button key={k.id} className="kw on" style={{ '--kw': k.color }} onClick={() => toggleChapterKeyword(chapter.id, k.id)} aria-label={`Tirar ${k.name}`}>{k.name}<Icon n="x" s={14} /></button>)}</div>}
      <form className="row" onSubmit={add}>
        <input className="grow" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Nova palavra-chave" aria-label="Nova palavra-chave" />
        <button className="btn" type="submit" disabled={!q.trim()}>Adicionar</button>
      </form>
      {others.length > 0 && <div className="chips">{others.slice(0, 14).map((k) => <button key={k.id} className="kw" style={{ '--kw': k.color }} onClick={() => toggleChapterKeyword(chapter.id, k.id)} aria-label={`Usar ${k.name}`}><Icon n="plus" s={14} />{k.name}</button>)}</div>}
    </div>
  )
}

function ChapterNotes({ chapter }) {
  const [v, setV] = useState(chapter.notes || '')
  const t = useRef(null)
  const focused = useRef(false)
  // notas vindas de outro aparelho aparecem, menos enquanto você digita aqui
  useEffect(() => { if (!focused.current) setV(chapter.notes || '') }, [chapter.notes])
  const save = (val) => { if ((maps.chapters.get(chapter.id)?.notes || '') !== val) putItem(maps.chapters, chapter.id, { notes: val }) }
  return <textarea className="notes" rows={5} value={v} placeholder="Dúvidas, pesquisa, o que a cena precisa mostrar" aria-label="Notas do capítulo"
    onFocus={() => { focused.current = true }} onBlur={() => { focused.current = false; clearTimeout(t.current); save(v) }}
    onChange={(e) => { const val = e.target.value; setV(val); clearTimeout(t.current); t.current = setTimeout(() => save(val), 600) }} />
}

// ---------- Dicionário e sinônimos ----------
function selectedWord(editor) {
  if (!editor) return ''
  const { from, to, empty } = editor.state.selection
  if (empty) {
    const $p = editor.state.selection.$from
    const t = $p.parent.textContent, o = $p.parentOffset
    const isW = (c) => /[\p{L}\p{N}'’-]/u.test(c || '')
    let a = o, b = o
    while (a > 0 && isW(t[a - 1])) a--
    while (b < t.length && isW(t[b])) b++
    return t.slice(a, b)
  }
  return editor.state.doc.textBetween(from, to, ' ').trim().split(/\s+/).length <= 3 ? editor.state.doc.textBetween(from, to, ' ').trim() : ''
}

function Synonyms({ editor, stats }) {
  const [q, setQ] = useState('')
  const [res, setRes] = useState(null)
  const [err, setErr] = useState(null)
  const [busy, setBusy] = useState(false)
  // acompanha a palavra sob o cursor
  useEffect(() => {
    if (!editor) return
    const h = () => { const w = selectedWord(editor); if (w && w.length > 1) setQ(w) }
    h()
    editor.on('selectionUpdate', h)
    return () => editor.off('selectionUpdate', h)
  }, [editor])
  useEffect(() => {
    if (!q) { setRes(null); return }
    let on = true
    setBusy(true); setErr(null)
    const t = setTimeout(() => lookup(q).then((r) => on && setRes(r)).catch(() => on && setErr('Não consegui carregar a base de sinônimos. Ela é baixada uma vez e depois funciona sem internet.')).finally(() => on && setBusy(false)), 200)
    return () => { on = false; clearTimeout(t) }
  }, [q])
  const replace = (w) => {
    if (!editor) return
    const chain = editor.chain().focus()
    if (editor.state.selection.empty) chain.extendToWord()
    chain.run()
    const { from, to } = editor.state.selection
    const orig = editor.state.doc.textBetween(from, to)
    editor.chain().focus().insertContentAt({ from, to }, matchCase(orig, w)).run()
  }
  const reps = stats ? repetitions(stats.text) : []
  const count = q && stats ? (stats.text.toLowerCase().match(new RegExp(`(?<![\\p{L}\\p{N}])${q.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\p{L}\\p{N}])`, 'gu')) || []).length : 0
  const slug = encodeURIComponent((res?.base || q).toLowerCase())
  return (
    <div className="stack">
      <label className="search"><Icon n="search" s={16} /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar palavra…" aria-label="Buscar palavra" /></label>
      {!q && <p className="muted small">Toque numa palavra do texto ou digite acima. Tocar num sinônimo troca a palavra.</p>}
      {q && (
        <div>
          <div className="word-head">{q}</div>
          <div className="muted small">
            {res?.base && res.base !== q.toLowerCase() ? <>forma básica: <b>{res.base}</b> · </> : null}
            {count ? `${count}× neste capítulo · ` : ''}
            definição em <a href={`https://www.dicio.com.br/${slug.normalize('NFD').replace(/[̀-ͯ]/g, '')}/`} target="_blank" rel="noreferrer">Dicio</a> ou <a href={`https://michaelis.uol.com.br/moderno-portugues/busca/portugues-brasileiro/${slug}/`} target="_blank" rel="noreferrer">Michaelis</a>
          </div>
        </div>
      )}
      {busy && !res && <div className="skeleton chips" role="status" aria-label="Procurando sinônimos">{[72, 96, 64, 88, 80, 104].map((w, i) => <i key={i} className="sk-chip" style={{ width: w }} />)}</div>}
      {err && <p className="warn small" role="alert">{err}</p>}
      {res && !busy && res.senses.length === 0 && <p className="muted small">Nenhum sinônimo para esta palavra.</p>}
      {res && res.senses.slice(0, 8).map((s, i) => (
        <div key={i} className={'sense' + (busy ? ' stale' : '')}>
          <h3 className="label">{s.head}</h3>
          <div className="chips">{s.syns.slice(0, 16).map((w) => <button key={w} className="syn" onClick={() => replace(w)}>{w}</button>)}</div>
        </div>
      ))}
      {reps.length > 0 && (
        <div className="sense">
          <h3 className="label">Palavras repetidas no capítulo</h3>
          <div className="rows">{reps.map(([w, n]) => <button key={w} className="line" onClick={() => setQ(w)}><span className="grow">{w}</span><span className={n >= 8 ? 'warn small' : 'muted small'}>{n}×</span><Icon n="next" s={16} className="go" /></button>)}</div>
        </div>
      )}
    </div>
  )
}

// ---------- Personagem ----------
function CharacterPanel({ editor, book, characters, charId, setCharId, toast, onOpenPage }) {
  const list = Object.values(characters).filter((c) => book && c.bookId === book.id && !c.deleted).sort((a, b) => (a.name || '').localeCompare(b.name || ''))
  const c = charId && characters[charId] && !characters[charId].deleted ? characters[charId] : null
  if (!c) {
    return (
      <div className="stack">
        <NewCharacter book={book} onCreated={setCharId} toast={toast} />
        {list.length === 0 && <p className="muted small">Ou selecione um nome no texto e toque em <b>@</b> na barra.</p>}
        {list.length > 0 && <div className="rows">{list.map((x) => <button key={x.id} className="line" onClick={() => setCharId(x.id)}><span className="avatar" aria-hidden="true">{(x.name || '?')[0]}</span><span className="grow clip">{x.name}</span><Icon n="next" s={16} className="go" /></button>)}</div>}
      </div>
    )
  }
  const markAll = () => {
    if (!editor) return
    const names = [c.name, ...String(c.aliases || '').split(',')].map((s) => s.trim()).filter((s) => s.length > 1)
    if (!names.length) return
    const re = new RegExp(`(?<![\\p{L}\\p{N}])(${names.map((n) => n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).sort((a, b) => b.length - a.length).join('|')})(?![\\p{L}\\p{N}])`, 'gu')
    const type = editor.schema.marks.mention
    const tr = editor.state.tr
    let n = 0
    editor.state.doc.descendants((node, pos) => {
      if (!node.isText) return
      if (node.marks.some((m) => m.type === type)) return
      for (const m of node.text.matchAll(re)) { tr.addMark(pos + m.index, pos + m.index + m[0].length, type.create({ charId: c.id })); n++ }
    })
    if (n) editor.view.dispatch(tr)
    toast(n ? `${n} ${n === 1 ? 'ocorrência marcada' : 'ocorrências marcadas'}` : 'Nenhuma ocorrência nova neste capítulo')
  }
  return (
    <div className="stack">
      <Back to="Todas as fichas" on={() => setCharId(null)} />
      <div className="char-head"><span className="avatar lg" aria-hidden="true">{(c.name || '?')[0]}</span><div className="word-head">{c.name}</div></div>
      <CharacterFields c={c} compact />
      <button className="btn" onClick={markAll}>Marcar nome no capítulo</button>
      <div className="rows"><button className="line" onClick={() => onOpenPage(c.id)}><span className="grow">Abrir ficha completa</span><Icon n="next" s={16} className="go" /></button></div>
    </div>
  )
}

function NewCharacter({ book, onCreated, toast }) {
  const [n, setN] = useState('')
  return (
    <form className="row" onSubmit={(e) => { e.preventDefault(); if (!n.trim() || !book) return; const id = createCharacter(book.id, n.trim()); toast(`Ficha de ${n.trim()} criada`); setN(''); onCreated(id) }}>
      <input className="grow" value={n} onChange={(e) => setN(e.target.value)} placeholder="Nome do novo personagem" aria-label="Nome do novo personagem" />
      <button className="btn primary" type="submit" disabled={!n.trim()}>Criar</button>
    </form>
  )
}

export const FIELDS = [
  ['name', 'Nome'], ['aliases', 'Apelidos (separados por vírgula)'], ['role', 'Papel na história'], ['age', 'Idade'], ['occupation', 'Ocupação'],
  ['appearance', 'Aparência', true], ['personality', 'Personalidade', true], ['relations', 'Relações', true], ['goal', 'Objetivo e conflito', true], ['notes', 'Notas', true],
]
export function CharacterFields({ c, compact }) {
  const f = compact ? FIELDS.filter(([k]) => ['aliases', 'role', 'age', 'goal'].includes(k)) : FIELDS
  return (
    <div className={compact ? 'fields compact' : 'fields'}>
      {f.map(([k, label, long]) => <Field key={c.id + k} c={c} k={k} label={label} long={long} />)}
    </div>
  )
}
function Field({ c, k, label, long }) {
  const [v, setV] = useState(c[k] || '')
  const t = useRef(null)
  const focused = useRef(false)
  useEffect(() => { if (!focused.current) setV(c[k] || '') }, [c.id, c[k]])
  // salva enquanto digita (não depende de sair do campo)
  const save = (val) => { const cur = maps.characters.get(c.id) || {}; const nv = k === 'name' ? (val.trim() || cur.name) : val; if ((cur[k] || '') !== nv) putItem(maps.characters, c.id, { [k]: nv }) }
  const change = (e) => { const val = e.target.value; setV(val); clearTimeout(t.current); t.current = setTimeout(() => save(val), 600) }
  const blur = () => { focused.current = false; clearTimeout(t.current); save(v) }
  return (
    <label className={'field' + (long ? ' long' : '')}>
      <span>{label}</span>
      {long ? <textarea rows={3} value={v} onFocus={() => { focused.current = true }} onChange={change} onBlur={blur} /> : <input value={v} onFocus={() => { focused.current = true }} onChange={change} onBlur={blur} onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()} />}
    </label>
  )
}

// ---------- Marcações ----------
function TagsPanel({ editor, stats }) {
  const [filter, setFilter] = useState(null)
  const list = (stats?.tagList || []).filter((t) => !filter || t.kind === filter)
  const go = (t) => editor?.chain().focus().setTextSelection(t.pos).scrollIntoView().run()
  const remove = (t) => editor?.chain().setTextSelection({ from: t.pos, to: t.end }).unsetMark('tag').run()
  const kinds = TAGS.filter((t) => stats?.tags?.[t.kind])
  if (!stats?.tagList?.length) return <p className="muted small">Nenhuma marcação neste capítulo. Selecione um trecho e toque em Ideia, Provisório, Revisar ou Pesquisar.</p>
  return (
    <div className="stack">
      {kinds.length > 1 && (
        <div className="chips">
          <button className={'pill' + (!filter ? ' on' : '')} aria-pressed={!filter} onClick={() => setFilter(null)}>Todas {stats.tagList.length}</button>
          {kinds.map((t) => <button key={t.kind} className={`pill chip-${t.kind}` + (filter === t.kind ? ' on' : '')} aria-pressed={filter === t.kind} onClick={() => setFilter(t.kind)}>{t.label} {stats.tags[t.kind]}</button>)}
        </div>
      )}
      {list.map((t, i) => (
        <div key={i} className={`tag-item tag-${t.kind}-b`}>
          <button className="tag-go" onClick={() => go(t)}><span className="label">{tagLabel(t.kind)}</span><span>{t.text}</span></button>
          <button className="icon-btn" aria-label={`Tirar marcação de “${t.text.slice(0, 40)}”`} data-tip="Tirar marcação" onClick={() => remove(t)}><Icon n="x" s={16} /></button>
        </div>
      ))}
    </div>
  )
}

// ---------- Revisão ----------
function RevisionPanel({ editor, chapter, on, setOn }) {
  const [, force] = useState(0)
  const [kind, setKind] = useState(null)
  useEffect(() => {
    if (!editor) return
    const f = () => force((x) => x + 1)
    editor.on('transaction', f)
    return () => editor.off('transaction', f)
  }, [editor])
  const issues = (editor?.storage.revision?.issues || [])
  const counts = {}
  for (const i of issues) counts[i.kind] = (counts[i.kind] || 0) + 1
  const shown = issues.filter((i) => !kind || i.kind === kind)
  const go = (i) => editor.chain().focus().setTextSelection({ from: i.from, to: i.to }).scrollIntoView().run()
  const apply = (i, s) => editor.chain().focus().insertContentAt({ from: i.from, to: i.to }, s).run()
  const ignore = (i) => {
    editor.commands.ignoreIssue(i.key)
    const cur = maps.chapters.get(chapter.id)?.revIgnore || []
    putItem(maps.chapters, chapter.id, { revIgnore: [...cur, i.key].slice(-300) })
  }
  if (!on) {
    return (
      <div className="stack">
        <p className="small">Destaca no texto grafias erradas, redundâncias, espaços, travessões, frases longas e repetições. É um apoio: não substitui um revisor.</p>
        <button className="btn primary" onClick={() => setOn(true)}>Ligar modo revisão</button>
      </div>
    )
  }
  return (
    <div className="stack">
      <div className="row between"><b>{issues.length ? `${issues.length} ${issues.length === 1 ? 'ponto' : 'pontos'} para olhar` : 'Nada encontrado'}</b><button className="btn small" onClick={() => setOn(false)}>Desligar</button></div>
      {issues.length > 0 && (
        <div className="chips">
          <button className={'pill' + (!kind ? ' on' : '')} aria-pressed={!kind} onClick={() => setKind(null)}>Todos</button>
          {Object.entries(counts).map(([k, n]) => <button key={k} className={`pill dot-${k}` + (kind === k ? ' on' : '')} aria-pressed={kind === k} onClick={() => setKind(k)}>{KIND_LABEL[k]} {n}</button>)}
        </div>
      )}
      {shown.slice(0, 120).map((i) => (
        <div key={i.key + i.from} className="rev-item">
          <button className="rev-go" onClick={() => go(i)}>
            <span className={`label dot-${i.kind}`}>{KIND_LABEL[i.kind]}</span>
            <span className="serif">“{i.text.length > 70 ? i.text.slice(0, 70) + '…' : i.text}”</span>
            <span className="small muted">{i.msg}</span>
          </button>
          <div className="row wrap">
            {(i.sug || []).map((s) => <button key={s} className="btn small primary" onClick={() => apply(i, s)}>Trocar por “{s === ' ' ? 'espaço' : s.trim() || s}”</button>)}
            <button className="btn small" onClick={() => ignore(i)}>Ignorar</button>
          </div>
        </div>
      ))}
    </div>
  )
}

// ---------- Versões ----------
function Versions({ editor, chapter, toast }) {
  const [list, setList] = useState([])
  const [label, setLabel] = useState('')
  const [preview, setPreview] = useState(null)
  const [confirm, setConfirm] = useState(null)
  useEffect(() => {
    const { arr, ready } = versionsOf(chapter.id)
    const f = () => setList(arr.toArray().slice().reverse())
    ready.then(f)
    arr.observe(f)
    return () => arr.unobserve(f)
  }, [chapter.id])
  const words = () => (editor ? countWords(editor.state.doc.textBetween(0, editor.state.doc.content.size, ' ', ' ')) : 0)
  const save = async () => {
    if (!editor) return
    await saveVersion(chapter.id, editor.getJSON(), { label: label.trim(), words: words() })
    setLabel(''); toast('Versão salva')
  }
  const show = async (v) => {
    if (preview?.id === v.id) { setPreview(null); return }
    const json = await versionContent(v)
    const text = toPlain(json)
    setPreview({ id: v.id, text, json })
  }
  const restore = async (v) => {
    const json = await versionContent(v)
    await saveVersion(chapter.id, editor.getJSON(), { label: 'Antes de restaurar', words: words() })
    // o "true" avisa o editor da troca: sem ele, o total não mudava e o texto restaurado entrava como escrito hoje
    editor.chain().setMeta('naoContar', true).setContent(json, true).run()
    setConfirm(null); toast('Versão restaurada. A anterior ficou salva.')
  }
  return (
    <div className="stack">
      <form className="row" onSubmit={(e) => { e.preventDefault(); save() }}>
        <input className="grow" value={label} onChange={(e) => setLabel(e.target.value)} placeholder="Nome da versão (opcional)" aria-label="Nome da versão" />
        <button className="btn primary" type="submit">Salvar</button>
      </form>
      <p className="muted small">O Pena também guarda versões sozinho, a cada 10 min de escrita e ao sair do capítulo.</p>
      {list.map((v, i) => (
        <div key={v.id} className="version">
          <div className="row">
            <button className="version-main" aria-expanded={preview?.id === v.id} onClick={() => show(v)}>
              <b>{v.label || (v.auto ? 'Automática' : 'Versão')}</b>
              <span className="muted small">{new Date(v.ts).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })} · {plural(v.words, 'palavra', 'palavras')}{list[i + 1] && v.words !== list[i + 1].words ? ` (${v.words > list[i + 1].words ? '+' : '−'}${fmt(Math.abs(v.words - list[i + 1].words))})` : ''}</span>
              <Icon n="down" s={16} className="go" />
            </button>
            {confirm === v.id
              ? <span className="row"><button className="btn small" onClick={() => setConfirm(null)}>Cancelar</button><button className="btn small primary" onClick={() => restore(v)}>Confirmar</button></span>
              : <button className="btn small" onClick={() => setConfirm(v.id)}>Restaurar</button>}
          </div>
          {preview?.id === v.id && <div className="version-preview">{preview.text.slice(0, 1500) || '(vazio)'}{preview.text.length > 1500 ? '…' : ''}</div>}
        </div>
      ))}
    </div>
  )
}
