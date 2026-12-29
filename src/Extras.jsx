import { useEffect, useRef, useState } from 'react'
import { chapterBlocks } from './lib/docs.js'
import { chaptersOf } from './lib/store.js'
import { Icon, Segment, usePopover, useDialog } from './ui.jsx'

// ---------- Busca rápida (Ctrl/⌘ + K), como o "Quick Open" do Ulysses ----------
export function QuickOpen({ books, chapters, characters, onChapter, onBook, onCharacter, onClose }) {
  const [q, setQ] = useState('')
  const [texts, setTexts] = useState(null) // { chapterId: [{pos, text}] }
  const [sel, setSel] = useState(0)
  const ref = useRef(null)
  const box = useRef(null)
  useDialog(box, onClose)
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
  }
  return (
    <div className="modal-bg top" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="quick" ref={box} tabIndex={-1} role="dialog" aria-modal="true" aria-label="Busca rápida">
        <div className="quick-input"><Icon n="search" /><input ref={ref} value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={key} placeholder="Livro, personagem ou trecho" aria-label="Buscar" /><button className="icon-btn" aria-label="Fechar" onClick={onClose}><Icon n="x" /></button></div>
        <div className="quick-list">
          {results.slice(0, 80).map((r, i) => (
            <button key={i} className={'quick-item' + (i === sel ? ' on' : '')} aria-selected={i === sel} onMouseMove={() => i !== sel && setSel(i)} onClick={() => { r.go(); onClose() }}>
              <span className="quick-kind">{r.kind}</span>
              <span className="grow">
                <span className={r.kind === 'Texto' ? 'serif' : ''}>{r.hit ? <>{r.title.slice(0, r.hit[0])}<mark>{r.title.slice(r.hit[0], r.hit[0] + r.hit[1])}</mark>{r.title.slice(r.hit[0] + r.hit[1])}</> : r.title}</span>
                {r.sub && <span className="tiny muted block">{r.sub}</span>}
              </span>
            </button>
          ))}
          {nq.length === 1 && <p className="muted small pad">Digite pelo menos duas letras.</p>}
          {nq.length >= 2 && !texts && <p className="muted small pad" role="status">Procurando dentro dos textos…</p>}
          {nq.length >= 2 && texts && results.length === 0 && <p className="muted small pad" role="status">Nada encontrado para “{q.trim()}”.</p>}
        </div>
      </div>
    </div>
  )
}

// ---------- Ajustes do editor (fonte, tamanho, largura, entrelinha, modo página) ----------
export function EditorLook({ cols, setCols, look, setLook, typewriter, setTypewriter, focusMode, setFocusMode }) {
  const [open, setOpen] = useState(false)
  const ref = useRef(null), btn = useRef(null), box = useRef(null)
  usePopover(open, (focus) => { setOpen(false); if (focus) btn.current?.focus() }, ref, box, true)
  const set = (k, v) => setLook({ ...look, [k]: v })
  const size = look.size || 19
  const pick = (label, k, def, options) => <><div className="label">{label}</div><Segment label={label} value={look[k] ?? def} options={options} onChange={(v) => set(k, v)} /></>
  const check = (label, on, change) => <label className="check"><input type="checkbox" checked={!!on} onChange={(e) => change(e.target.checked)} />{label}</label>
  return (
    <div className="menu-wrap" ref={ref}>
      <button ref={btn} className={'icon-btn' + (open ? ' on' : '')} aria-label="Ajustes do editor" aria-expanded={open} data-tip="Letra e página" onClick={() => setOpen(!open)}><span className="aa">Aa</span></button>
      {open && (
        <div className="menu look" ref={box} role="dialog" aria-label="Ajustes do editor">
          {pick('Letra', 'font', 'serif', [['serif', 'Literata'], ['classica', 'Clássica'], ['sans', 'Sem serifa'], ['mono', 'Máquina']])}
          <div className="label">Tamanho</div>
          <div className="row">
            <button className="btn" aria-label="Diminuir" onClick={() => set('size', Math.max(14, size - 1))}>A−</button>
            <span className="size">{size}</span>
            <button className="btn" aria-label="Aumentar" onClick={() => set('size', Math.min(28, size + 1))}>A+</button>
          </div>
          {pick('Largura da linha', 'width', 'media', [['estreita', 'Estreita'], ['media', 'Média'], ['larga', 'Larga']])}
          {pick('Entrelinha', 'line', 1.75, [[1.5, 'Justa'], [1.75, 'Normal'], [2.05, 'Ampla']])}
          {cols != null && <><div className="label">Colunas</div><Segment label="Colunas" value={cols} onChange={setCols} options={[[2, '2 colunas'], [3, '3 colunas']]} /></>}
          <div className="checks">
            {check('Recuo em todos os parágrafos', look.autoIndent, (v) => set('autoIndent', v))}
            {cols != null && check('Mostrar o estilo na margem', look.gutter !== false, (v) => set('gutter', v))}
            {check('Mostrar marcação Markdown', look.markdown, (v) => set('markdown', v))}
            {check('Modo página', look.paged, (v) => set('paged', v))}
            {check('Manter a linha no meio da tela', typewriter, setTypewriter)}
            {check('Modo foco', focusMode, (v) => { setFocusMode(v); setOpen(false) })}
          </div>
        </div>
      )}
    </div>
  )
}

export { chaptersOf }
