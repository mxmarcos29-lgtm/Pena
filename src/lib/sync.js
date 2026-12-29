// Sincronização na nuvem.
// Dentro do Claude (artifact) usa o banco do Claude; nos apps de PC e celular usa o Firebase da sua conta.
//
// Regras que protegem o texto:
// 1. Nunca envia sem antes confirmar o que está na nuvem e juntar com o que há aqui (Yjs mescla).
// 2. O que foi digitado durante um envio continua marcado como pendente.
// 3. Registro grande demais para a nuvem é dividido em partes; as partes novas só valem quando todas chegaram.
// 4. O que ficou pendente é lembrado entre uma abertura e outra do app, mesmo sem reabrir o capítulo.
import * as Y from 'yjs'
import { isClaude } from './platform.js'
import { spaceKey, claimSpace } from './space.js'

const listeners = new Set()
const DEBUG = (() => { try { return localStorage.getItem('escrita.debug') === '1' } catch { return false } })()
const log = (...a) => { if (DEBUG) console.log('sync', ...a) }
const state = { mode: 'iniciando', account: null, pending: 0, downloading: 0, lastSync: null, error: null, online: typeof navigator === 'undefined' ? true : navigator.onLine }
function emit() { for (const l of [...listeners]) l({ ...state }) }

const toB64 = (u8) => { let s = ''; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000)); return btoa(s) }
const fromB64 = (b) => { const s = atob(b); const u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return u }
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const msgOf = (e) => String((e && (e.message || e.code)) || e)

// Tamanho máximo de cada parte em base64 (o banco do Claude aceita 256 KB por registro; o Firestore, 1 MB)
const PART = 180000
const LIVE = 6 // quantos capítulos ficam com escuta ao vivo (o banco do Claude aceita 64 no total)
const safe = (name) => name.replace(/[^A-Za-z0-9_-]/g, '_')

function readSnap(s) {
  if (!s) return { found: false, sure: false }
  const exists = typeof s.exists === 'function' ? s.exists() : s.exists !== false
  const sure = !(s.metadata && s.metadata.fromCache)
  if (!exists) return { found: false, sure }
  const d = typeof s.data === 'function' ? s.data() : s.data
  return d && typeof d === 'object' ? { found: true, sure, d } : { found: false, sure }
}

// Lembra, entre aberturas do app, quais documentos têm mudanças que ainda não subiram
const pendingStore = {
  key: spaceKey('pendentes'),
  get() { try { return new Set(JSON.parse(localStorage.getItem(this.key) || '[]')) } catch { return new Set() } },
  set(name, on) { try { const s = this.get(); if (s.has(name) === on) return; on ? s.add(name) : s.delete(name); localStorage.setItem(this.key, JSON.stringify([...s])) } catch {} },
}

const sameState = (a, b) => Y.equalSnapshots(Y.snapshot(a), Y.snapshot(b))

class Cloud {
  constructor() {
    this.col = null
    this.known = new Map() // todos os documentos abertos: nome -> ydoc
    this.docs = new Map() // os ligados à nuvem: nome -> estado de cada um
    this.busy = 0; this.queue = []
    this.live = [] // os que têm escuta ao vivo (mais recentes primeiro)
    this.init()
    if (typeof window !== 'undefined') {
      window.addEventListener('online', () => { state.online = true; state.error = null; emit(); this.resume() })
      window.addEventListener('offline', () => { state.online = false; emit() })
      document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') this.flushAll() })
      window.addEventListener('pagehide', () => this.flushAll())
    }
  }

  async init() {
    // 1) Dentro do Claude: banco do Claude (pode demorar mais de um minuto para responder)
    if (isClaude) {
      const slow = setTimeout(() => { if (state.mode === 'iniciando') { state.mode = 'local'; emit() } }, 10000)
      try {
        const c = window.claude
        const [db, user] = await Promise.all([c.use('db'), c.use('user')])
        const id = db && user ? await user.id() : null
        clearTimeout(slow)
        if (id) { this.start(db.collection('data/users/' + id), null); return }
      } catch (e) { log('claude', msgOf(e)) }
      clearTimeout(slow); this.stop('local'); return
    }
    // 2) Apps de PC/celular e navegador: Firebase, se configurado
    try {
      const fb = await import('./firebase.js')
      if (fb.configured) {
        this.fb = fb
        fb.onUser((u) => { if (!u) return this.stop('sem-login'); if (claimSpace(u.uid)) this.start(fb.collectionFor(u.uid), u.email) })
        return
      }
    } catch (e) { console.warn('firebase', e) }
    this.stop('local')
  }

  // Liga a nuvem e conecta todos os documentos já abertos
  start(col, account) {
    this.stop(null)
    this.col = col
    state.mode = 'nuvem'; state.account = account; state.error = null
    emit()
    for (const [name, ydoc] of this.known) this.attachRemote(name, ydoc)
    this.onStart?.()
  }

  // Desliga a nuvem (sem login, ou fora do ar); os textos continuam salvos no aparelho
  stop(mode) {
    for (const e of this.docs.values()) { e.off = true; clearTimeout(e.timer); clearTimeout(e.retry); try { e.unsub?.() } catch {} }
    this.docs.clear(); this.live = []
    this.col = null
    state.pending = 0; state.lastSync = null
    if (mode) { state.mode = mode; state.account = null; emit() }
  }

  // Cada documento aberto no app passa por aqui uma vez
  attach(name, ydoc) {
    if (this.known.has(name)) return
    this.known.set(name, ydoc)
    ydoc.on('update', (u, origin) => {
      // o que veio da nuvem, de outra aba ou da leitura do aparelho não é mudança nova
      if (origin === 'cloud' || origin === 'bc' || origin?.constructor?.name === 'IndexeddbPersistence' || origin?._isPersist) return
      pendingStore.set(name, true)
      const e = this.docs.get(name)
      if (e) { e.rev++; this.schedule(name) }
    })
    if (this.col) this.attachRemote(name, ydoc)
  }

  attachRemote(name, ydoc) {
    if (!this.col || this.docs.has(name)) return
    const e = { name, ydoc, rev: 0, dirty: false, timer: null, retry: null, busy: null, confirmed: false, main: null, ref: this.col.doc(safe(name)) }
    this.docs.set(name, e)
    if (pendingStore.get().has(name)) this.markDirty(e)
    if (name === 'ws') this.listen(e)
    e.first = this.sync(name).catch(() => {})
  }

  markDirty(e) { if (!e.dirty) { e.dirty = true; e.dirtySince = Date.now(); state.pending++; emit() } }
  markClean(e) { pendingStore.set(e.name, false); if (e.dirty) { e.dirty = false; e.dirtySince = null; state.pending = Math.max(0, state.pending - 1) } }

  // Escuta ao vivo (só o índice e os últimos capítulos abertos)
  listen(e) {
    if (e.unsub || typeof e.ref.onSnapshot !== 'function') return
    try {
      e.unsub = e.ref.onSnapshot((snap) => {
        const r = readSnap(snap)
        if (e.off || !r.found) return
        if (e.main && r.d.t === e.main.t && r.d.id === e.main.id) return // é o que já temos
        this.sync(e.name).catch(() => {})
      }, (err) => { log('escuta', e.name, msgOf(err)); e.unsub = null })
    } catch (err) { log('escuta', msgOf(err)) }
  }

  // Avisa que este capítulo está aberto na tela: baixa agora e passa a escutar ao vivo
  focus(name) {
    const e = this.docs.get(name)
    if (!e) return
    this.live = [name, ...this.live.filter((n) => n !== name)]
    for (const old of this.live.splice(LIVE)) { const o = this.docs.get(old); try { o?.unsub?.() } catch {} if (o) o.unsub = null }
    this.listen(e)
    this.sync(name).catch(() => {})
  }

  // Lê o registro da nuvem, juntando as partes se for grande. { sure, bytes|null, main|null }
  async read(e) {
    for (let tries = 0; ; tries++) {
      const r = readSnap(await e.ref.get())
      if (!r.found) return { sure: r.sure, bytes: null, main: null }
      const d = r.d
      if (d.u) return { sure: true, bytes: fromB64(d.u), main: d }
      if (d.parts) {
        const ps = await Promise.all(Array.from({ length: d.parts }, (_, i) => this.col.doc(`${safe(e.name)}__${d.slot}${i}`).get().then(readSnap)))
        if (ps.every((p) => p.found && p.d.id === d.id)) return { sure: true, bytes: fromB64(ps.map((p) => p.d.u).join('')), main: d }
      }
      // outro aparelho está gravando agora: espera um pouco e lê de novo
      if (tries >= 4) throw new Error('registro incompleto na nuvem')
      await sleep(700 * (tries + 1))
    }
  }

  // Baixa, junta e, se este aparelho tiver algo a mais, envia. Uma execução por vez para cada documento.
  sync(name) {
    const e = this.docs.get(name)
    if (!e) return Promise.reject(new Error('sem nuvem'))
    if (e.busy) { e.again = true; return e.busy }
    clearTimeout(e.timer); clearTimeout(e.retry)
    e.busy = this.run(e).finally(() => { e.busy = null; if (e.again && !e.off) { e.again = false; if (navigator.onLine) this.sync(name).catch(() => {}) } })
    return e.busy
  }

  // No máximo 4 documentos conversando com a nuvem ao mesmo tempo
  async slot() { if (this.busy < 4) { this.busy++; return } await new Promise((r) => this.queue.push(r)) }
  free() { const n = this.queue.shift(); if (n) n(); else this.busy-- }

  async run(e) {
    if (!navigator.onLine) throw new Error('sem internet')
    await this.slot()
    try {
      for (let i = 0; i < 4; i++) {
        const r = await this.read(e)
        if (e.off) return
        if (!r.bytes && !r.sure) throw new Error('a nuvem ainda não respondeu')
        const remote = new Y.Doc()
        if (r.bytes) { Y.applyUpdate(remote, r.bytes); Y.applyUpdate(e.ydoc, r.bytes, 'cloud') }
        e.main = r.main; e.confirmed = true
        const rev = e.rev
        const empty = e.ydoc.store.clients.size === 0
        if (empty || sameState(remote, e.ydoc)) { if (e.rev === rev) this.markClean(e); remote.destroy(); break }
        remote.destroy()
        this.markDirty(e)
        const sent = await this.write(e, Y.encodeStateAsUpdate(e.ydoc), r.main)
        if (e.off) return
        if (!sent) continue // alguém gravou no meio: lê e junta de novo
        if (e.rev === rev) { this.markClean(e); break }
        this.schedule(e.name); break // digitou durante o envio: vai no próximo
      }
      state.lastSync = Date.now(); state.error = null; e.fails = 0; emit()
    } catch (err) {
      if (e.off) return
      log('falhou', e.name, msgOf(err))
      e.fails = (e.fails || 0) + 1
      if (navigator.onLine) {
        state.error = msgOf(err)
        clearTimeout(e.retry)
        e.retry = setTimeout(() => this.sync(e.name).catch(() => {}), Math.min(120000, 4000 * 2 ** Math.min(5, e.fails - 1)))
      }
      emit()
      throw err
    } finally { this.free() }
  }

  async write(e, bytes, prev) {
    const id = Math.random().toString(36).slice(2, 10), t = Date.now()
    const u = toB64(bytes)
    let main
    if (u.length <= PART) main = { u, t, id, v: 1 }
    else {
      // grava as partes no espaço que não está em uso; só depois aponta o registro principal para elas
      const slot = prev?.slot === 'a' ? 'b' : 'a'
      const n = Math.ceil(u.length / PART)
      for (let i = 0; i < n; i++) await this.col.doc(`${safe(e.name)}__${slot}${i}`).set({ u: u.slice(i * PART, (i + 1) * PART), id, t })
      main = { parts: n, slot, t, id, v: 2 }
    }
    if (e.ref.swap) { if (!(await e.ref.swap(prev, main))) return false } else await e.ref.set(main)
    e.main = main
    return true
  }

  schedule(name, ms) {
    const e = this.docs.get(name)
    if (!e) return
    this.markDirty(e)
    if (!navigator.onLine) return // a volta da internet retoma
    if (ms == null) ms = e.main?.parts ? 6000 : 2500 // textos longos: envios menos frequentes
    // enquanto você escreve sem parar, envia pelo menos a cada 20 s
    if (Date.now() - e.dirtySince > 20000 && !e.fails) ms = Math.min(ms, 300)
    clearTimeout(e.timer)
    e.timer = setTimeout(() => this.sync(name).catch(() => {}), ms)
  }

  resume() { for (const [name, e] of this.docs) if (e.dirty || !e.confirmed || e.unsub) { e.fails = 0; this.sync(name).catch(() => {}) } this.onResume?.() }
  flushAll() { for (const [name, e] of this.docs) if (e.dirty && navigator.onLine) this.sync(name).catch(() => {}) }

  // Espera (até ms) o documento ser confirmado com a nuvem. true = confirmado
  async confirmed(name, ms = 12000) {
    const e = this.docs.get(name)
    if (!e) return false
    if (e.confirmed) return true
    await Promise.race([this.sync(name).catch(() => {}), sleep(ms)])
    return e.confirmed
  }
  isConfirmed(name) { return !!this.docs.get(name)?.confirmed }
}

export const cloud = new Cloud()
export const pendingDocs = () => [...pendingStore.get()]
export function setDownloading(n) { if (state.downloading !== n) { state.downloading = n; emit() } }

// Conta (apps de PC e celular)
export const account = {
  available: () => !!cloud.fb,
  signIn: (e, p) => cloud.fb.signIn(e, p),
  signUp: (e, p) => cloud.fb.signUp(e, p),
  reset: (e) => cloud.fb.resetPassword(e),
  signOut: () => cloud.fb.signOut(),
}
export function onSyncState(cb) { listeners.add(cb); cb({ ...state }); return () => listeners.delete(cb) }
export { toB64, fromB64 }
