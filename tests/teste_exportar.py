from playwright.sync_api import sync_playwright
with sync_playwright() as p:
    b=p.chromium.launch(); ctx=b.new_context(viewport={'width':1440,'height':900}, accept_downloads=True); pg=ctx.new_page()
    errs=[]; pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto('http://localhost:4173/'); pg.wait_for_timeout(2000)
    pg.get_by_text('Meu livro').first.click(); pg.wait_for_timeout(1200)
    pg.locator('.manuscript').click()
    pg.keyboard.type('Ela entrou na sala e olhou em volta, procurando alguém que conhecesse.'); pg.keyboard.press('Enter')
    pg.keyboard.type('- Você demorou, disse ele, sem levantar os olhos do jornal.'); pg.keyboard.press('Enter')
    pg.keyboard.type('Ela não respondeu.'); pg.wait_for_timeout(800)
    for preset in ['Livro 14 × 21 cm', 'Manuscrito para editora']:
        pg.get_by_role('button', name='Exportar').first.click(); pg.wait_for_timeout(600)
        pg.get_by_text(preset, exact=True).click()
        with pg.expect_download(timeout=90000) as dl:
            pg.get_by_role('button', name='Exportar PDF').click()
        path = '/tmp/exp_%s.pdf' % preset[:5].strip()
        dl.value.save_as(path); print('PDF ok:', preset, '→', dl.value.suggested_filename)
        pg.wait_for_timeout(500)
    print('erros:', errs)
    b.close()
