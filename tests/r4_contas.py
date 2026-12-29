import sys, os; sys.path.insert(0, os.path.dirname(__file__))
from nuvem import *
from playwright.sync_api import sync_playwright
with sync_playwright() as p:
    b = p.chromium.launch(); pg = b.new_context(viewport={'width':1280,'height':850}).new_page(); U='http://localhost:5173/'
    claim = lambda u: (pg.evaluate("async(u)=>{const m=await import('/src/lib/space.js');return m.claimSpace(u)}", u))
    def entrar(u):
        try: r = claim(u)
        except Exception: r = 'recarregou'
        pg.wait_for_timeout(3000); return r
    pg.goto(U); pg.wait_for_timeout(3000); pg.locator('.book-open', has_text='Meu livro').click(); pg.wait_for_timeout(1200); pg.locator('.manuscript').click(); pg.keyboard.type('Segredo da pessoa A.'); pg.wait_for_timeout(1000)
    ok('primeira conta fica com os textos que já estavam aqui', entrar('A') is True)
    entrar('B'); claim('B'); 
    if pg.locator('.manuscript').count() == 0: pg.locator('.book-open', has_text='Meu livro').click(); pg.wait_for_timeout(1200)
    ok('outra conta no mesmo aparelho não vê os textos da primeira', 'Segredo' not in pg.locator('body').inner_text())
    entrar('A'); 
    if pg.locator('.manuscript').count() == 0: pg.locator('.book-open', has_text='Meu livro').click(); pg.wait_for_timeout(1200)
    ok('voltando para a primeira conta, os textos estão lá', 'Segredo da pessoa A' in pg.locator('body').inner_text())
    b.close()
