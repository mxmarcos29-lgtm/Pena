import { useState } from 'react'
import { createBook, chaptersOf } from './lib/store.js'
import { fmt, ago } from './lib/text.js'
import { Icon, Menu, Ask, Back } from './ui.jsx'
import { GoalRing } from './Goals.jsx'

// Primeira coluna (como a biblioteca do Ulysses): filtros, livros e cadernos
export function LibraryColumn({ books, chapters, keywords, bookId, filter, setFilter, onBook, onLibraryView }) {
  const [ask, setAsk] = useState(null)
  const live = Object.values(books).filter((b) => !b.deleted && !b.archived)
  const words = (b) => chaptersOf(chapters, b.id).reduce((s, c) => s + (c.words || 0), 0)
  const kws = Object.values(keywords).filter((k) => Object.values(chapters).some((c) => !c.deleted && (c.keywords || []).includes(k.id)))
  const F = ({ f, icon, label, n }, key) => {
    const on = filter && filter.type === f.type && filter.id === f.id
    return <button key={key} aria-pressed={!!on} className={'lib-item' + (on ? ' on' : '')} onClick={() => setFilter(on ? null : f)}><Icon n={icon} s={16} /><span className="grow">{label}</span>{n != null && <span className="ch-num">{n}</span>}</button>
  }
  const recent = Object.values(chapters).filter((c) => !c.deleted && books[c.bookId] && !books[c.bookId].deleted && Date.now() - (c.updatedAt || 0) < 7 * 86400000).length
  const tagged = Object.values(chapters).filter((c) => !c.deleted && books[c.bookId] && Object.values(c.tags || {}).some((n) => n > 0)).length
  const Group = ({ kind, title }) => live.some((b) => b.kind === kind) && (
    <div className="side-sec">
      <div className="side-label">{title}</div>
      {live.filter((b) => b.kind === kind).map((b) => (
        <button key={b.id} className={'lib-item' + (!filter && b.id === bookId ? ' on' : '')} onClick={() => { setFilter(null); onBook(b.id) }}>
          <span className="lib-cover" style={{ background: b.color }} />
          <span className="grow">{b.title}</span>
          <span className="ch-num">{b.goal && <GoalRing goal={b.goal} words={words(b)} size={16} />}{fmt(words(b))}</span>
        </button>
      ))}
    </div>
  )
  return (
    <nav className="libcol" aria-label="Biblioteca">
      <div className="side-inner">
        <div className="row between libcol-head">
          <button className="libcol-title" onClick={onLibraryView}>Biblioteca<Icon n="next" s={16} className="go" /></button>
          <Menu label="Novo livro ou caderno" icon="plus" items={[{ label: 'Novo livro', on: () => setAsk('livro') }, { label: 'Novo caderno', on: () => setAsk('caderno') }]} />
        </div>
        <div className="side-sec">
          <div className="side-label">Filtros</div>
          {F({ f: { type: 'recent' }, icon: 'clock', label: 'Últimos 7 dias', n: recent }, 'r')}
          {F({ f: { type: 'tags' }, icon: 'tag', label: 'Com marcações', n: tagged }, 't')}
          {kws.map((k) => F({ f: { type: 'kw', id: k.id }, icon: 'tag', label: <span className="kw-dot" style={{ '--kw': k.color }}>{k.name}</span> }, k.id))}
        </div>
        {Group({ kind: 'livro', title: 'Livros' })}
        {Group({ kind: 'caderno', title: 'Cadernos' })}
      </div>
      {ask && <Ask title={ask === 'livro' ? 'Novo livro' : 'Novo caderno'} label="Título" confirm="Criar" onClose={() => setAsk(null)} onOk={(v) => { setFilter(null); onBook(createBook({ title: v.trim() || 'Sem título', kind: ask })) }} />}
    </nav>
  )
}

// Segunda coluna quando há um filtro: capítulos de todos os livros
export function FilteredList({ filter, books, chapters, keywords, current, preview, onOpen, onClear }) {
  let list = Object.values(chapters).filter((c) => !c.deleted && books[c.bookId] && !books[c.bookId].deleted)
  let title = ''
  if (filter.type === 'recent') { list = list.filter((c) => Date.now() - (c.updatedAt || 0) < 7 * 86400000); title = 'Últimos 7 dias' }
  if (filter.type === 'tags') { list = list.filter((c) => Object.values(c.tags || {}).some((n) => n > 0)); title = 'Com marcações' }
  if (filter.type === 'kw') { list = list.filter((c) => (c.keywords || []).includes(filter.id)); title = keywords[filter.id]?.name || 'Palavra-chave' }
  list.sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0))
  return (
    <div className="side-inner">
      <div className="side-book">
        <Back to="Voltar ao livro" on={onClear} />
        <div className="side-title">{title}</div>
        <div className="tiny muted">{list.length === 1 ? '1 texto' : `${list.length} textos`}, de todos os livros</div>
      </div>
      <div className="side-sec">
        {list.length === 0 && <p className="muted small pad">Nenhum texto com este filtro.</p>}
        {list.map((c) => (
          <div key={c.id} className={'ch-row' + (current === c.id ? ' on' : '') + (preview ? ' with-preview' : '')}>
            <button className="ch-open" onClick={() => onOpen(c)}>
              <span className="ch-top"><span className="ch-name">{c.title}</span><span className="ch-num">{fmt(c.words)}</span></span>
              <span className="tiny muted">{books[c.bookId].title} · {ago(c.updatedAt)}</span>
              {preview && c.preview && <span className="ch-prev">{c.preview}</span>}
              {filter.type === 'tags' && <span className="ch-kws">{Object.entries(c.tags || {}).filter(([, n]) => n).map(([k, n]) => <span key={k} className={'mini-tag chip-' + k}>{k === 'provisorio' ? 'provisório' : k} {n}</span>)}</span>}
            </button>
          </div>
        ))}
      </div>
    </div>
  )
}
