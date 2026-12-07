# Testa a sincronização com um banco simulado: dois aparelhos editam o mesmo capítulo offline e depois se juntam.
from playwright.sync_api import sync_playwright
import time, json
store={}
MOCK = """
(() => {
  const subs = [];
  const mk = (path) => ({
    get: async () => { const v = await window.__dbGet(path); return v ? { exists: true, data: () => JSON.parse(v) } : { exists: false, data: () => undefined } },
    set: async (d) => { console.log('SET', path, d.u.length); if (!navigator.onLine) throw new Error('offline'); await window.__dbSet(path, JSON.stringify(d)) },
    onSnapshot: (cb) => { let last = null; const t = setInterval(async () => { if (!navigator.onLine) return; const v = await window.__dbGet(path); if (v && v !== last) { last = v; cb({ exists: true, data: () => JSON.parse(v) }) } }, 700); return () => clearInterval(t) },
  });
  try{localStorage.setItem('escrita.debug','1')}catch(e){}
  window.claude = { use: async (n) => n === 'db' ? { collection: (c) => ({ doc: (d) => mk(c + '/' + d) }) } : n === 'user' ? { id: async () => 'u1' } : null };
})();
"""
with sync_playwright() as p:
    b=p.chromium.launch()
    def device(name):
        ctx=b.new_context(viewport={'width':1280,'height':800})
        ctx.expose_function('__dbGet', lambda k: store.get(k))
        ctx.expose_function('__dbSet', lambda k,v: store.__setitem__(k,v))
        ctx.add_init_script(MOCK)
        pg=ctx.new_page(); pg.on('pageerror', lambda e: print(name,'ERR',e)); pg.on('console', lambda m: print(name, m.text) if 'SET' in m.text or 'sync' in m.text else None)
        return ctx,pg
    pages=[]
    def wait(sec):
        (pages[-1] if pages else None).wait_for_timeout(int(float(sec)*1000))
    ca,A=device('A'); pages.append(A)
    A.goto('http://localhost:4173/'); wait(4)
    A.get_by_text('Meu livro').first.click(); wait(1.5)
    A.locator('.manuscript').click(); A.keyboard.type('Primeiro parágrafo escrito no computador.'); wait(4)
    print('sync A:', A.locator('.sync').get_attribute('title'), '| docs na nuvem:', sorted(store.keys()))
    cb,B=device('B'); pages.append(B)
    B.goto('http://localhost:4173/'); wait(5)
    print('B livros:', B.locator('.book-title').all_inner_texts())
    B.get_by_text('Meu livro').first.click(); wait(3)
    print('B vê:', B.locator('.manuscript').inner_text())
    # os dois ficam offline e editam
    ca.set_offline(True); cb.set_offline(True); wait(0.5)
    A.locator('.manuscript').click(); A.keyboard.press('Control+End'); A.keyboard.press('Enter'); A.keyboard.type('Trecho escrito offline no PC.')
    B.locator('.manuscript').click(); B.keyboard.press('Control+End'); B.keyboard.press('Enter'); B.keyboard.type('Trecho escrito offline no celular.')
    wait(3)
    print('A offline status:', A.locator('.sync').get_attribute('title'))
    ca.set_offline(False); wait(4); cb.set_offline(False); wait(14)
    print('A status:', A.locator('.sync').get_attribute('title'), '| B status:', B.locator('.sync').get_attribute('title'))
    print('vis', A.evaluate('document.visibilityState'), B.evaluate('document.visibilityState'))
    print('online A/B:', A.evaluate('navigator.onLine'), B.evaluate('navigator.onLine'))
    ta=A.locator('.manuscript').inner_text(); tb=B.locator('.manuscript').inner_text()
    print('A:', ta.replace('\n',' / ')); print('B:', tb.replace('\n',' / '))
    print('IGUAIS:', ta==tb, '| tem os dois trechos:', 'PC' in ta and 'celular' in ta)
    b.close()
