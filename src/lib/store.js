// Armazenamento local-first.
// Cada coisa (o "espaço de trabalho" com livros/capítulos/personagens e cada capítulo) é um Y.Doc.
// Y.Doc salva no aparelho (IndexedDB) e sincroniza na nuvem; edições feitas offline em dois aparelhos se mesclam.
import * as Y from 'yjs'
import { IndexeddbPersistence } from 'y-indexeddb'
import { useEffect, useState, useSyncExternalStore } from 'react'
import { cloud } from './sync.js'

export const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4)

export const deviceId = (() => {
  try {
    let d = localStorage.getItem('escrita.device')
    if (!d) { d = uid(); localStorage.setItem('escrita.device', d) }
    return d
  } catch { return 'dev-' + uid() }
})()

// ---------- canal entre abas do mesmo navegador ----------
let bc = null
try { bc = new BroadcastChannel('escrita-sync') } catch { /* sem suporte */ }
const openDocs = new Map() // nome -> { ydoc, persistence, ready }

if (bc) {
  bc.onmessage = (e) => {
    const { name, update } = e.data || {}
    const entry = openDocs.get(name)
    if (entry && update) Y.applyUpdate(entry.ydoc, new Uint8Array(update), 'bc')
  }
}

// Abre (ou reaproveita) um documento: carrega do aparelho, depois liga a nuvem.
export function openDoc(name) {
  if (openDocs.has(name)) return openDocs.get(name)
  const ydoc = new Y.Doc()
  let persistence = null
  try { persistence = new IndexeddbPersistence('escrita:' + name, ydoc) } catch { persistence = null }
  const ready = new Promise((resolve) => {
    if (!persistence) return resolve()
    let done = false
    const finish = () => { if (!done) { done = true; resolve() } }
    persistence.whenSynced.then(finish).catch(finish)
    setTimeout(finish, 4000) // IndexedDB bloqueado: segue só na memória
  })
  ydoc.on('update', (update, origin) => {
    if (origin !== 'bc' && bc) { try { bc.postMessage({ name, update }) } catch {} }
  })
  const entry = { name, ydoc, persistence, ready }
  openDocs.set(name, entry)
  ready.then(() => cloud.attach(name, ydoc))
  return entry
}

// ---------- espaço de trabalho ----------
const ws = openDoc('ws')
export const wsDoc = ws.ydoc
export const wsReady = ws.ready
export const maps = {
  books: wsDoc.getMap('books'),
  chapters: wsDoc.getMap('chapters'),
  characters: wsDoc.getMap('characters'),
  history: wsDoc.getMap('history'),
  settings: wsDoc.getMap('settings'),
  keywords: wsDoc.getMap('keywords'),
}

// Hook: lê um Y.Map como objeto simples e re-renderiza quando muda.
const cache = new WeakMap()
function snapshotOf(map) {
  let c = cache.get(map)
  if (!c) { c = { v: map.toJSON() }; cache.set(map, c); map.observe(() => { c.v = map.toJSON() }) }
  return c.v
}
export function useMap(map) {
  return useSyncExternalStore(
    (cb) => { snapshotOf(map); map.observe(cb); return () => map.unobserve(cb) },
    () => snapshotOf(map),
  )
}

export function putItem(map, id, patch) {
  const cur = map.get(id) || {}
  map.set(id, { ...cur, ...patch, id, updatedAt: Date.now() })
}
export const getItem = (map, id) => map.get(id)

// ---------- ações ----------
const COVERS = ['#1E2A4A', '#B4532A', '#1F5E50', '#5B3A6E', '#7A6A2E', '#2F4858', '#8C2F39']

export function createBook({ title, kind = 'livro', id: fixedId, chapterId }) {
  const id = fixedId || uid()
  const n = Object.keys(maps.books.toJSON()).length
  wsDoc.transact(() => {
    putItem(maps.books, id, { title: title || 'Sem título', kind, color: COVERS[n % COVERS.length], createdAt: Date.now(), archived: false })
    createChapter(id, kind === 'livro' ? 'Capítulo 1' : 'Nota 1', chapterId)
  })
  return id
}

export function chaptersOf(chapters, bookId) {
  return Object.values(chapters).filter((c) => c.bookId === bookId && !c.deleted).sort((a, b) => a.order - b.order)
}

export function createChapter(bookId, title, fixedId) {
  const id = fixedId || uid()
  const list = chaptersOf(maps.chapters.toJSON(), bookId)
  const order = list.length ? list[list.length - 1].order + 1 : 1
  putItem(maps.chapters, id, { bookId, title: title || `Capítulo ${list.length + 1}`, order, status: 'rascunho', words: 0, chars: 0, tags: {}, mentions: {}, createdAt: Date.now() })
  return id
}

export function moveChapter(bookId, id, dir) {
  const list = chaptersOf(maps.chapters.toJSON(), bookId)
  const i = list.findIndex((c) => c.id === id)
  const j = i + dir
  if (i < 0 || j < 0 || j >= list.length) return
  wsDoc.transact(() => {
    putItem(maps.chapters, list[i].id, { order: list[j].order })
    putItem(maps.chapters, list[j].id, { order: list[i].order })
  })
}

export function createCharacter(bookId, name) {
  const id = uid()
  putItem(maps.characters, id, { bookId, name: name || 'Novo personagem', aliases: '', role: '', age: '', occupation: '', appearance: '', relations: '', goal: '', notes: '', createdAt: Date.now() })
  return id
}

export function setSetting(key, value) { maps.settings.set(key, value) }

// Palavras-chave coloridas (como no Ulysses): valem para capítulos e notas
export const KW_COLORS = ['#3346C9', '#B4532A', '#1F6B52', '#8A3B0B', '#7A3E8C', '#9F1D1D', '#2F6F8F', '#6B6862']
export function createKeyword(name) {
  const existing = Object.values(maps.keywords.toJSON()).find((k) => k.name.toLowerCase() === name.toLowerCase())
  if (existing) return existing.id
  const id = uid()
  const n = maps.keywords.size
  putItem(maps.keywords, id, { name, color: KW_COLORS[n % KW_COLORS.length] })
  return id
}
export function toggleChapterKeyword(chapterId, kwId) {
  const c = maps.chapters.get(chapterId)
  if (!c) return
  const list = c.keywords || []
  putItem(maps.chapters, chapterId, { keywords: list.includes(kwId) ? list.filter((k) => k !== kwId) : [...list, kwId] })
}

// Inserir um capítulo logo depois de outro (para "dividir")
export function createChapterAfter(bookId, afterId, title) {
  const list = chaptersOf(maps.chapters.toJSON(), bookId)
  const i = list.findIndex((c) => c.id === afterId)
  const cur = list[i], next = list[i + 1]
  const order = next ? (cur.order + next.order) / 2 : cur.order + 1
  const id = uid()
  putItem(maps.chapters, id, { bookId, title, order, status: 'rascunho', words: 0, chars: 0, tags: {}, mentions: {}, createdAt: Date.now() })
  return id
}

// Registro do histórico: palavras escritas e tempo, por dia e por aparelho (assim dois aparelhos não se sobrescrevem).
export function today() {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}
export function logWriting({ words = 0, seconds = 0, bookId }) {
  if (!words && !seconds) return
  const date = today()
  const key = `${date}|${deviceId}`
  const cur = maps.history.get(key) || { date, words: 0, seconds: 0, books: {}, hours: {} }
  const books = { ...(cur.books || {}) }
  if (bookId && words) books[bookId] = (books[bookId] || 0) + words
  const hours = { ...(cur.hours || {}) }
  const h = new Date().getHours()
  if (words) hours[h] = (hours[h] || 0) + words
  maps.history.set(key, { ...cur, words: cur.words + words, seconds: cur.seconds + seconds, books, hours })
}

// Soma o histórico de todos os aparelhos por dia.
export function historyByDay(history) {
  const days = {}
  for (const h of Object.values(history)) {
    const d = (days[h.date] ||= { date: h.date, words: 0, seconds: 0, hours: {} })
    d.words += h.words || 0
    d.seconds += h.seconds || 0
    for (const [k, v] of Object.entries(h.hours || {})) d.hours[k] = (d.hours[k] || 0) + v
  }
  return days
}

// Preferências só deste aparelho (tema, painéis).
export function useLocal(key, initial) {
  const [v, setV] = useState(() => {
    try { const s = localStorage.getItem('escrita.' + key); return s == null ? initial : JSON.parse(s) } catch { return initial }
  })
  useEffect(() => { try { localStorage.setItem('escrita.' + key, JSON.stringify(v)) } catch {} }, [key, v])
  return [v, setV]
}

export { Y }
