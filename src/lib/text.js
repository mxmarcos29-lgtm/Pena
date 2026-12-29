export const TAGS = [
  { kind: 'ideia', label: 'Ideia', key: '1' },
  { kind: 'provisorio', label: 'Provisório', key: '2' },
  { kind: 'revisar', label: 'Revisar', key: '3' },
  { kind: 'pesquisar', label: 'Pesquisar', key: '4' },
]
export const tagLabel = (k) => (TAGS.find((t) => t.kind === k) || { label: k }).label

const WORD = /[\p{L}\p{N}]+(?:[-'’][\p{L}\p{N}]+)*/gu
export function countWords(text) { return (text.match(WORD) || []).length }

// Percorre o documento do editor e tira números: palavras, caracteres, marcações e menções.
export function analyze(doc) {
  const text = doc.textBetween(0, doc.content.size, '\n', ' ')
  const tags = {}, mentions = {}, tagList = []
  let last = null
  doc.descendants((node, pos) => {
    if (!node.isText) return
    for (const m of node.marks) {
      if (m.type.name === 'tag') {
        const k = m.attrs.kind
        if (last && last.kind === k && last.end === pos) { last.text += node.text; last.end = pos + node.nodeSize }
        else { tags[k] = (tags[k] || 0) + 1; last = { kind: k, text: node.text, pos, end: pos + node.nodeSize }; tagList.push(last) }
      }
      if (m.type.name === 'mention' && m.attrs.charId) mentions[m.attrs.charId] = (mentions[m.attrs.charId] || 0) + 1
    }
  })
  const headings = [], blocks = []
  doc.forEach((node, offset) => {
    if (node.type.name === 'heading') headings.push({ level: node.attrs.level, text: node.textContent, pos: offset + 1 })
    if (node.textContent.trim()) blocks.push(node)
  })
  const sentences = (text.match(/[^.!?…]+[.!?…]+/g) || []).length + (/[^.!?…\s]\s*$/.test(text) ? 1 : 0)
  const words = countWords(text)
  return { words, chars: text.replace(/\n/g, '').length, charsNoSpace: text.replace(/\s/g, '').length, sentences, paragraphs: blocks.length, headings, tags, mentions, tagList, text, preview: text.replace(/\s+/g, ' ').trim().slice(0, 160) }
}

const STOP = new Set('a o as os um uma uns umas de do da dos das em no na nos nas por pelo pela pelos pelas para pra com sem sob sobre e ou mas que se como quando onde quem qual quais porque pois já não sim mais menos muito muita muitos muitas pouco pouca também só ainda até após entre ele ela eles elas eu tu você vocês nós vós me te se lhe lhes nos vos meu minha meus minhas seu sua seus suas teu tua nosso nossa dele dela deles delas isso isto aquilo esse essa este esta aquele aquela esses essas estes estas aqueles aquelas foi era ser estar está estava tinha tem ter há havia ao aos à às num numa lá aqui ali então disse'.split(' '))
export function repetitions(text, limit = 8) {
  const counts = {}
  for (const w of text.toLowerCase().match(WORD) || []) {
    if (w.length < 4 || STOP.has(w)) continue
    counts[w] = (counts[w] || 0) + 1
  }
  return Object.entries(counts).filter(([, n]) => n > 2).sort((a, b) => b[1] - a[1]).slice(0, limit)
}

export const fmt = (n) => (n || 0).toLocaleString('pt-BR')
// "1 palavra", "2 palavras"
export const plural = (n, um, varios) => `${fmt(n)} ${(n || 0) === 1 ? um : varios}`
export function readingTime(words) { const m = Math.round(words / 230); return m < 1 ? 'menos de 1 min' : m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${m % 60} min` }
export function ago(ts) {
  if (!ts) return ''
  const s = Math.round((Date.now() - ts) / 1000)
  if (s < 60) return 'agora'
  if (s < 3600) return `há ${Math.round(s / 60)} min`
  if (s < 86400) return `há ${Math.round(s / 3600)} h`
  const d = Math.round(s / 86400)
  return d === 1 ? 'ontem' : `há ${d} dias`
}
export function esc(s) { return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])) }
