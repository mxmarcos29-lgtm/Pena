import { useMemo, useState } from 'react'
import { maps, putItem, createBook, chaptersOf, createCharacter, historyByDay, today, setSetting } from './lib/store.js'
import { fmt, plural, ago, TAGS } from './lib/text.js'
import { CharacterFields } from './Panels.jsx'
import { Icon, Menu, Ask } from './ui.jsx'

// ---------- Biblioteca ----------
export function Library({ books, chapters, history, settings, onOpenBook, toast, needLogin, onLogin }) {
  const [filter, setFilter] = useState('todos')
  const [ask, setAsk] = useState(null)
  const all = Object.values(books).filter((b) => !b.deleted)
  const shown = all.filter((b) => filter === 'arquivados' ? b.archived : !b.archived && (filter === 'todos' || (filter === 'livros' ? b.kind === 'livro' : b.kind === 'caderno')))
    .sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0))
  const trash = Object.values(books).filter((b) => b.deleted)
  const days = historyByDay(history)
  const t = days[today()] || { words: 0 }
  const streak = streakOf(days)
  const stats = (b) => {
    const list = chaptersOf(chapters, b.id)
    const words = list.reduce((s, c) => s + (c.words || 0), 0)
    const last = Math.max(b.updatedAt || 0, ...list.map((c) => c.updatedAt || 0))
    const week = weekWords(history, b.id)
    return { n: list.length, words, last, week }
  }
  return (
    <div className="view">
      <div className="view-head">
        <h1>Biblioteca</h1>
        <div className="row">
          <button className="btn" onClick={() => setAsk({ kind: 'caderno' })}><Icon n="plus" s={16} /> Caderno</button>
          <button className="btn primary" onClick={() => setAsk({ kind: 'livro' })}><Icon n="plus" s={16} /> Novo livro</button>
        </div>
      </div>
      {needLogin && (
        <div className="login-card">
          <div><b>Seus textos estão só neste aparelho.</b><div className="small muted">Entre ou crie uma conta para sincronizar entre o PC e o celular.</div></div>
          <button className="btn primary" onClick={onLogin}>Entrar</button>
        </div>
      )}
      <div className="today-card">
        <div>
          <div className="small dim">Hoje{streak > 0 ? ` · ${streak} ${streak === 1 ? 'dia seguido' : 'dias seguidos'}` : ''}</div>
          <div className="today-num">+{fmt(t.words)} <span>palavras</span></div>
        </div>
        {settings.dailyGoal > 0 && <div className="small dim">meta: {fmt(settings.dailyGoal)}{t.words >= settings.dailyGoal ? ' · batida' : ''}</div>}
      </div>
      <div className="chips filter">
        {[['todos', 'Todos'], ['livros', 'Livros'], ['cadernos', 'Cadernos'], ['arquivados', 'Arquivados']].map(([k, l]) => <button key={k} className={'pill' + (filter === k ? ' on' : '')} onClick={() => setFilter(k)}>{l}</button>)}
      </div>
      {shown.length === 0 && <p className="muted">Nada aqui ainda.</p>}
      <div className="book-grid">
        {shown.map((b) => {
          const s = stats(b)
          return (
            <div key={b.id} className="book-card">
              <button className="book-open" onClick={() => onOpenBook(b.id)}>
                <span className="cover" style={{ background: b.color }}><span>{b.title}</span></span>
                <span className="book-info">
                  <span className="tiny upper muted">{b.kind === 'caderno' ? 'Caderno' : 'Livro'} · {ago(s.last) || 'novo'}</span>
                  <span className="book-title">{b.title}</span>
                  <span className="small muted">{plural(s.words, 'palavra', 'palavras')} · {s.n} {b.kind === 'caderno' ? (s.n === 1 ? 'nota' : 'notas') : (s.n === 1 ? 'capítulo' : 'capítulos')}</span>
                  {s.week > 0 && <span className="small good">+{fmt(s.week)} nos últimos 7 dias</span>}
                </span>
              </button>
              <Menu label={'Opções de ' + b.title} items={[
                { label: 'Renomear', on: () => setAsk({ rename: b }) },
                { label: b.archived ? 'Desarquivar' : 'Arquivar', on: () => putItem(maps.books, b.id, { archived: !b.archived }) },
                { label: 'Mover para a lixeira', danger: true, on: () => { putItem(maps.books, b.id, { deleted: true }); toast('Movido para a lixeira') } },
              ]} />
            </div>
          )
        })}
      </div>
      {trash.length > 0 && (
        <details className="trash"><summary>Lixeira · {trash.length}</summary>
          {trash.map((b) => <div key={b.id} className="row between"><span>{b.title}</span><button className="btn small" onClick={() => putItem(maps.books, b.id, { deleted: false })}>Restaurar</button></div>)}
        </details>
      )}
      {ask?.kind && <Ask title={ask.kind === 'livro' ? 'Novo livro' : 'Novo caderno'} label="Título" confirm="Criar" onClose={() => setAsk(null)} onOk={(v) => onOpenBook(createBook({ title: v.trim() || (ask.kind === 'livro' ? 'Livro sem título' : 'Caderno'), kind: ask.kind }))} />}
      {ask?.rename && <Ask title="Renomear" label="Título" initial={ask.rename.title} onClose={() => setAsk(null)} onOk={(v) => v.trim() && putItem(maps.books, ask.rename.id, { title: v.trim() })} />}
    </div>
  )
}

function weekWords(history, bookId) {
  const lim = Date.now() - 7 * 86400000
  let n = 0
  for (const h of Object.values(history)) if (new Date(h.date + 'T12:00').getTime() >= lim) n += (h.books || {})[bookId] || 0
  return n
}
function dkey(d) { return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }
export function streakOf(days) {
  let n = 0
  const d = new Date()
  if (!(days[dkey(d)]?.words > 0)) d.setDate(d.getDate() - 1) // hoje ainda não escreveu: conta até ontem
  while (days[dkey(d)]?.words > 0) { n++; d.setDate(d.getDate() - 1) }
  return n
}

// ---------- Personagens ----------
export function Characters({ book, characters, chapters, onOpen }) {
  const [ask, setAsk] = useState(false)
  const list = Object.values(characters).filter((c) => c.bookId === book.id && !c.deleted)
  const chs = chaptersOf(chapters, book.id)
  const mentions = (id) => chs.reduce((s, c) => s + ((c.mentions || {})[id] || 0), 0)
  list.sort((a, b) => mentions(b.id) - mentions(a.id))
  return (
    <div className="view">
      <div className="view-head">
        <div><div className="small muted">{book.title}</div><h1>Personagens</h1></div>
        <button className="btn primary" onClick={() => setAsk(true)}><Icon n="plus" s={16} /> Nova ficha</button>
      </div>
      {list.length === 0 && <p className="muted">Nenhuma ficha ainda. Crie aqui ou selecione um nome no texto e use “@ Personagem”.</p>}
      <div className="char-grid">
        {list.map((c) => (
          <button key={c.id} className="char-card" onClick={() => onOpen(c.id)}>
            <span className="avatar lg">{(c.name || '?')[0]}</span>
            <span className="grow">
              <span className="book-title">{c.name}</span>
              <span className="small muted block">{[c.role, c.age && (/^\d+$/.test(c.age.trim()) ? `${c.age.trim()} ${c.age.trim() === '1' ? 'ano' : 'anos'}` : c.age)].filter(Boolean).join(' · ') || 'Ficha em branco'}</span>
            </span>
            <span className="small muted">{plural(mentions(c.id), 'menção', 'menções')}</span>
          </button>
        ))}
      </div>
      {ask && <Ask title="Nova ficha" label="Nome" confirm="Criar" onClose={() => setAsk(false)} onOk={(v) => onOpen(createCharacter(book.id, v.trim() || 'Novo personagem'))} />}
    </div>
  )
}

export function CharacterPage({ c, book, chapters, onBack, onOpenChapter }) {
  const [del, setDel] = useState(false)
  const chs = chaptersOf(chapters, book.id)
  const per = chs.map((ch) => ({ ch, n: (ch.mentions || {})[c.id] || 0 }))
  const max = Math.max(1, ...per.map((p) => p.n))
  const total = per.reduce((s, p) => s + p.n, 0)
  const first = per.find((p) => p.n > 0)
  const gaps = per.filter((p, i) => p.n === 0 && i > 0 && per.slice(0, i).some((x) => x.n))
  return (
    <div className="view narrow">
      <button className="link-btn" onClick={onBack}>← Personagens</button>
      <div className="char-head big"><span className="avatar xl">{(c.name || '?')[0]}</span><div><h1>{c.name}</h1><div className="muted">{book.title}</div></div></div>
      <div className="stat-row">
        <div className="stat"><b>{fmt(total)}</b><span>menções</span></div>
        <div className="stat"><b>{per.filter((p) => p.n).length}</b><span>capítulos</span></div>
        <div className="stat"><b>{first ? first.ch.title : '—'}</b><span>1ª aparição</span></div>
      </div>
      {chs.length > 0 && (
        <div className="card">
          <div className="label">Aparições por capítulo</div>
          <div className="bars" role="img" aria-label="Menções por capítulo">
            {per.map((p) => <button key={p.ch.id} className="bar-col" title={`${p.ch.title}: ${p.n}`} onClick={() => onOpenChapter(p.ch.id)}><span style={{ height: `${Math.max(4, (p.n / max) * 100)}%` }} className={p.n ? '' : 'zero'} /></button>)}
          </div>
          {gaps.length > 0 && <div className="small muted">Some em: {gaps.slice(0, 6).map((g) => g.ch.title).join(', ')}{gaps.length > 6 ? '…' : ''}</div>}
          <div className="tiny muted">Contagem das marcações manuais (@ Personagem).</div>
        </div>
      )}
      <CharacterFields c={c} />
      <button className="btn danger-outline" onClick={() => setDel(true)}>Excluir ficha</button>
      {del && <Ask title="Excluir ficha?" message={`A ficha de ${c.name} será apagada. As marcações no texto ficam, mas sem ligação.`} confirm="Excluir" danger onClose={() => setDel(false)} onOk={() => { putItem(maps.characters, c.id, { deleted: true }); onBack() }} />}
    </div>
  )
}

// ---------- Histórico ----------
export function History({ history, books, chapters, settings }) {
  const days = historyByDay(history)
  const [goal, setGoal] = useState(settings.dailyGoal || 0)
  const list = []
  const d = new Date()
  d.setDate(d.getDate() - 83)
  for (let i = 0; i < 84; i++) { list.push(days[dkey(d)] || { date: dkey(d), words: 0, seconds: 0 }); d.setDate(d.getDate() + 1) }
  const last14 = list.slice(-14)
  const max = Math.max(1, ...last14.map((x) => x.words), goal || 0)
  const week = list.slice(-7).reduce((s, x) => s + x.words, 0)
  const month = list.slice(-30).reduce((s, x) => s + x.words, 0)
  const secs = list.slice(-7).reduce((s, x) => s + x.seconds, 0)
  const hours = {}
  for (const x of Object.values(days)) for (const [h, v] of Object.entries(x.hours || {})) hours[h] = (hours[h] || 0) + v
  const best = Object.entries(hours).sort((a, b) => b[1] - a[1])[0]
  const best7 = Math.max(0, ...list.map((x) => x.words))
  const lvl = (w) => (w === 0 ? 0 : w < 250 ? 1 : w < 750 ? 2 : w < 1500 ? 3 : 4)
  const wd = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S']
  const totalBooks = Object.values(books).filter((b) => !b.deleted).map((b) => ({ b, w: chaptersOf(chapters, b.id).reduce((s, c) => s + (c.words || 0), 0) })).sort((a, b) => b.w - a.w)
  return (
    <div className="view">
      <div className="view-head"><h1>Histórico de escrita</h1></div>
      <div className="stat-row four">
        <div className="stat"><b>{streakOf(days)}</b><span>{streakOf(days) === 1 ? 'dia seguido' : 'dias seguidos'}</span></div>
        <div className="stat"><b>{fmt(week)}</b><span>palavras em 7 dias</span></div>
        <div className="stat"><b>{fmt(month)}</b><span>em 30 dias</span></div>
        <div className="stat"><b>{best ? `${best[0]}h` : '—'}</b><span>horário que mais rende</span></div>
      </div>
      <div className="card">
        <div className="row between"><div className="label">Últimos 14 dias</div><div className="small muted">{secs > 0 && secs < 60 ? 'menos de 1' : Math.round(secs / 60)} min escrevendo na semana · melhor dia: {fmt(best7)}</div></div>
        <div className="bars tall" role="img" aria-label="Palavras por dia">
          {goal > 0 && <div className="goal-line" style={{ bottom: `${(goal / max) * 100}%` }}><span>meta {fmt(goal)}</span></div>}
          {last14.map((x) => <div key={x.date} className="bar-col" title={`${x.date}: ${x.words}`}><span style={{ height: `${Math.max(2, (x.words / max) * 100)}%` }} className={x.words ? '' : 'zero'} /></div>)}
        </div>
        <div className="bar-labels">{last14.map((x) => <span key={x.date}>{x.date === today() ? 'Hoje' : wd[new Date(x.date + 'T12:00').getDay()]}</span>)}</div>
      </div>
      <div className="card">
        <div className="label">12 semanas</div>
        <div className="heat" role="img" aria-label="Dias com escrita nas últimas 12 semanas">
          {list.map((x) => <span key={x.date} className={'h' + lvl(x.words)} title={`${x.date}: ${x.words} palavras`} />)}
        </div>
        <div className="small muted">Menos <span className="heat-key"><i className="h1" /><i className="h2" /><i className="h3" /><i className="h4" /></span> mais</div>
      </div>
      <div className="card">
        <div className="label">Meta diária (opcional)</div>
        <form className="row" onSubmit={(e) => { e.preventDefault(); setSetting('dailyGoal', Math.max(0, Number(goal) || 0)) }}>
          <input type="number" min="0" step="any" value={goal} onChange={(e) => setGoal(e.target.value)} aria-label="Palavras por dia" style={{ width: 120 }} />
          <span className="muted small">palavras por dia · 0 desliga</span>
          <button className="btn" type="submit">Salvar</button>
        </form>
      </div>
      <div className="card">
        <div className="label">Tamanho dos projetos</div>
        {totalBooks.map(({ b, w }) => <div key={b.id} className="row between rep-row static"><span>{b.title}</span><span className="muted">{plural(w, 'palavra', 'palavras')}</span></div>)}
      </div>
    </div>
  )
}

export const TAG_ORDER = TAGS
