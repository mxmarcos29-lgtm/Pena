# Simula digitação de celular (Android/GBoard): cada palavra é "composta" (IME) e depois confirmada
from playwright.sync_api import sync_playwright
import sys
W = int(sys.argv[1]) if len(sys.argv) > 1 else 720
def ime_type(pg, cdp, text):
    for tok in text.split(' '):
        if tok:
            for i in range(1, len(tok) + 1):
                cdp.send('Input.imeSetComposition', {'text': tok[:i], 'selectionStart': i, 'selectionEnd': i})
            cdp.send('Input.insertText', {'text': tok})
        cdp.send('Input.insertText', {'text': ' '})
with sync_playwright() as p:
    b = p.chromium.launch()
    mob = W < 500
    ctx = b.new_context(viewport={'width': W, 'height': 844 if mob else 900}, is_mobile=mob, has_touch=mob)
    pg = ctx.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
    cdp = ctx.new_cdp_session(pg)
    pg.goto('http://localhost:4173/'); pg.wait_for_timeout(2000)
    pg.get_by_text('Meu livro').first.click(); pg.wait_for_timeout(1200)
    pg.locator('.manuscript').click()
    est = lambda: pg.evaluate("[...document.querySelectorAll('.manuscript p')].map(p=>JSON.stringify(p.textContent.slice(0,18))+' ['+(p.dataset.estilo||'—')+']')")
    ime_type(pg, cdp, 'Ela entrou.'); pg.keyboard.press('Enter')
    ime_type(pg, cdp, '- Você demorou.'); pg.wait_for_timeout(300)
    print('antes do Enter:', est()[-1])
    pg.keyboard.press('Enter'); ime_type(pg, cdp, 'Ela riu.'); pg.wait_for_timeout(400)
    for x in est(): print(' ', x)
    print('erros', errs)
    b.close()
