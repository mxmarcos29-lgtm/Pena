import { useState } from 'react'
import { maps, putItem, createBook, chaptersOf, createCharacter, historyByDay, today, setSetting } from './lib/store.js'
import { fmt, plural, ago } from './lib/text.js'
import { CharacterFields } from './Panels.jsx'
import { Icon, Menu, Ask, Segment, Back, HoldButton } from './ui.jsx'

const NEW = { livro: ['Novo livro', 'Livro sem título'], caderno: ['Novo caderno', 'Caderno'] }
const EMPTY = { todos: 'Nenhum livro ou caderno ainda.', livros: 'Nenhum livro ainda.', cadernos: 'Nenhum caderno ainda.', arquivados: 'Nada arquivado.' }

// ---------- Biblioteca ----------
export function Library({ books, chapters, history, settings, onOpenBook, toast, needLogin, onLogin, onHistory, wide }) {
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
    return { n: list.length, words: list.reduce((s, c) => s + (c.words || 0), 0), last: Math.max(b.updatedAt || 0, ...list.map((c) => c.updatedAt || 0)) }
  }
  return (
    <div className="view">
      <div className="view-head">
        <h1>Biblioteca</h1>
        {wide
          ? <div className="row">
              <button className="btn" onClick={() => setAsk({ kind: 'caderno' })}>Novo caderno</button>
              <button className="btn primary" onClick={() => setAsk({ kind: 'livro' })}><Icon n="plus" s={16} />Novo livro</button>
            </div>
          : <Menu label="Novo livro ou caderno" className="btn primary" items={[{ label: 'Novo livro', on: () => setAsk({ kind: 'livro' }) }, { label: 'Novo caderno', on: () => setAsk({ kind: 'caderno' }) }]}><Icon n="plus" s={16} />Novo</Menu>}
      </div>
      {needLogin && (
        <div className="login-card">
          <div><b>Seus textos estão só neste aparelho</b><div className="small">Com uma conta, o PC e o celular ficam iguais.</div></div>
          <button className="btn" onClick={onLogin}>Entrar na conta</button>
        </div>
      )}
      <button className="today" onClick={onHistory}>
        <span className="grow">
          <span className="small muted block">Hoje</span>
          <span className="today-num">{fmt(t.words)}<span> {settings.dailyGoal > 0 ? `de ${plural(settings.dailyGoal, 'palavra', 'palavras')}` : t.words === 1 ? 'palavra' : 'palavras'}</span></span>
        </span>
        {streak > 1 && <span className="small muted">{streak} dias seguidos</span>}
        <Icon n="next" s={16} className="go" />
      </button>
      <Segment label="Mostrar" value={filter} onChange={setFilter} options={[['todos', 'Todos'], ['livros', 'Livros'], ['cadernos', 'Cadernos'], ['arquivados', 'Arquivados']]} />
      {shown.length === 0 && <p className="muted">{EMPTY[filter]}</p>}
      <div className="book-grid">
        {shown.map((b) => {
          const s = stats(b)
          return (
            <div key={b.id} className="book-card">
              <button className="book-open" onClick={() => onOpenBook(b.id)}>
                <span className={'cover ' + b.kind} style={{ background: b.color }} aria-hidden="true">{(b.title || '?')[0]}</span>
                <span className="book-info">
                  <span className="book-title">{b.title}</span>
                  <span className="small">{plural(s.words, 'palavra', 'palavras')}</span>
                  <span className="small muted">{b.kind === 'caderno' ? plural(s.n, 'nota', 'notas') : plural(s.n, 'capítulo', 'capítulos')}{ago(s.last) ? ` · ${ago(s.last)}` : ''}</span>
                </span>
              </button>
              <Menu label={'Opções de ' + b.title} items={[
                { label: 'Renomear', on: () => setAsk({ rename: b }) },
                { label: b.archived ? 'Desarquivar' : 'Arquivar', on: () => putItem(maps.books, b.id, { archived: !b.archived }) },
                { label: 'Mover para a lixeira', danger: true, on: () => { putItem(maps.books, b.id, { deleted: true }); toast(`“${b.title}” foi para a lixeira`, { label: 'Desfazer', on: () => putItem(maps.books, b.id, { deleted: false }) }) } },
              ]} />
            </div>
          )
        })}
      </div>
      {trash.length > 0 && (
        <details className="trash"><summary>Lixeira ({trash.length})</summary>
          {trash.map((b) => <div key={b.id} className="row between"><span className="clip">{b.title}</span><button className="btn small" onClick={() => putItem(maps.books, b.id, { deleted: false })}>Restaurar</button></div>)}
        </details>
      )}
      {ask?.kind && <Ask title={NEW[ask.kind][0]} label="Título" confirm="Criar" onClose={() => setAsk(null)} onOk={(v) => onOpenBook(createBook({ title: v.trim() || NEW[ask.kind][1], kind: ask.kind }))} />}
      {ask?.rename && <Ask title="Renomear" label="Título" required="Escreva um título" initial={ask.rename.title} onClose={() => setAsk(null)} onOk={(v) => putItem(maps.books, ask.rename.id, { title: v.trim() })} />}
    </div>
  )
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
  const about = (c) => [c.role, c.age && (/^\d+$/.test(c.age.trim()) ? `${c.age.trim()} ${c.age.trim() === '1' ? 'ano' : 'anos'}` : c.age)].filter(Boolean).join(' · ')
  return (
    <div className="view">
      <div className="view-head">
        <h1>Personagens</h1>
        <button className="btn primary" onClick={() => setAsk(true)}><Icon n="plus" s={16} />Nova ficha</button>
      </div>
      {list.length === 0 && <p className="muted">Nenhuma ficha ainda. No texto, selecione um nome e toque em @ para criar uma.</p>}
      <div className="char-grid">
        {list.map((c) => (
          <button key={c.id} className="char-card" onClick={() => onOpen(c.id)}>
            <span className="avatar lg" aria-hidden="true">{(c.name || '?')[0]}</span>
            <span className="grow">
              <span className="book-title">{c.name}</span>
              {about(c) && <span className="small muted block">{about(c)}</span>}
            </span>
            {mentions(c.id) > 0 && <span className="small muted">{plural(mentions(c.id), 'menção', 'menções')}</span>}
            <Icon n="next" s={16} className="go" />
          </button>
        ))}
      </div>
      {ask && <Ask title="Nova ficha" label="Nome" required="Escreva o nome do personagem" confirm="Criar" onClose={() => setAsk(false)} onOk={(v) => onOpen(createCharacter(book.id, v.trim()))} />}
    </div>
  )
}

export function CharacterPage({ c, book, chapters, onBack, onOpenChapter, toast }) {
  const [del, setDel] = useState(false)
  const chs = chaptersOf(chapters, book.id)
  const per = chs.map((ch) => ({ ch, n: (ch.mentions || {})[c.id] || 0 }))
  const max = Math.max(1, ...per.map((p) => p.n))
  const total = per.reduce((s, p) => s + p.n, 0)
  const first = per.find((p) => p.n > 0)
  const gaps = per.filter((p, i) => p.n === 0 && i > 0 && per.slice(0, i).some((x) => x.n))
  const remove = () => {
    putItem(maps.characters, c.id, { deleted: true }); onBack()
    toast(`Ficha de ${c.name} excluída`, { label: 'Desfazer', on: () => putItem(maps.characters, c.id, { deleted: false }) })
  }
  return (
    <div className="view narrow">
      <Back to="Personagens" on={onBack} />
      <div className="char-head"><span className="avatar xl" aria-hidden="true">{(c.name || '?')[0]}</span>
        <div><h1>{c.name}</h1>
          <div className="muted">{total ? `${plural(total, 'menção', 'menções')} em ${plural(per.filter((p) => p.n).length, 'capítulo', 'capítulos')}` : 'Nenhuma menção marcada no texto'}</div></div></div>
      {total > 0 && (
        <div className="card">
          <h2 className="label">Menções por capítulo</h2>
          <div className="bars">
            {per.map((p) => <button key={p.ch.id} className="bar-col" data-tip={p.ch.title} aria-label={`${p.ch.title}: ${plural(p.n, 'menção', 'menções')}`} onClick={() => onOpenChapter(p.ch.id)}>{per.length <= 16 && p.n > 0 && <em>{p.n}</em>}<span style={{ height: `${Math.max(4, (p.n / max) * 75)}%` }} className={p.n ? '' : 'zero'} /></button>)}
          </div>
          <div className="small muted">Aparece primeiro em {first.ch.title}.{gaps.length > 0 && ` Não aparece em ${gaps.slice(0, 6).map((g) => g.ch.title).join(', ')}${gaps.length > 6 ? '…' : ''}.`}</div>
        </div>
      )}
      <CharacterFields c={c} />
      <HoldButton onHold={remove} onTap={() => setDel(true)}>Excluir ficha</HoldButton>
      {del && <Ask title="Excluir ficha" message={`A ficha de ${c.name} será apagada. O texto não muda.`} confirm="Excluir ficha" danger onClose={() => setDel(false)} onOk={remove} />}
    </div>
  )
}

// ---------- Histórico ----------
export function History({ history, books, chapters, settings, toast, onOpenBook, onBack }) {
  const days = historyByDay(history)
  const [goal, setGoal] = useState(settings.dailyGoal || 0)
  const [day, setDay] = useState(today())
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
  const dayName = (x) => (x === today() ? 'Hoje' : new Date(x + 'T12:00').toLocaleDateString('pt-BR', { weekday: 'short', day: 'numeric', month: 'short' }))
  const picked = last14.find((x) => x.date === day) || last14[13]
  const totalBooks = Object.values(books).filter((b) => !b.deleted).map((b) => ({ b, w: chaptersOf(chapters, b.id).reduce((s, c) => s + (c.words || 0), 0) })).sort((a, b) => b.w - a.w)
  return (
    <div className="view">
      {onBack && <Back to="Biblioteca" on={onBack} />}
      <div className="view-head"><h1>Histórico</h1></div>
      <div className="stat-row">
        <div className="stat"><b>{streakOf(days)}</b><span>{streakOf(days) === 1 ? 'dia seguido' : 'dias seguidos'}</span></div>
        <div className="stat"><b>{fmt(week)}</b><span>palavras em 7 dias</span></div>
        <div className="stat"><b>{fmt(month)}</b><span>palavras em 30 dias</span></div>
        <div className="stat"><b>{best ? `${best[0]}h` : '—'}</b><span>hora que mais rende</span></div>
      </div>
      <div className="card">
        <div className="row between"><h2 className="label">Últimos 14 dias</h2><div className="small" aria-live="polite">{dayName(picked.date)}: <b>{plural(picked.words, 'palavra', 'palavras')}</b></div></div>
        <div className="bars tall">
          {goal > 0 && <div className="goal-line" style={{ bottom: `${(goal / max) * 100}%` }}><span>meta {fmt(goal)}</span></div>}
          {last14.map((x) => <button key={x.date} className={'bar-col' + (x.date === picked.date ? ' on' : '')} aria-label={`${dayName(x.date)}: ${plural(x.words, 'palavra', 'palavras')}`} aria-pressed={x.date === picked.date} onMouseEnter={() => setDay(x.date)} onFocus={() => setDay(x.date)} onClick={() => setDay(x.date)}><span style={{ height: `${Math.max(2, (x.words / max) * 100)}%` }} className={x.words ? '' : 'zero'} /></button>)}
        </div>
        <div className="bar-labels" aria-hidden="true">{last14.map((x) => <span key={x.date}>{x.date === today() ? 'Hoje' : wd[new Date(x.date + 'T12:00').getDay()]}</span>)}</div>
        <div className="small muted">{secs > 0 && secs < 60 ? 'menos de 1' : Math.round(secs / 60)} min escrevendo na semana · melhor dia: {fmt(best7)}</div>
      </div>
      <div className="card">
        <h2 className="label">Últimas 12 semanas</h2>
        <div className="heat" role="img" aria-label={`Dias com escrita nas últimas 12 semanas: ${list.filter((x) => x.words > 0).length}`}>
          {list.map((x) => <span key={x.date} className={'h' + lvl(x.words)} />)}
        </div>
        <div className="small muted">Menos <span className="heat-key"><i className="h1" /><i className="h2" /><i className="h3" /><i className="h4" /></span> mais</div>
      </div>
      <div className="card">
        <h2 className="label">Meta diária</h2>
        <form className="row" onSubmit={(e) => { e.preventDefault(); const n = Math.max(0, Number(goal) || 0); setSetting('dailyGoal', n); toast(n ? 'Meta diária salva' : 'Meta diária desligada') }}>
          <input type="number" min="0" step="any" value={goal} onChange={(e) => setGoal(e.target.value)} aria-label="Palavras por dia" className="num" />
          <span className="muted small grow">palavras por dia (0 desliga)</span>
          <button className="btn" type="submit">Salvar meta</button>
        </form>
      </div>
      <div className="card">
        <h2 className="label">Livros e cadernos</h2>
        <div className="rows">{totalBooks.map(({ b, w }) => <button key={b.id} className="line" onClick={() => onOpenBook(b.id)}><span className="grow clip">{b.title}</span><span className="small muted">{plural(w, 'palavra', 'palavras')}</span><Icon n="next" s={16} className="go" /></button>)}</div>
      </div>
    </div>
  )
}
