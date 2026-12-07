// Sinônimos offline: base do LibreOffice (MyThes pt-BR, licença BSD) dividida por letra em /thes/<letra>.json.
// Cada arquivo baixado fica guardado no aparelho (IndexedDB) para funcionar sem internet.
const mem = {}

function idb() {
  return new Promise((res, rej) => {
    try {
      const r = indexedDB.open('escrita-cache', 1)
      r.onupgradeneeded = () => r.result.createObjectStore('thes')
      r.onsuccess = () => res(r.result)
      r.onerror = () => rej(r.error)
    } catch (e) { rej(e) }
  })
}
async function cacheGet(k) {
  try { const db = await idb(); return await new Promise((res) => { const q = db.transaction('thes').objectStore('thes').get(k); q.onsuccess = () => res(q.result); q.onerror = () => res(null) }) } catch { return null }
}
async function cachePut(k, v) {
  try { const db = await idb(); db.transaction('thes', 'readwrite').objectStore('thes').put(v, k) } catch {}
}

const letter = (w) => { const c = w.normalize('NFD')[0].toLowerCase(); return c >= 'a' && c <= 'z' ? c : '_' }

async function shard(l) {
  if (mem[l]) return mem[l]
  mem[l] = (async () => {
    const c = await cacheGet(l)
    if (c) return c
    const r = await fetch(`./thes/${l}.json`)
    if (!r.ok) throw new Error('sem arquivo')
    const j = await r.json()
    cachePut(l, j)
    return j
  })().catch((e) => { delete mem[l]; throw e })
  return mem[l]
}

// Formas flexionadas -> palavra do dicionário (heurística simples para o português)
function candidates(w) {
  const out = [w]
  const add = (s) => { if (s && s.length > 2 && !out.includes(s)) out.push(s) }
  const rules = [
    [/ões$/, 'ão'], [/ães$/, 'ão'], [/ais$/, 'al'], [/éis$/, 'el'], [/óis$/, 'ol'], [/is$/, 'il'], [/ns$/, 'm'], [/es$/, ''], [/s$/, ''],
    [/as$/, 'o'], [/a$/, 'o'], [/inha$/, 'a'], [/inho$/, 'o'], [/íssimo$/, 'o'], [/mente$/, ''],
    [/avam$/, 'ar'], [/ava$/, 'ar'], [/aram$/, 'ar'], [/ou$/, 'ar'], [/ei$/, 'ar'], [/ando$/, 'ar'], [/ado$/, 'ar'], [/ada$/, 'ar'], [/ados$/, 'ar'], [/adas$/, 'ar'], [/am$/, 'ar'], [/a$/, 'ar'], [/e$/, 'ar'], [/aria$/, 'ar'], [/arei$/, 'ar'], [/asse$/, 'ar'],
    [/iam$/, 'er'], [/ia$/, 'er'], [/eu$/, 'er'], [/eram$/, 'er'], [/endo$/, 'er'], [/ido$/, 'er'], [/ida$/, 'er'], [/em$/, 'er'], [/e$/, 'er'], [/esse$/, 'er'],
    [/iam$/, 'ir'], [/ia$/, 'ir'], [/iu$/, 'ir'], [/iram$/, 'ir'], [/indo$/, 'ir'], [/ido$/, 'ir'], [/ida$/, 'ir'], [/em$/, 'ir'], [/e$/, 'ir'], [/isse$/, 'ir'],
  ]
  for (const [re, rep] of rules) if (re.test(w)) add(w.replace(re, rep))
  for (const c of [...out]) if (/s$/.test(c)) add(c.slice(0, -1))
  return out
}

export async function lookup(raw) {
  const w = (raw || '').toLowerCase().trim()
  if (!w) return null
  for (const cand of candidates(w)) {
    const s = await shard(letter(cand))
    const heads = s.w[cand]
    if (!heads) continue
    const senses = []
    for (const h of heads) {
      const hs = await shard(letter(h))
      const syns = (hs.g[h] || []).filter((x) => x !== cand)
      if (syns.length) senses.push({ head: h, syns })
    }
    if (senses.length) return { word: w, base: cand, senses }
  }
  return { word: w, base: null, senses: [] }
}

// Mantém maiúscula inicial ao trocar a palavra
export function matchCase(orig, rep) {
  if (orig && orig[0] === orig[0].toUpperCase() && orig[0] !== orig[0].toLowerCase()) return rep[0].toUpperCase() + rep.slice(1)
  return rep
}
