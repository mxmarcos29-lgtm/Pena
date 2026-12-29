# Nuvem simulada com as regras REAIS do banco do Claude: 256 KB por registro, 64 escutas,
# exists booleano, metadata.fromCache, latência. Usada pelos testes de revisão.
import json
LIMITE = 256*1024
MOCK = """
(() => {
  try{localStorage.setItem('escrita.debug','1')}catch(e){}
  window.__lat = window.__lat || 60; window.__subs = 0; window.__semConfirmar = false;
  const wait = (ms) => new Promise(r => setTimeout(r, ms));
  const snap = (v, cache) => ({ exists: !!v, data: () => v ? Object.freeze(JSON.parse(v)) : undefined, metadata: { fromCache: !!cache, hasPendingWrites: false } });
  const mk = (path) => ({
    get: async () => { if (!navigator.onLine) { await wait(200); throw { code: 'unavailable', message: 'offline' } } await wait(window.__lat); if (window.__semConfirmar) return snap(null, true); return snap(await window.__dbGet(path)) },
    set: async (d) => { const s = JSON.stringify(d); if (s.length > %d) throw { code: 'invalid_argument', message: 'documento acima de 256 KiB' }; if (!navigator.onLine) throw { code: 'unavailable', message: 'offline' }; await wait(window.__lat); await window.__dbSet(path, s) },
    delete: async () => { await window.__dbDel(path) },
    onSnapshot: (cb, err) => {
      if (window.__subs >= 64) { setTimeout(() => err ? err({ code: 'resource_exhausted', message: 'limite de 64 escutas' }) : reportError(new Error('resource_exhausted')), 0); return () => {} }
      window.__subs++; let last = null, off = false;
      const t = setInterval(async () => { if (!navigator.onLine || off) return; const v = window.__semConfirmar ? null : await window.__dbGet(path); if (off) return; if (v !== last) { last = v; cb(snap(v, window.__semConfirmar)) } }, 400);
      return () => { if (!off) { off = true; window.__subs--; clearInterval(t) } } },
  });
  window.claude = { use: async (n) => n === 'db' ? { collection: (c) => ({ doc: (d) => mk(c + '/' + d) }) } : n === 'user' ? { id: async () => 'u1' } : null };
})();
""" % LIMITE

class Nuvem:
    def __init__(self, browser, url='http://localhost:4173/'):
        self.b, self.url, self.store = browser, url, {}
    def aparelho(self, storage=None, **kw):
        kw.setdefault('viewport', {'width': 1280, 'height': 850})
        ctx = self.b.new_context(accept_downloads=True, **kw)
        ctx.expose_function('__dbGet', lambda k: self.store.get(k))
        ctx.expose_function('__dbSet', lambda k, v: self.store.__setitem__(k, v))
        ctx.expose_function('__dbDel', lambda k: self.store.pop(k, None) and None)
        ctx.add_init_script(MOCK)
        pg = ctx.new_page(); pg.erros = []
        pg.on('pageerror', lambda e: pg.erros.append(str(e)))
        return ctx, pg
    def abre(self, pg, livro='Meu livro'):
        pg.goto(self.url); pg.wait_for_timeout(2500)
        if livro and pg.locator('.manuscript').count() == 0:
            pg.locator('.book-open', has_text=livro).first.click(); pg.wait_for_timeout(1500)
FALHAS = []
def ok(nome, cond, info=''):
    print(('OK    ' if cond else 'FALHA ') + nome + (f'  -> {info}' if info != '' else ''), flush=True)
    if not cond: FALHAS.append(nome)
