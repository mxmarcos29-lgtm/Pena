import { useEffect, useRef, useState } from 'react'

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
  gear: 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zm7.4-3a7.4 7.4 0 0 0-.1-1.2l2-1.6-2-3.4-2.4 1a7 7 0 0 0-2-1.2L14.5 3h-4l-.4 2.6a7 7 0 0 0-2 1.2l-2.4-1-2 3.4 2 1.6a7.4 7.4 0 0 0 0 2.4l-2 1.6 2 3.4 2.4-1a7 7 0 0 0 2 1.2l.4 2.6h4l.4-2.6a7 7 0 0 0 2-1.2l2.4 1 2-3.4-2-1.6c.1-.4.1-.8.1-1.2z',
  cloud: 'M17.5 19a4.5 4.5 0 1 0-1.4-8.8A6 6 0 0 0 4.5 13 3 3 0 0 0 6 19z',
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

export function Modal({ title, onClose, children, wide }) {
  useEffect(() => {
    const k = (e) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', k)
    return () => window.removeEventListener('keydown', k)
  }, [onClose])
  return (
    <div className="modal-bg" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose() }}>
      <div className={'modal' + (wide ? ' wide' : '')} role="dialog" aria-label={title}>
        <div className="modal-head"><h2>{title}</h2><button className="icon-btn" aria-label="Fechar" onClick={onClose}><Icon n="x" /></button></div>
        {children}
      </div>
    </div>
  )
}

// Caixa de texto + confirmar (substitui prompt(), que não funciona aqui)
export function Ask({ title, label, initial = '', confirm = 'Salvar', danger, message, onOk, onClose, children }) {
  const [v, setV] = useState(initial)
  const ref = useRef(null)
  useEffect(() => { ref.current?.focus(); ref.current?.select?.() }, [])
  return (
    <Modal title={title} onClose={onClose}>
      <form onSubmit={(e) => { e.preventDefault(); onOk(v); onClose() }} className="form">
        {message && <p className="muted">{message}</p>}
        {label && <label className="field"><span>{label}</span><input ref={ref} value={v} onChange={(e) => setV(e.target.value)} /></label>}
        {children}
        <div className="row end">
          <button type="button" className="btn" onClick={onClose}>Cancelar</button>
          <button type="submit" ref={label ? null : ref} className={'btn ' + (danger ? 'danger' : 'primary')}>{confirm}</button>
        </div>
      </form>
    </Modal>
  )
}

// Menu simples ancorado num botão
export function Menu({ label, icon = 'dots', items, className = 'icon-btn' }) {
  const [open, setOpen] = useState(false)
  const ref = useRef(null)
  useEffect(() => {
    if (!open) return
    const h = (e) => { if (!ref.current?.contains(e.target)) setOpen(false) }
    document.addEventListener('mousedown', h)
    return () => document.removeEventListener('mousedown', h)
  }, [open])
  return (
    <div className="menu-wrap" ref={ref}>
      <button className={className} aria-label={label} aria-expanded={open} onClick={(e) => { e.stopPropagation(); setOpen(!open) }}><Icon n={icon} /></button>
      {open && (
        <div className="menu" role="menu">
          {items.filter(Boolean).map((it, i) => (
            <button key={i} role="menuitem" className={it.danger ? 'danger-text' : ''} onClick={(e) => { e.stopPropagation(); setOpen(false); it.on() }}>{it.label}</button>
          ))}
        </div>
      )}
    </div>
  )
}

export function Toasts({ list }) {
  return <div className="toasts" aria-live="polite">{list.map((t) => <div key={t.id} className={'toast' + (t.action ? ' with-action' : '')}>{t.text}{t.action && <button onClick={t.action.on}>{t.action.label}</button>}</div>)}</div>
}
