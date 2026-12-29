// Exportação em PDF com formatos prontos (pdfmake). Sem hifenização por enquanto: o pdfmake não desenha o hífen opcional.
import { tagLabel } from './text.js'

const cm = (v) => (v / 2.54) * 72

export const PRESETS = [
  { id: 'livro', name: 'Livro 14 × 21 cm', desc: 'Para gráfica e impressão sob demanda', size: [cm(14), cm(21)], margins: [cm(2), cm(2), cm(1.8), cm(2.2)], font: 'Crimson', fontSize: 11.5, line: 1.3, indent: 16, justify: true, chapterBreak: true },
  { id: 'bolso', name: 'Livro de bolso 11 × 18 cm', desc: 'Formato compacto', size: [cm(11), cm(18)], margins: [cm(1.5), cm(1.6), cm(1.4), cm(1.8)], font: 'Crimson', fontSize: 10.5, line: 1.25, indent: 14, justify: true, chapterBreak: true },
  { id: 'manuscrito', name: 'Manuscrito para editora', desc: 'A4, fonte 12, espaço duplo, sem justificar', size: 'A4', margins: [72, 72, 72, 72], font: 'Crimson', fontSize: 12.5, line: 2, indent: 36, justify: false, chapterBreak: true, runningHead: true },
  { id: 'revisao', name: 'Leitura e revisão', desc: 'A4 com margem larga para anotar, marcações visíveis', size: 'A4', margins: [60, 60, 190, 60], font: 'Roboto', fontSize: 11, line: 1.5, indent: 0, justify: false, chapterBreak: false, showTags: true },
]

const TAG_BG = { ideia: '#FEF3C7', provisorio: '#ECEAE4', revisar: '#FDE2E1', pesquisar: '#E0F2EE' }

let pdfMakeP = null
async function loadPdfMake() {
  if (!pdfMakeP) pdfMakeP = (async () => {
    const pm = (await import('pdfmake/build/pdfmake')).default
    const fonts = await import('pdfmake/build/vfs_fonts')
    const vfs = fonts.default?.pdfMake?.vfs || fonts.default?.vfs || fonts.default || fonts.vfs
    const all = { ...vfs }
    const files = ['Regular', 'Bold', 'Italic', 'BoldItalic']
    await Promise.all(files.map(async (f) => {
      const r = await fetch(`./fonts/CrimsonText-${f}.ttf`)
      const buf = new Uint8Array(await r.arrayBuffer())
      let s = ''; for (let i = 0; i < buf.length; i += 0x8000) s += String.fromCharCode.apply(null, buf.subarray(i, i + 0x8000))
      all[`Crimson-${f}.ttf`] = btoa(s)
    }))
    if (typeof pm.addVirtualFileSystem === 'function') pm.addVirtualFileSystem(all)
    else pm.vfs = { ...(pm.vfs || {}), ...all }
    pm.fonts = {
      Roboto: { normal: 'Roboto-Regular.ttf', bold: 'Roboto-Medium.ttf', italics: 'Roboto-Italic.ttf', bolditalics: 'Roboto-MediumItalic.ttf' },
      Crimson: { normal: 'Crimson-Regular.ttf', bold: 'Crimson-Bold.ttf', italics: 'Crimson-Italic.ttf', bolditalics: 'Crimson-BoldItalic.ttf' },
    }
    return pm
  })()
  return pdfMakeP
}


// Converte o conteúdo do editor (JSON) em blocos do PDF
function inlineRuns(nodes, opt, H) {
  const runs = []
  for (const n of nodes || []) {
    if (n.type === 'hardBreak') { runs.push({ text: '\n' }); continue }
    if (n.type !== 'text') continue
    let text = n.text
    const r = {}
    for (const m of n.marks || []) {
      if (m.type === 'bold') r.bold = true
      if (m.type === 'italic') r.italics = true
      if (m.type === 'underline') r.decoration = 'underline'
      if (m.type === 'strike') r.decoration = 'lineThrough'
      if (m.type === 'tag' && opt.showTags) { r.background = TAG_BG[m.attrs.kind] || '#eee' }
    }
    if (H) text = H(text, { minWordLength: 6 })
    runs.push({ text, ...r })
  }
  return runs.length ? runs : [{ text: ' ' }]
}

function blocks(doc, p, opt, H) {
  const out = []
  const base = { alignment: p.justify ? 'justify' : 'left', lineHeight: p.line, margin: [0, 0, 0, p.line > 1.6 ? 0 : 2] }
  let first = true
  for (const n of doc.content || []) {
    if (n.type === 'paragraph') {
      const e = n.attrs?.estilo
      const r = n.attrs?.recuo
      const node = { text: inlineRuns(n.content, opt, H), ...base, leadingIndent: r === false || e === 'sem-recuo' || e === 'centro' ? 0 : r === true || e === 'dialogo' ? Math.max(p.indent, 18) : first ? 0 : p.indent }
      if (e === 'carta') Object.assign(node, { italics: true, margin: [24, 4, 24, 4], leadingIndent: 0 })
      if (e === 'epigrafe') Object.assign(node, { italics: true, alignment: 'right', fontSize: p.fontSize - 1, margin: [60, 0, 0, 12], leadingIndent: 0 })
      if (e === 'centro') node.alignment = 'center'
      out.push(node)
      first = false
    } else if (n.type === 'heading') {
      out.push({ text: inlineRuns(n.content, opt), bold: true, alignment: 'center', fontSize: p.fontSize + (n.attrs?.level === 2 ? 3 : 1.5), margin: [0, 14, 0, 10] })
      first = true
    } else if (n.type === 'blockquote') {
      out.push({ stack: blocks(n, { ...p, indent: 0 }, opt, H), italics: true, margin: [24, 4, 24, 8] })
    } else if (n.type === 'horizontalRule') {
      out.push({ text: '*   *   *', alignment: 'center', margin: [0, 10, 0, 10] }); first = true
    } else if (n.type === 'codeBlock') {
      out.push({ text: inlineRuns(n.content, opt, H), ...base, alignment: 'left' }); first = false
    } else if (n.type === 'bulletList' || n.type === 'orderedList') {
      const items = (n.content || []).map((li) => ({ stack: blocks(li, { ...p, indent: 0 }, opt, H) }))
      out.push({ [n.type === 'bulletList' ? 'ul' : 'ol']: items, margin: [0, 2, 0, 6] })
    }
  }
  return out
}

export async function buildPdf({ book, chapters, preset, opt }) {
  const pm = await loadPdfMake()
  const H = null
  const content = []
  if (opt.titlePage) {
    content.push({ text: book.title, fontSize: preset.fontSize * 2.2, bold: true, alignment: 'center', margin: [0, 160, 0, 12] })
    if (opt.author) content.push({ text: opt.author, fontSize: preset.fontSize * 1.2, alignment: 'center' })
  }
  if (opt.toc) content.push({ toc: { title: { text: 'Sumário', fontSize: preset.fontSize * 1.5, bold: true, margin: [0, 40, 0, 20] } }, pageBreak: opt.titlePage ? 'before' : undefined })
  chapters.forEach((ch, i) => {
    const needBreak = i > 0 || opt.titlePage || opt.toc
    if (preset.chapterBreak && opt.oddPage && needBreak) content.push({ text: ' ', id: 'fill' + i, oddFiller: true })
    content.push({
      text: ch.title, tocItem: !!opt.toc, fontSize: preset.fontSize * 1.7, bold: true, alignment: 'center',
      margin: [0, preset.chapterBreak ? 90 : 24, 0, 28],
      pageBreak: needBreak && (preset.chapterBreak || i === 0) ? 'before' : undefined, chapterTitle: true,
    })
    content.push(...blocks(ch.json, preset, opt, H))
    if (opt.showTags && ch.tagList?.length) {
      content.push({ text: 'Marcações deste capítulo', bold: true, fontSize: preset.fontSize - 1, margin: [0, 16, 0, 4] })
      content.push({ ul: ch.tagList.map((t) => ({ text: [{ text: tagLabel(t.kind) + ': ', bold: true }, t.text], fontSize: preset.fontSize - 1.5 })) })
    }
  })
  const def = {
    info: { title: book.title, author: opt.author || '' },
    pageSize: Array.isArray(preset.size) ? { width: preset.size[0], height: preset.size[1] } : preset.size,
    pageMargins: preset.margins,
    defaultStyle: { font: preset.font, fontSize: preset.fontSize, lineHeight: 1 },
    content,
    pageBreakBefore(node) {
      // Capítulo começando em página ímpar: insere página em branco quando preciso
      if (node.id && String(node.id).startsWith('fill')) return node.startPosition.pageNumber % 2 === 1
      return false
    },
    footer: (page, count) => (opt.titlePage && page === 1) ? null : { text: String(page), alignment: 'center', fontSize: preset.fontSize - 2.5, margin: [0, 18, 0, 0] },
    header: preset.runningHead ? (page) => (page === 1 && opt.titlePage ? null : { text: `${opt.author ? opt.author + ' / ' : ''}${book.title}`, alignment: 'right', fontSize: 9, margin: [0, 30, 72, 0] }) : undefined,
  }
  return new Promise((res, rej) => {
    const onErr = (ev) => { cleanup(); rej(ev.reason || ev.error || new Error('falha ao montar o PDF')) }
    const cleanup = () => { window.removeEventListener('unhandledrejection', onErr); window.removeEventListener('error', onErr); clearTimeout(t) }
    const t = setTimeout(() => { cleanup(); rej(new Error('demorou demais')) }, 90000)
    window.addEventListener('unhandledrejection', onErr); window.addEventListener('error', onErr)
    try {
      const r = pm.createPdf(def).getBlob((b) => { cleanup(); res(b) })
      if (r && typeof r.then === 'function') r.then((b) => { if (b) { cleanup(); res(b) } }, onErr)
    } catch (e) { cleanup(); rej(e) }
  })
}
