import { yDocToProsemirrorJSON, prosemirrorJSONToYDoc } from 'y-prosemirror'
import * as Y from 'yjs'
import { openDoc, uid, maps, putItem, createChapterAfter } from './store.js'
import { toB64, fromB64 } from './sync.js'

export const chapterDoc = (id) => openDoc('c:' + id)
const versionDoc = (id) => openDoc('v:' + id)

export async function chapterJSON(id, { wait = true } = {}) {
  const d = chapterDoc(id)
  await d.ready
  // dá um tempo para a nuvem entregar o capítulo se ele nunca foi aberto neste aparelho
  if (wait && d.ydoc.getXmlFragment('default').length === 0 && (maps.chapters.get(id)?.words || 0) > 0) await new Promise((r) => setTimeout(r, 1200))
  return yDocToProsemirrorJSON(d.ydoc, 'default')
}

// ---------- versões ----------
async function pack(obj) {
  const json = JSON.stringify(obj)
  if (typeof CompressionStream === 'undefined') return { j: json }
  const s = new Blob([json]).stream().pipeThrough(new CompressionStream('gzip'))
  return { z: toB64(new Uint8Array(await new Response(s).arrayBuffer())) }
}
async function unpack(v) {
  if (v.j) return JSON.parse(v.j)
  const s = new Blob([fromB64(v.z)]).stream().pipeThrough(new DecompressionStream('gzip'))
  return JSON.parse(await new Response(s).text())
}

export function versionsOf(chapterId) {
  const d = versionDoc(chapterId)
  return { arr: d.ydoc.getArray('list'), ready: d.ready }
}

const MAX_AUTO = 15
export async function saveVersion(chapterId, json, { label = '', auto = false, words = 0 } = {}) {
  const { arr, ready } = versionsOf(chapterId)
  await ready
  const data = await pack(json)
  arr.doc.transact(() => {
    arr.push([{ id: uid(), ts: Date.now(), label, auto, words, ...data }])
    // guarda só as 15 automáticas mais novas; as salvas à mão ficam todas
    const autos = arr.toArray().map((v, i) => [v, i]).filter(([v]) => v.auto)
    const toDelete = autos.slice(0, Math.max(0, autos.length - MAX_AUTO)).map(([, i]) => i).sort((a, b) => b - a)
    for (const i of toDelete) arr.delete(i, 1)
  })
}
export const versionContent = unpack

// ---------- juntar e dividir capítulos ----------

// Divide no cursor: tudo a partir dele vira um capítulo novo logo depois deste
export async function splitChapter(editor, chapter, title) {
  const { from } = editor.state.selection
  const end = editor.state.doc.content.size
  const slice = editor.state.doc.slice(from, end)
  const content = slice.content.toJSON() || []
  if (!content.length) return null
  const id = createChapterAfter(chapter.bookId, chapter.id, title)
  const tmp = prosemirrorJSONToYDoc(editor.schema, { type: 'doc', content }, 'default')
  const d = chapterDoc(id)
  await d.ready
  Y.applyUpdate(d.ydoc, Y.encodeStateAsUpdate(tmp))
  await saveVersion(chapter.id, editor.getJSON(), { label: 'Antes de dividir' })
  editor.chain().focus().deleteRange({ from, to: end }).run()
  return id
}

// Junta o capítulo seguinte no fim deste e manda o seguinte para a lixeira
export async function glueNext(editor, chapter, next) {
  const json = await chapterJSON(next.id)
  const content = (json.content || []).filter((n) => n.content || n.type === 'horizontalRule')
  await saveVersion(chapter.id, editor.getJSON(), { label: 'Antes de juntar' })
  if (content.length) editor.chain().focus().insertContentAt(editor.state.doc.content.size, content).run()
  putItem(maps.chapters, next.id, { deleted: true })
}

// Texto puro de um capítulo, com a posição de cada parágrafo (para a busca)
export async function chapterBlocks(id) {
  const json = await chapterJSON(id, { wait: false })
  const out = []
  let pos = 0
  for (const n of json.content || []) {
    const text = (n.content || []).map((x) => x.text || (x.content || []).map((y) => y.text || (y.content || []).map((z) => z.text || '').join('')).join(' ')).join('')
    out.push({ pos: pos + 1, text })
    pos += nodeSize(n)
  }
  return out
}
function nodeSize(n) {
  if (n.type === 'text') return (n.text || '').length
  if (!n.content) return n.type === 'horizontalRule' || n.type === 'hardBreak' ? 1 : 2
  return 2 + n.content.reduce((s, c) => s + nodeSize(c), 0)
}
