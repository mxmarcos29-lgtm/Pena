// Converte o conteúdo do editor em texto (.md ou puro) sem deixar nada para trás:
// parágrafos, títulos, listas, citações e quebras de linha.
const inline = (nodes, md) => (nodes || []).map((x) => {
  if (x.type === 'hardBreak') return md ? '  \n' : '\n'
  let s = x.text || ''
  if (md && s.trim()) {
    const [, a, mid, b] = /^(\s*)([\s\S]*?)(\s*)$/.exec(s)
    let m = mid
    const marks = (x.marks || []).map((k) => k.type)
    if (marks.includes('strike')) m = `~~${m}~~`
    if (marks.includes('italic')) m = `*${m}*`
    if (marks.includes('bold')) m = `**${m}**`
    s = a + m + b
  }
  return s
}).join('')

function block(n, md) {
  if (n.type === 'horizontalRule') return '* * *'
  if (n.type === 'heading') return (md ? '#'.repeat((n.attrs?.level || 2) + 1) + ' ' : '') + inline(n.content, md)
  if (n.type === 'blockquote') return blocks(n.content, md).split('\n').map((l) => (md ? ('> ' + l).trimEnd() : l)).join('\n')
  if (n.type === 'bulletList' || n.type === 'orderedList') {
    return (n.content || []).map((li, i) => {
      const mark = n.type === 'orderedList' ? `${(n.attrs?.start || 1) + i}. ` : '- '
      return mark + blocks(li.content, md, '\n').split('\n').join('\n' + ' '.repeat(mark.length))
    }).join('\n')
  }
  if (n.content && n.content.some((c) => c.type !== 'text' && c.type !== 'hardBreak')) return blocks(n.content, md)
  return inline(n.content, md)
}
const blocks = (list, md, sep = '\n\n') => (list || []).map((n) => block(n, md)).join(sep)
export const toMarkdown = (doc) => blocks(doc?.content, true)
export const toPlain = (doc) => blocks(doc?.content, false)
