// Coleção de itens (livros, capítulos, fichas, palavras-chave) dentro de um Y.Doc.
//
// Antes cada item era gravado inteiro: renomear um capítulo no celular e escrever nele no PC fazia
// uma das duas mudanças sumir. Agora cada CAMPO é gravado separado (chave "id|campo"), então só
// há disputa quando os dois aparelhos mexem exatamente no mesmo campo.
//
// - base:   formato antigo (item inteiro). Continua sendo lido, para não perder nada do que já existe.
// - fields: formato novo (campo a campo). Vence o antigo.
// - virtual: itens de exemplo do primeiro uso; só viram dados de verdade quando a pessoa mexe neles.
const same = (a, b) => a === b || JSON.stringify(a) === JSON.stringify(b)

export class Items {
  constructor(doc, name) {
    this.doc = doc
    this.base = doc.getMap(name)
    this.fields = doc.getMap(name + '.campos')
    this.index = new Map() // id -> Set(campos)
    this.virtual = {}
    this.v = {}
    this.subs = new Set()
    this.beforeWrite = null
    for (const k of this.fields.keys()) this.#indexKey(k)
    this.#rebuild(new Set([...this.base.keys(), ...this.index.keys()]))
    this.base.observe((e) => this.#rebuild(e.keysChanged))
    this.fields.observe((e) => {
      const ids = new Set()
      for (const k of e.keysChanged) { this.#indexKey(k); ids.add(k.slice(0, k.indexOf('|'))) }
      this.#rebuild(ids)
    })
  }

  #indexKey(k) {
    const i = k.indexOf('|'), id = k.slice(0, i)
    if (!this.index.has(id)) this.index.set(id, new Set())
    this.index.get(id).add(k.slice(i + 1))
  }

  #rebuild(ids) {
    const next = { ...this.v }
    for (const id of ids) {
      const b = this.base.get(id)
      const out = { ...(b || {}) }
      for (const f of this.index.get(id) || []) out[f] = this.fields.get(id + '|' + f)
      if (b || this.index.has(id)) next[id] = { ...out, id }
      else delete next[id]
    }
    this.v = next
    this.notify()
  }

  notify() { this.shown = null; for (const cb of [...this.subs]) cb() }

  // Itens de exemplo aparecem só enquanto não há nada de verdade
  setVirtual(obj) { this.virtual = obj; this.notify() }
  get isEmpty() { return Object.keys(this.v).length === 0 }

  toJSON() { return (this.shown ||= { ...this.virtual, ...this.v }) }
  get(id) { return this.v[id] || this.virtual[id] }
  get size() { return Object.keys(this.toJSON()).length }
  observe(cb) { this.subs.add(cb) }
  unobserve(cb) { this.subs.delete(cb) }

  // Grava só os campos que mudaram. Devolve true se gravou alguma coisa.
  patch(id, patch) {
    const cur = this.get(id) || {}
    const changed = Object.entries(patch).filter(([k, v]) => k !== 'id' && !same(cur[k] ?? null, v ?? null))
    if (!changed.length) return false
    this.doc.transact(() => {
      this.beforeWrite?.(id)
      for (const [k, v] of changed) this.fields.set(id + '|' + k, v ?? null)
      this.fields.set(id + '|updatedAt', Date.now())
    })
    return true
  }
}
