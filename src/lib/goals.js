// Metas opcionais com prazo (inspiradas no Ulysses).
// goal = { target, mode: 'cerca'|'min'|'max', deadline: 'AAAA-MM-DD'|null, skip: [dias da semana sem escrita], dayStart: {date, words} }
import { today } from './store.js'

export const MODES = { cerca: 'Cerca de', min: 'Pelo menos', max: 'No máximo' }
export const WEEK = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb']

const parse = (s) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d) }

// Dias de escrita de hoje até o prazo (inclusive), pulando os dias marcados
export function writingDaysLeft(goal) {
  if (!goal?.deadline) return null
  const end = parse(goal.deadline)
  const d = parse(today())
  let n = 0
  while (d <= end && n < 3660) { if (!(goal.skip || []).includes(d.getDay())) n++; d.setDate(d.getDate() + 1) }
  return n
}

export function goalStatus(goal, words) {
  if (!goal?.target) return null
  const t = goal.target
  const pct = Math.min(1, words / t)
  let state = 'andamento'
  if (goal.mode === 'max') state = words > t ? 'passou' : 'ok'
  else if (goal.mode === 'cerca') state = words >= t * 0.9 && words <= t * 1.1 ? 'feito' : words > t * 1.1 ? 'passou' : 'andamento'
  else state = words >= t ? 'feito' : 'andamento'
  const left = writingDaysLeft(goal)
  const remaining = Math.max(0, t - words)
  let todayTarget = null, todayDone = null
  if (goal.deadline && goal.mode !== 'max') {
    const start = goal.dayStart?.date === today() ? goal.dayStart.words : words
    todayDone = Math.max(0, words - start)
    const restFromStart = Math.max(0, t - start)
    todayTarget = left > 0 ? Math.ceil(restFromStart / left) : restFromStart
  }
  const past = goal.deadline && goal.deadline < today()
  const late = past && state === 'andamento'
  const dayOff = !past && (goal.skip || []).includes(new Date().getDay())
  return { dayOff, pct, state, left, remaining, todayTarget, todayDone, late }
}

// Guarda a contagem no começo do dia, para calcular a meta de hoje
export function withDayStart(goal, words) {
  if (!goal?.target || goal.dayStart?.date === today()) return null
  return { ...goal, dayStart: { date: today(), words } }
}
