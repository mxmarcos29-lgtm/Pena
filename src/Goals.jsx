import { useState } from 'react'
import { MODES, WEEK, goalStatus } from './lib/goals.js'
import { fmt } from './lib/text.js'
import { today } from './lib/store.js'

// Anel pequeno de progresso (só aparece quando há meta)
export function GoalRing({ goal, words, size = 18 }) {
  const st = goalStatus(goal, words)
  if (!st) return null
  const r = size / 2 - 2.5, c = 2 * Math.PI * r
  const cls = st.state === 'passou' ? 'over' : st.state === 'feito' || st.state === 'ok' && goal.mode === 'max' ? 'done' : ''
  return (
    <svg className={'ring ' + cls} width={size} height={size} viewBox={`0 0 ${size} ${size}`} role="img" aria-label={`Meta: ${Math.round(st.pct * 100)}%`}>
      <circle cx={size / 2} cy={size / 2} r={r} className="ring-bg" />
      <circle cx={size / 2} cy={size / 2} r={r} className="ring-fg" strokeDasharray={`${c * st.pct} ${c}`} transform={`rotate(-90 ${size / 2} ${size / 2})`} />
    </svg>
  )
}

export function GoalSummary({ goal, words }) {
  const st = goalStatus(goal, words)
  if (!st) return null
  const msg = goal.mode === 'max'
    ? (st.state === 'passou' ? `${fmt(words - goal.target)} palavras acima do limite` : `cabem mais ${fmt(goal.target - words)} palavras`)
    : st.state === 'feito' ? 'Meta alcançada' : st.state === 'passou' ? `Passou ${fmt(words - goal.target)} da meta` : `faltam ${fmt(st.remaining)} palavras`
  return (
    <div className="goal-sum">
      <GoalRing goal={goal} words={words} size={40} />
      <div>
        <div><b>{fmt(words)}</b> <span className="muted">de {MODES[goal.mode].toLowerCase()} {fmt(goal.target)}</span></div>
        <div className="small">{msg}</div>
        {goal.deadline && goal.mode !== 'max' && st.state === 'andamento' && (
          <div className="small muted">
            {st.late ? 'O prazo passou' : st.dayOff ? <>Hoje é dia de folga · {st.left} {st.left === 1 ? 'dia de escrita' : 'dias de escrita'} até o prazo</> : <>Hoje: <b className={st.todayDone >= st.todayTarget ? 'good' : ''}>{fmt(st.todayDone)} / {fmt(st.todayTarget)}</b> · {st.left} {st.left === 1 ? 'dia de escrita' : 'dias de escrita'} até {new Date(goal.deadline + 'T12:00').toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' })}</>}
          </div>
        )}
      </div>
    </div>
  )
}

// startOpen: já abre no formulário (quando quem chamou acabou de pedir "Definir meta")
export function GoalEditor({ goal, words, onSave, startOpen, onCancel }) {
  const [open, setOpen] = useState(!!startOpen)
  const fresh = () => goal || { target: Math.max(1000, Math.ceil(words / 500) * 500 + 1000), mode: 'cerca', deadline: '', skip: [] }
  const [g, setG] = useState(fresh)
  const save = () => { onSave(g.target > 0 ? { ...g, target: Number(g.target), deadline: g.deadline || null, dayStart: goal?.dayStart?.date === today() ? goal.dayStart : { date: today(), words } } : null); setOpen(false) }
  if (!open) {
    return (
      <div className="stack tight">
        {goal && <GoalSummary goal={goal} words={words} />}
        <div className="row">
          <button className="btn small" onClick={() => { setG(fresh()); setOpen(true) }}>{goal ? 'Editar meta' : 'Definir meta'}</button>
          {goal && <button className="btn small" onClick={() => onSave(null)}>Tirar meta</button>}
        </div>
      </div>
    )
  }
  const toggleDay = (d) => setG({ ...g, skip: (g.skip || []).includes(d) ? g.skip.filter((x) => x !== d) : [...(g.skip || []), d] })
  return (
    <form className="goal-form" onSubmit={(e) => { e.preventDefault(); save() }}>
      <div className="row wrap">
        <select value={g.mode} onChange={(e) => setG({ ...g, mode: e.target.value })} aria-label="Tipo de meta">
          {Object.entries(MODES).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
        </select>
        <input type="number" min="1" step="any" value={g.target} onChange={(e) => setG({ ...g, target: e.target.value })} aria-label="Palavras" className="num" />
        <span className="small">palavras</span>
      </div>
      {g.mode !== 'max' && (
        <>
          <label className="field"><span>Prazo (opcional)</span><input type="date" value={g.deadline || ''} min={today()} onChange={(e) => setG({ ...g, deadline: e.target.value })} /></label>
          {g.deadline && (
            <div>
              <div className="small muted">Dias de folga</div>
              <div className="chips days">{WEEK.map((w, i) => <button type="button" key={i} aria-pressed={(g.skip || []).includes(i)} className={'pill' + ((g.skip || []).includes(i) ? ' on' : '')} onClick={() => toggleDay(i)}>{w}</button>)}</div>
            </div>
          )}
        </>
      )}
      <div className="row end wrap">{startOpen && goal && <button type="button" className="btn small" onClick={() => onSave(null)}>Tirar meta</button>}<button type="button" className="btn small" onClick={() => { setOpen(false); onCancel?.() }}>Cancelar</button><button className="btn small primary" type="submit">Salvar meta</button></div>
    </form>
  )
}
