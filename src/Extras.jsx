import { useEffect, useRef, useState } from 'react'
import { chapterBlocks } from './lib/docs.js'
import { chaptersOf } from './lib/store.js'
import { Icon } from './ui.jsx'

// ---------- Busca rápida (Ctrl/⌘ + K), como o "Quick Open" do Ulysses ----------
export function QuickOpen({ books, chapters, characters, onChapter, onBook, onCharacter, onClose }) {
  const [q, setQ] = useState('')
  const [texts, setTexts] = useState(null) // { chapterId: [{pos, text}] }
  const [sel, setSel] = useState(0)
  const ref = useRef(null)
  useEffect(() => { ref.current?.focus() }, [])
  // carrega o texto dos capítulos uma vez, para procurar dentro deles
  useEffect(() => {
    let on = true
    ;(async () => {
      const out = {}
      const live = Object.values(chapters).filter((c) => !c.deleted && books[c.bookId] && !books[c.bookId].deleted)
      for (const c of live) { try { out[c.id] = await chapterBlocks(c.id) } catch { out[c.id] = [] } if (!on) return }
      if (on) setTexts(out)
    })()
    return () => { on = false }
  }, [])
  const norm = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
  const nq = norm(q.trim())
  const results = []
  if (nq.length >= 2) {
    for (const b of Object.values(books)) if (!b.deleted && norm(b.title).includes(nq)) results.push({ kind: 'Livro', title: b.title, go: () => onBook(b.id) })
    for (const c of Object.values(chapters)) {
      const b = books[c.bookId]
      if (c.deleted || !b || b.deleted) continue
      if (norm(c.title).includes(nq)) results.push({ kind: b.kind === 'caderno' ? 'Nota' : 'Capítulo', title: c.title, sub: b.title, go: () => onChapter(c.bookId, c.id) })
    }
    for (const ch of Object.values(characters)) {
      const b = books[ch.bookId]
      if (ch.deleted || !b) continue
      if (norm(ch.name).includes(nq) || norm(ch.aliases).includes(nq)) results.push({ kind: 'Personagem', title: ch.name, sub: b.title, go: () => onCharacter(ch.bookId, ch.id) })
    }
    if (texts) {
      let n = 0
      for (const [cid, blocks] of Object.entries(texts)) {
        const c = chapters[cid]; const b = c && books[c.bookId]
        if (!c || !b) continue
        for (const bl of blocks) {
          const i = norm(bl.text).indexOf(nq)
          if (i < 0) continue
          const a = Math.max(0, i - 40)
          results.push({ kind: 'Texto', title: (a ? '…' : '') + bl.text.slice(a, i + nq.length + 70), hit: [i - a + (a ? 1 : 0), nq.length], sub: `${b.title} · ${c.title}`, go: () => onChapter(c.bookId, c.id, bl.pos + i) })
          if (++n > 60) break
        }
        if (n > 60) break
      }
    }
  }
  useEffect(() => setSel(0), [q])
  const key = (e) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); setSel((s) => Math.min(s + 1, results.length - 1)) }
    if (e.key === 'ArrowUp') { e.preventDefault(); setSel((s) => Math.max(s - 1, 0)) }
    if (e.key === 'Enter' && results[sel]) { results[sel].go(); onClose() }
    if (e.key === 'Escape') onClose()
  }
  return (
    <div className="modal-bg top" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="quick" role="dialog" aria-label="Busca rápida">
        <label className="quick-input"><Icon n="search" /><input ref={ref} value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={key} placeholder="Buscar em livros, capítulos, personagens e no texto…" aria-label="Buscar" /></label>
        <div className="quick-list">
          {nq.length < 2 && <p className="muted small pad">Digite pelo menos duas letras. Setas para escolher, Enter para abrir.</p>}
          {nq.length >= 2 && !texts && <p className="muted tiny pad">Procurando também dentro do texto…</p>}
          {nq.length >= 2 && texts && results.length === 0 && <p className="muted small pad">Nada encontrado.</p>}
          {results.slice(0, 80).map((r, i) => (
            <button key={i} className={'quick-item' + (i === sel ? ' on' : '')} onMouseEnter={() => setSel(i)} onClick={() => { r.go(); onClose() }}>
              <span className="quick-kind">{r.kind}</span>
              <span className="grow">
                <span className={r.kind === 'Texto' ? 'serif' : ''}>{r.hit ? <>{r.title.slice(0, r.hit[0])}<mark>{r.title.slice(r.hit[0], r.hit[0] + r.hit[1])}</mark>{r.title.slice(r.hit[0] + r.hit[1])}</> : r.title}</span>
                {r.sub && <span className="tiny muted block">{r.sub}</span>}
              </span>
            </button>
          ))}
        </div>
      </div>
    </div>
  )
}

// ---------- Ajustes do editor (fonte, tamanho, largura, entrelinha, modo página) ----------
export function EditorLook({ cols, setCols, look, setLook, typewriter, setTypewriter, focusMode, setFocusMode }) {
  const [open, setOpen] = useState(false)
  const ref = useRef(null)
  useEffect(() => {
    if (!open) return
    const h = (e) => { if (!ref.current?.contains(e.target)) setOpen(false) }
    document.addEventListener('mousedown', h)
    return () => document.removeEventListener('mousedown', h)
  }, [open])
  const set = (k, v) => setLook({ ...look, [k]: v })
  const size = look.size || 19
  const pills = ({ k, opts, def }) => (
    <div className="chips">{opts.map(([v, l]) => <button key={v} className={'pill' + ((look[k] ?? def) === v ? ' on' : '')} onClick={() => set(k, v)}>{l}</button>)}</div>
  )
  return (
    <div className="menu-wrap" ref={ref}>
      <button className={'icon-btn' + (open ? ' on' : '')} aria-label="Ajustes do editor" title="Ajustes do editor" onClick={() => setOpen(!open)}><span className="aa">Aa</span></button>
      {open && (
        <div className="menu look" role="dialog" aria-label="Ajustes do editor">
          <div className="label">Fonte do texto</div>
          {pills({ k: 'font', def: 'serif', opts: [['serif', 'Literata'], ['classica', 'Clássica'], ['sans', 'Sem serifa'], ['mono', 'Máquina']] })}
          <div className="label">Tamanho</div>
          <div className="row">
            <button className="btn small" aria-label="Diminuir" onClick={() => set('size', Math.max(14, size - 1))}>A−</button>
            <span className="small" style={{ minWidth: 40, textAlign: 'center' }}>{size}px</span>
            <button className="btn small" aria-label="Aumentar" onClick={() => set('size', Math.min(28, size + 1))}>A+</button>
            <span className="tiny muted">Ctrl/⌘ + e −</span>
          </div>
          <div className="label">Largura da linha</div>
          {pills({ k: 'width', def: 'media', opts: [['estreita', 'Estreita'], ['media', 'Média'], ['larga', 'Larga']] })}
          <div className="label">Entrelinha</div>
          {pills({ k: 'line', def: 1.75, opts: [[1.5, 'Justa'], [1.75, 'Normal'], [2.05, 'Ampla']] })}
          {cols != null && <>
            <div className="label">Colunas</div>
            <div className="chips">{[[2, '2 colunas'], [3, '3 colunas (como o Ulysses)']].map(([v, l]) => <button key={v} className={'pill' + (cols === v ? ' on' : '')} onClick={() => setCols(v)}>{l}</button>)}</div>
          </>}
          <div className="label">Modos</div>
          <label className="check"><input type="checkbox" checked={!!look.autoIndent} onChange={(e) => set('autoIndent', e.target.checked)} /> Recuo em todos os parágrafos (como em livro)</label>
          <label className="check"><input type="checkbox" checked={look.gutter !== false} onChange={(e) => set('gutter', e.target.checked)} /> Mostrar o estilo na margem</label>
          <label className="check"><input type="checkbox" checked={!!look.markdown} onChange={(e) => set('markdown', e.target.checked)} /> Mostrar marcação Markdown (**, ##, &gt;)</label>
          <label className="check"><input type="checkbox" checked={!!look.paged} onChange={(e) => set('paged', e.target.checked)} /> Modo página (texto numa folha)</label>
          <label className="check"><input type="checkbox" checked={!!typewriter} onChange={(e) => setTypewriter(e.target.checked)} /> Máquina de escrever (linha no meio da tela)</label>
          <label className="check"><input type="checkbox" checked={!!focusMode} onChange={(e) => setFocusMode(e.target.checked)} /> Modo foco (esconde o resto)</label>
        </div>
      )}
    </div>
  )
}

export { chaptersOf }
