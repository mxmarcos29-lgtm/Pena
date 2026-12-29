import { yDocToProsemirrorJSON, prosemirrorJSONToYDoc } from 'y-prosemirror'
import * as Y from 'yjs'
import { openDoc, uid, maps, putItem, createChapterAfter } from './store.js'
import { toB64, fromB64, cloud } from './sync.js'
import { countWords } from './text.js'

export const chapterDoc = (id) => openDoc('c:' + id)
const versionDoc = (id) => openDoc('v:' + id)
// para o backup: versões de um capítulo, já com o que houver na nuvem
export async function versionDocFor(id) { const d = versionDoc(id); await d.ready; if (cloud.col && navigator.onLine) await cloud.confirmed('v:' + id, 5000); return d.ydoc }

const isBlank = (d) => d.ydoc.getXmlFragment('default').length === 0

// Garante que o texto do capítulo está neste aparelho. Se a lista diz que ele tem palavras e aqui está
// vazio, busca na nuvem; se não der, avisa em vez de seguir com um capítulo em branco.
export async function ensureChapter(id) {
  const d = chapterDoc(id)
  await d.ready
  const c = maps.chapters.get(id)
  if (isBlank(d) && (c?.words || 0) > 0) {
    await cloud.confirmed('c:' + id)
    if (isBlank(d)) throw new Error(`o capítulo “${c.title}” ainda não foi baixado neste aparelho. Conecte à internet e tente de novo`)
  }
  return d
}
export const isMissing = (id) => isBlank(chapterDoc(id)) && (maps.chapters.get(id)?.words || 0) > 0 && !cloud.isConfirmed('c:' + id)

export async function chapterJSON(id) { return yDocToProsemirrorJSON((await ensureChapter(id)).ydoc, 'default') }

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
  d.ready.then(() => cloud.confirmed('v:' + chapterId))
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
  const doc = editor.state.doc
  const end = doc.content.size
  const cut = doc.slice(from, end)
  const text = doc.textBetween(from, end, ' ', ' ').replace(/\s+/g, ' ').trim()
  if (!text) return null
  // cursor no fim de um parágrafo: não leva um parágrafo vazio para o capítulo novo
  const content = (cut.content.toJSON() || []).filter((n, i) => i > 0 || n.type !== 'paragraph' || n.content?.length)
  await saveVersion(chapter.id, editor.getJSON(), { label: 'Antes de dividir', words: countWords(doc.textBetween(0, end, ' ', ' ')) })
  const id = createChapterAfter(chapter.bookId, chapter.id, title, { words: countWords(text), chars: text.length, preview: text.slice(0, 160) })
  const tmp = prosemirrorJSONToYDoc(editor.schema, { type: 'doc', content }, 'default')
  const d = chapterDoc(id)
  await d.ready
  Y.applyUpdate(d.ydoc, Y.encodeStateAsUpdate(tmp))
  editor.chain().setMeta('naoContar', true).deleteRange({ from, to: end }).run()
  return id
}

// Junta o capítulo seguinte no fim deste e manda o seguinte para a lixeira
export async function glueNext(editor, chapter, next) {
  const json = await chapterJSON(next.id) // falha (sem mexer em nada) se o próximo não estiver no aparelho
  const content = (json.content || []).filter((n) => n.content || n.type === 'horizontalRule')
  const doc = editor.state.doc
  await saveVersion(chapter.id, editor.getJSON(), { label: 'Antes de juntar', words: countWords(doc.textBetween(0, doc.content.size, ' ', ' ')) })
  if (content.length) editor.chain().focus().setMeta('naoContar', true).insertContentAt(editor.state.doc.content.size, content).run()
  putItem(maps.chapters, next.id, { deleted: true })
}

// Texto puro de um capítulo, com a posição de cada parágrafo (para a busca)
export async function chapterBlocks(id) {
  const d = chapterDoc(id)
  await d.ready
  const json = yDocToProsemirrorJSON(d.ydoc, 'default')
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
