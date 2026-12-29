import { useEffect, useLayoutEffect, useRef, useState } from 'react'

const P = {
  book: 'M4 19V5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2zm0 0a2 2 0 0 0 2 2h13',
  pen: 'M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z',
  user: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zm-8 9a8 8 0 0 1 16 0',
  chart: 'M4 20V10M10 20V4M16 20v-7M22 20H2',
  plus: 'M12 5v14M5 12h14',
  moon: 'M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z',
  sun: 'M12 4V2m0 20v-2m8-8h2M2 12h2m13.7-5.7 1.4-1.4M4.9 19.1l1.4-1.4m0-11.4L4.9 4.9m14.2 14.2-1.4-1.4M12 17a5 5 0 1 0 0-10 5 5 0 0 0 0 10z',
  focus: 'M3 8V3h5M21 8V3h-5M3 16v5h5M21 16v5h-5',
  menu: 'M4 6h16M4 12h16M4 18h16',
  panel: 'M3 4h18v16H3zM15 4v16',
  x: 'M18 6 6 18M6 6l12 12',
  dots: 'M5 12h.01M12 12h.01M19 12h.01',
  up: 'm18 15-6-6-6 6',
  down: 'm6 9 6 6 6-6',
  back: 'm15 18-6-6 6-6',
  next: 'm9 18 6-6-6-6',
  bold: 'M6 12h9a4 4 0 0 1 0 8H7a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1h7a4 4 0 0 1 0 8',
  italic: 'M19 4h-9m4 16H5M15 4 9 20',
  underline: 'M6 4v6a6 6 0 0 0 12 0V4M4 20h16',
  gear: 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zm7.4-3a7.4 7.4 0 0 0-.1-1.2l2-1.6-2-3.4-2.4 1a7 7 0 0 0-2-1.2L14.5 3h-4l-.4 2.6a7 7 0 0 0-2 1.2l-2.4-1-2 3.4 2 1.6a7.4 7.4 0 0 0 0 2.4l-2 1.6 2 3.4 2.4-1a7 7 0 0 0 2 1.2l.4 2.6h4l.4-2.6a7 7 0 0 0 2-1.2l2.4 1 2-3.4-2-1.6c.1-.4.1-.8.1-1.2z',
  cloud: 'M17.5 19a4.5 4.5 0 1 0-1.4-8.8A6 6 0 0 0 4.5 13 3 3 0 0 0 6 19z',
  'cloud-ok': 'M17.5 19a4.5 4.5 0 1 0-1.4-8.8A6 6 0 0 0 4.5 13 3 3 0 0 0 6 19zm-8.5-4.5 2 2 3.5-3.5',
  'cloud-busy': 'M17.5 19a4.5 4.5 0 1 0-1.4-8.8A6 6 0 0 0 4.5 13 3 3 0 0 0 6 19zM12 16.5v-4.5m-2 2 2-2 2 2',
  'cloud-off': 'M17.5 19a4.5 4.5 0 1 0-1.4-8.8A6 6 0 0 0 4.5 13 3 3 0 0 0 6 19zM3 3l18 18',
  'cloud-err': 'M17.5 19a4.5 4.5 0 1 0-1.4-8.8A6 6 0 0 0 4.5 13 3 3 0 0 0 6 19zM12 11v2.5m0 2.5h.01',
  undo: 'M9 14 4 9l5-5M4 9h11a5 5 0 0 1 0 10h-4',
  redo: 'm15 14 5-5-5-5m5 5H9a5 5 0 0 0 0 10h4',
  download: 'M12 3v12m-5-5 5 5 5-5M5 21h14',
  search: 'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zm9 2-3.5-3.5',
  trash: 'M4 7h16M10 11v6M14 11v6M5 7l1 13h12l1-13M9 7V4h6v3',
  tag: 'M3 12V3h9l9 9-9 9zM7.5 7.5h.01',
  clock: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zm0-14v5l3 2',
  list: 'M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01',
  quote: 'M7 7h4v6H5V9a2 2 0 0 1 2-2zm8 0h4v6h-6V9a2 2 0 0 1 2-2zM9 13c0 2-1 4-3 4m12-4c0 2-1 4-3 4',
  indent: 'M3 8l4 4-4 4M21 5H3m18 7H11m10 7H3',
  check: 'M20 6 9 17l-5-5',
  help: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zm-2.5-11.5a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .9-1 1.6V14m0 3h.01',
}
export function Icon({ n, s = 18, ...r }) {
  return <svg width={s} height={s} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...r}><path d={P[n]} /></svg>
}

const calm = () => { try { return window.matchMedia('(prefers-reduced-motion: reduce)').matches } catch { return true } }

// Janela: prende o Tab dentro dela, fecha com Esc e devolve o foco para onde a pessoa estava
export function useDialog(ref, onClose) {
  const close = useRef(onClose)
  close.current = onClose
  useEffect(() => {
    const back = document.activeElement
    if (!ref.current?.contains(document.activeElement)) ref.current?.focus({ preventScroll: true })
    const k = (e) => {
      if (e.key === 'Escape') { close.current(); return }
      if (e.key !== 'Tab' || !ref.current) return
      const f = [...ref.current.querySelectorAll('button, input, select, textarea, a[href], summary')].filter((x) => !x.disabled && x.offsetParent)
      if (!f.length) return
      const first = f[0], last = f[f.length - 1], cur = document.activeElement
      if (e.shiftKey && (cur === first || cur === ref.current)) { e.preventDefault(); last.focus() }
      else if (!e.shiftKey && cur === last) { e.preventDefault(); first.focus() }
    }
    window.addEventListener('keydown', k)
    return () => {
      window.removeEventListener('keydown', k)
      // no celular, voltar o foco para o texto abriria o teclado sem ninguém pedir
      if (back?.isConnected && !(back.closest('.manuscript, .chapter-title') && matchMedia('(pointer: coarse)').matches)) back.focus({ preventScroll: true })
    }
  }, [])
}

export function Modal({ title, onClose, children, wide }) {
  const ref = useRef(null)
  useDialog(ref, onClose)
  return (
    <div className="modal-bg" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose() }}>
      <div ref={ref} tabIndex={-1} className={'modal' + (wide ? ' wide' : '')} role="dialog" aria-modal="true" aria-label={title}>
        <div className="modal-head"><h2>{title}</h2><button className="icon-btn" aria-label="Fechar" onClick={onClose}><Icon n="x" /></button></div>
        {children}
      </div>
    </div>
  )
}

// Treme o campo que falta (a borda vermelha e o texto do erro ficam)
export function shake(el) {
  if (!el) return
  el.focus()
  if (!calm()) el.animate([{ translate: 0 }, { translate: '-6px' }, { translate: '6px' }, { translate: '-6px' }, { translate: '6px' }, { translate: 0 }], { duration: 350 })
}

// Caixa de texto + confirmar (substitui prompt(), que não funciona aqui)
export function Ask({ title, label, initial = '', confirm = 'Salvar', danger, message, required, onOk, onClose }) {
  const [v, setV] = useState(initial)
  const [err, setErr] = useState(false)
  const ref = useRef(null)
  useEffect(() => { ref.current?.focus(); ref.current?.select?.() }, [])
  return (
    <Modal title={title} onClose={onClose}>
      <form onSubmit={(e) => { e.preventDefault(); if (required && !v.trim()) { setErr(true); shake(ref.current); return } onOk(v); onClose() }} className="form">
        {message && <p className="muted">{message}</p>}
        {label && (
          <label className="field"><span>{label}</span>
            <input ref={ref} value={v} aria-invalid={err || undefined} onChange={(e) => { setV(e.target.value); setErr(false) }} />
            {err && <span className="warn" role="alert">{required}</span>}
          </label>
        )}
        <div className="row end">
          <button type="button" ref={label ? null : ref} className="btn" onClick={onClose}>Cancelar</button>
          <button type="submit" className={'btn ' + (danger ? 'danger' : 'primary')}>{confirm}</button>
        </div>
      </form>
    </Modal>
  )
}

// A linha apaga e só depois o espaço fecha; então a ação acontece
export function leave(el, done) {
  if (!el || calm()) { done(); return }
  const h = el.offsetHeight
  el.style.pointerEvents = 'none'
  el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 160, fill: 'forwards' })
  const st = getComputedStyle(el)
  const a = el.animate([{ height: h + 'px', paddingTop: st.paddingTop, paddingBottom: st.paddingBottom }, { height: 0, paddingTop: 0, paddingBottom: 0 }], { duration: 200, delay: 160, fill: 'forwards', easing: 'ease' })
  el.style.overflow = 'hidden'
  setTimeout(() => {
    done()
    // se a linha continuar na tela (ação recusada), ela volta ao normal
    requestAnimationFrame(() => { el.getAnimations().forEach((x) => x.cancel()); a.cancel(); el.style.overflow = ''; el.style.pointerEvents = '' })
  }, 360)
}

// Caixa presa a um botão: nasce dele, vira para o outro lado se faltar espaço, fecha com Esc ou tocando fora.
// `wrap` contém o botão (primeiro elemento) e a caixa; `stay` mantém aberta ao rolar (caixas com campos).
export function usePopover(open, close, wrap, box, stay) {
  const shut = useRef(close)
  shut.current = close
  useLayoutEffect(() => {
    if (!open || !box.current) return
    const m = box.current, btn = wrap.current.firstElementChild
    const place = () => {
      const b = btn.getBoundingClientRect(), w = m.offsetWidth, h = m.offsetHeight
      const left = Math.max(8, Math.min(b.right - w < 8 ? b.left : b.right - w, innerWidth - w - 8))
      const up = b.bottom + 4 + h > innerHeight - 8 && b.top - 4 - h > 8
      m.style.left = left + 'px'
      m.style.top = (up ? b.top - 4 - h : Math.max(8, Math.min(b.bottom + 4, innerHeight - h - 8))) + 'px'
      m.style.transformOrigin = `${b.left + b.width / 2 - left}px ${up ? '100%' : '0'}`
    }
    place()
    const away = (e) => { if (!wrap.current?.contains(e.target)) shut.current(false) }
    const move = (e) => { if (m.contains(e.target)) return; if (stay) place(); else shut.current(false) }
    const esc = (e) => { if (e.key === 'Escape') { e.stopPropagation(); shut.current(true) } }
    document.addEventListener('mousedown', away); document.addEventListener('scroll', move, true); window.addEventListener('resize', move); document.addEventListener('keydown', esc, true)
    return () => { document.removeEventListener('mousedown', away); document.removeEventListener('scroll', move, true); window.removeEventListener('resize', move); document.removeEventListener('keydown', esc, true) }
  }, [open])
}

export function Menu({ label, icon = 'dots', items, className = 'icon-btn', children }) {
  const [open, setOpen] = useState(false)
  const ref = useRef(null), btn = useRef(null), menu = useRef(null)
  const close = (focus) => { setOpen(false); if (focus) btn.current?.focus({ preventScroll: true }) }
  usePopover(open, close, ref, menu)
  useEffect(() => { if (open) menu.current?.querySelector('button')?.focus({ preventScroll: true }) }, [open])
  const key = (e) => {
    const l = [...menu.current.querySelectorAll('button')], i = l.indexOf(document.activeElement)
    if (e.key === 'ArrowDown') { e.preventDefault(); l[(i + 1) % l.length].focus() }
    else if (e.key === 'ArrowUp') { e.preventDefault(); l[(i - 1 + l.length) % l.length].focus() }
    else if (e.key === 'Tab') setOpen(false)
  }
  return (
    <div className="menu-wrap" ref={ref}>
      <button ref={btn} className={className} aria-label={label} aria-haspopup="menu" aria-expanded={open} onClick={(e) => { e.stopPropagation(); setOpen(!open) }}>{children || <Icon n={icon} />}</button>
      {open && (
        <div className="menu" role="menu" ref={menu} onKeyDown={key}>
          {items.filter(Boolean).map((it, i) => (
            <button key={i} role="menuitem" className={it.danger ? 'danger-text' : ''} onClick={(e) => { e.stopPropagation(); close(true); it.on(ref.current) }}>{it.label}</button>
          ))}
        </div>
      )}
    </div>
  )
}

// Gaveta e folha de baixo do celular
export function Sheet({ kind, label, onClose, children }) {
  const ref = useRef(null)
  useDialog(ref, onClose)
  return (
    <div className="sheet-bg" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div ref={ref} tabIndex={-1} className={kind} role="dialog" aria-modal="true" aria-label={label}>{children}</div>
    </div>
  )
}

export function Back({ to, on }) {
  return <button className="back" onClick={on}><Icon n="back" s={16} />{to}</button>
}

// Abas com um marcador só, que desliza até a aba escolhida. Setas trocam de aba.
export function Tabs({ label, value, options, onChange }) {
  const ref = useRef(null)
  const [at, setAt] = useState(null)
  useLayoutEffect(() => {
    const place = () => { const el = ref.current?.querySelector('[aria-selected=true]'); if (el) { setAt({ x: el.offsetLeft, w: el.offsetWidth }); el.scrollIntoView({ block: 'nearest', inline: 'nearest' }) } }
    place()
    const ro = new ResizeObserver(place)
    ro.observe(ref.current)
    return () => ro.disconnect()
  }, [value])
  const key = (e) => {
    const d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0
    if (!d) return
    e.preventDefault()
    const i = (options.findIndex(([k]) => k === value) + d + options.length) % options.length
    onChange(options[i][0]); ref.current.querySelectorAll('button')[i].focus()
  }
  return (
    <div className="tabs" role="tablist" aria-label={label} ref={ref} onKeyDown={key}>
      {at && <span className="tab-mark" style={{ width: at.w, transform: `translateX(${at.x}px)` }} />}
      {options.map(([k, l, ic]) => <button key={k} role="tab" aria-selected={value === k} tabIndex={value === k ? 0 : -1} onClick={() => onChange(k)}><Icon n={ic} s={16} /><span>{l}</span></button>)}
    </div>
  )
}

// Escolha de uma entre poucas opções: um marcador só, que desliza até a escolhida
export function Segment({ label, value, options, onChange }) {
  const i = options.findIndex(([v]) => v === value)
  return (
    <div className="segment" role="group" aria-label={label} style={{ '--n': options.length, '--i': Math.max(0, i) }}>
      {options.map(([v, l]) => <button key={v} type="button" aria-pressed={v === value} onClick={() => onChange(v)}>{l}</button>)}
    </div>
  )
}

// Segurar por 2 s exclui. Um toque curto (ou leitor de tela) abre a pergunta: nada depende só de segurar.
export function HoldButton({ children, onHold, onTap }) {
  const [on, setOn] = useState(false)
  const t = useRef(null), held = useRef(false)
  const start = () => { if (t.current) return; held.current = false; setOn(true); t.current = setTimeout(() => { t.current = null; held.current = true; setOn(false); onHold() }, 2000) }
  const stop = () => { clearTimeout(t.current); t.current = null; setOn(false) }
  useEffect(() => () => clearTimeout(t.current), [])
  return (
    <button type="button" className={'btn danger-outline hold' + (on ? ' filling' : '')}
      onPointerDown={(e) => { if (e.button === 0) start() }} onPointerUp={stop} onPointerLeave={stop} onPointerCancel={stop} onBlur={stop}
      onContextMenu={(e) => e.preventDefault()}
      onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); if (!e.repeat) start() } }}
      onKeyUp={(e) => { if ((e.key === 'Enter' || e.key === ' ') && t.current) { e.preventDefault(); stop(); onTap() } }}
      onClick={() => { if (!held.current) onTap(); held.current = false }}><span>{children}</span></button>
  )
}

// Avisos: o último fica na frente e os outros atrás. A pilha abre e o tempo para com o mouse ou o foco nela.
export function Toasts({ list, onDone }) {
  const [open, setOpen] = useState(false)
  useEffect(() => { if (!list.length) setOpen(false) }, [list.length])
  return (
    <div className={'toasts' + (open ? ' open' : '')} aria-live="polite" onMouseEnter={() => setOpen(true)} onMouseLeave={() => setOpen(false)} onFocus={() => setOpen(true)} onBlur={() => setOpen(false)}>
      {list.map((t, i) => <Toast key={t.id} t={t} back={list.length - 1 - i} paused={open} onDone={onDone} />)}
    </div>
  )
}
function Toast({ t, back, paused, onDone }) {
  useEffect(() => {
    if (paused) return
    const x = setTimeout(() => onDone(t.id), t.action ? 4500 : 3200)
    return () => clearTimeout(x)
  }, [paused])
  return <div className={'toast' + (t.action ? ' with-action' : '')} style={{ '--back': back }}><span>{t.text}</span>{t.action && <button onClick={() => { t.action.on(); onDone(t.id) }}>{t.action.label}</button>}</div>
}

// Dicas dos botões só de ícone (mouse e teclado): a primeira espera, as vizinhas aparecem na hora
export function Tips() {
  const [tip, setTip] = useState(null)
  const ref = useRef(null)
  useEffect(() => {
    let wait = null, cool = null, warm = false, cur = null
    const show = (el) => { warm = true; clearTimeout(cool); const r = el.getBoundingClientRect(); setTip({ text: el.dataset.tip, x: r.left + r.width / 2, y: r.bottom + 8, top: r.top }) }
    const hide = () => { clearTimeout(wait); cur = null; setTip(null); clearTimeout(cool); cool = setTimeout(() => { warm = false }, 300) }
    const over = (e) => {
      if (e.pointerType && e.pointerType !== 'mouse') return
      const el = e.target.closest?.('[data-tip]')
      if (el === cur) return
      if (cur) hide()
      if (!el) return
      cur = el
      if (warm) show(el); else wait = setTimeout(() => el.isConnected && show(el), 500)
    }
    const focus = (e) => { if (e.target.matches?.('[data-tip]:focus-visible')) { cur = e.target; show(e.target) } }
    document.addEventListener('pointerover', over); document.addEventListener('focusin', focus)
    document.addEventListener('focusout', hide); document.addEventListener('pointerdown', hide, true); document.addEventListener('keydown', hide, true); document.addEventListener('scroll', hide, true)
    return () => {
      clearTimeout(wait); clearTimeout(cool)
      document.removeEventListener('pointerover', over); document.removeEventListener('focusin', focus)
      document.removeEventListener('focusout', hide); document.removeEventListener('pointerdown', hide, true); document.removeEventListener('keydown', hide, true); document.removeEventListener('scroll', hide, true)
    }
  }, [])
  useLayoutEffect(() => {
    if (!tip || !ref.current) return
    const w = ref.current.offsetWidth, h = ref.current.offsetHeight
    ref.current.style.left = Math.min(Math.max(8, tip.x - w / 2), innerWidth - w - 8) + 'px'
    ref.current.style.top = (tip.y + h > innerHeight - 8 ? tip.top - h - 8 : tip.y) + 'px'
  }, [tip])
  return tip && <div className="tip" ref={ref} aria-hidden="true">{tip.text}</div>
}

// Tela de espera: uma só, no formato do que vai aparecer
export const SkeletonLines = ({ w = [96, 100, 92, 60, 98, 100, 94, 40] }) => <div className="skeleton lines" role="status" aria-label="Abrindo o texto">{w.map((x, i) => <i key={i} style={{ width: x + '%' }} />)}</div>
export function Skeleton({ view }) {
  if (view === 'editor') return <div className="page"><div className="skeleton"><i className="sk-title" /></div><SkeletonLines /></div>
  return (
    <div className="view">
      <div className="skeleton"><i className="sk-title" /></div>
      <div className="skeleton"><i className="sk-row" /></div>
      <div className="book-grid">{[1, 2].map((n) => <div key={n} className="book-card sk-card"><div className="skeleton"><i className="sk-cover" /></div><SkeletonLines w={[60, 80]} /></div>)}</div>
    </div>
  )
}
