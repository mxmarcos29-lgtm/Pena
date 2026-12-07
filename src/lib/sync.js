// Sincronização na nuvem.
// Dentro do Claude (artifact) usa o banco do Claude; nos apps de PC e celular usa o Firebase da sua conta.
// Formato: um registro por documento com o estado Yjs completo. Como o Yjs mescla estados,
// a ordem das gravações não importa e edições offline em aparelhos diferentes se juntam.
import * as Y from 'yjs'
import { isClaude } from './platform.js'

const listeners = new Set()
const DEBUG = (() => { try { return localStorage.getItem('escrita.debug') === '1' } catch { return false } })()
const log = (...a) => { if (DEBUG) console.log('sync', ...a) }
const state = { mode: 'iniciando', account: null, pending: 0, lastSync: null, error: null, online: typeof navigator === 'undefined' ? true : navigator.onLine }
function emit() { for (const l of listeners) l({ ...state }) }

const toB64 = (u8) => { let s = ''; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000)); return btoa(s) }
const fromB64 = (b) => { const s = atob(b); const u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return u }

function readSnap(s) {
  if (!s) return null
  if (typeof s.exists === 'function' && !s.exists()) return null
  if (s.exists === false) return null
  const d = typeof s.data === 'function' ? s.data() : (s.data !== undefined ? s.data : s)
  return d && typeof d === 'object' ? d : null
}

class Cloud {
  constructor() {
    this.col = null
    this.known = new Map() // todos os documentos abertos: nome -> ydoc
    this.docs = new Map() // os ligados à nuvem: nome -> { ydoc, dirty, timer, lastPushed }
    this.init()
    if (typeof window !== 'undefined') {
      window.addEventListener('online', () => { state.online = true; emit(); this.flushAll() })
      window.addEventListener('offline', () => { state.online = false; emit() })
      document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') this.flushAll(true) })
      window.addEventListener('pagehide', () => this.flushAll(true))
    }
  }

  async init() {
    // 1) Dentro do Claude: banco do Claude
    if (isClaude) {
      try {
        const c = window.claude
        const timeout = new Promise((r) => setTimeout(() => r(null), 10000))
        const db = await Promise.race([c.use('db'), timeout])
        const user = await Promise.race([c.use('user'), timeout])
        const id = db && user ? await user.id() : null
        if (id) { this.start(db.collection('data/users/' + id), null); return }
      } catch {}
      this.stop('local'); return
    }
    // 2) Apps de PC/celular e navegador: Firebase, se configurado
    try {
      const fb = await import('./firebase.js')
      if (fb.configured) {
        this.fb = fb
        fb.onUser((u) => (u ? this.start(fb.collectionFor(u.uid), u.email) : this.stop('sem-login')))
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
  }

  // Desliga a nuvem (sem login, ou fora do ar); os textos continuam salvos no aparelho
  stop(mode) {
    for (const e of this.docs.values()) { clearTimeout(e.timer); try { e.unsub?.() } catch {} }
    this.docs.clear()
    this.col = null
    state.pending = 0
    if (mode) { state.mode = mode; state.account = null; emit() }
  }

  // Cada documento aberto no app passa por aqui uma vez
  attach(name, ydoc) {
    if (this.known.has(name)) return
    this.known.set(name, ydoc)
    ydoc.on('update', (u, origin) => { if (origin !== 'cloud' && this.docs.has(name)) this.schedule(name) })
    if (this.col) this.attachRemote(name, ydoc)
  }

  attachRemote(name, ydoc) {
    if (!this.col || this.docs.has(name)) return
    const entry = { ydoc, dirty: false, timer: null, lastPushed: null, ref: this.col.doc(name.replace(/[^A-Za-z0-9_-]/g, '_')) }
    this.docs.set(name, entry)
    const applyRemote = (snap) => {
      const d = readSnap(snap)
      log('snap', name, d && d.u && d.u.length, d && d.u === entry.lastPushed)
      if (d && d.u && d.u !== entry.lastPushed) {
        let remote
        try { remote = fromB64(d.u); Y.applyUpdate(ydoc, remote, 'cloud') } catch (e) { console.warn('sync', name, e); return }
        // Se o aparelho tem algo que a nuvem ainda não tem, devolve o estado mesclado
        const rsv = Y.decodeStateVector(Y.encodeStateVectorFromUpdate(remote))
        const lsv = Y.decodeStateVector(Y.encodeStateVector(ydoc))
        for (const [client, clock] of lsv) if ((rsv.get(client) || 0) < clock) { log('local ahead', name); this.schedule(name, 800); break }
      }
    }
    // Primeiro baixa o que está na nuvem e mescla; depois sobe o que for só deste aparelho.
    entry.ref.get().then((s) => { applyRemote(s); if (!readSnap(s)) this.schedule(name, 500); state.lastSync = Date.now(); emit() })
      .catch((e) => { state.error = String(e && e.message || e); emit() })
    try { if (typeof entry.ref.onSnapshot === 'function') entry.unsub = entry.ref.onSnapshot(applyRemote) } catch {}
  }

  schedule(name, ms = 2500) {
    const e = this.docs.get(name)
    if (!e) return
    if (!e.dirty) { e.dirty = true; e.dirtySince = Date.now(); state.pending++; emit() }
    // enquanto você escreve sem parar, envia pelo menos a cada 20 s
    if (Date.now() - (e.dirtySince || Date.now()) > 20000) ms = 0
    clearTimeout(e.timer)
    e.timer = setTimeout(() => { log("timer", name); this.push(name) }, ms)
  }

  async push(name) {
    const e = this.docs.get(name)
    log('push', name, e && e.dirty, navigator.onLine)
    if (!e || !e.dirty || this.docs.get(name) !== e) return
    if (!navigator.onLine) return // tenta de novo quando a internet voltar
    if (e.busy) { this.schedule(name, 1000); return }
    e.busy = true
    const u = toB64(Y.encodeStateAsUpdate(e.ydoc))
    try {
      if (u !== e.lastPushed) await e.ref.set({ u, t: Date.now(), v: 1 })
      e.lastPushed = u
      e.dirty = false; e.dirtySince = null; state.pending = Math.max(0, state.pending - 1)
      state.lastSync = Date.now(); state.error = null
    } catch (err) {
      state.error = String(err && err.message || err)
      clearTimeout(e.timer); e.timer = setTimeout(() => this.push(name), 15000)
    } finally { e.busy = false; emit() }
  }

  flushAll() { for (const name of this.docs.keys()) { const e = this.docs.get(name); if (e.dirty) { clearTimeout(e.timer); this.push(name) } } }
}

export const cloud = new Cloud()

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
