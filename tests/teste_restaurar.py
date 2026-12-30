# Restaurar uma versão atualiza o total na hora e não conta como texto escrito hoje.
import re, sys
from playwright.sync_api import sync_playwright

def numeros(p):
    t = re.sub(r'\s+', ' ', p.locator('.status').inner_text())
    return int(re.search(r'(\d+) palavras? no cap', t).group(1)), int(re.search(r'Hoje: \+(\d+)', t).group(1))

with sync_playwright() as pw:
    b = pw.chromium.launch()
    p = b.new_context(viewport={'width': 1440, 'height': 900}).new_page()
    p.goto('http://localhost:4173/'); p.wait_for_timeout(1500)
    p.locator('.book-open').filter(has_text='Meu livro').first.click(); p.wait_for_timeout(900)
    p.locator('.manuscript').click()
    p.keyboard.type('um dois tres quatro cinco seis sete oito nove dez '); p.wait_for_timeout(1000)
    p.get_by_role('tab', name='Versões').click()
    p.get_by_role('button', name='Salvar', exact=True).click(); p.wait_for_timeout(500)
    p.locator('.manuscript').click(); p.keyboard.press('Control+a'); p.keyboard.type('so '); p.wait_for_timeout(1000)
    antes = numeros(p)
    p.locator('.version').last.get_by_role('button', name='Restaurar').click()
    p.get_by_role('button', name='Confirmar').click(); p.wait_for_timeout(1500)
    restaurado = numeros(p)
    p.locator('.manuscript').click(); p.keyboard.press('Control+End'); p.keyboard.type(' fim '); p.wait_for_timeout(1000)
    depois = numeros(p)
    b.close()

print('(capítulo, hoje) antes:', antes, '| restaurado:', restaurado, '| depois de 1 palavra:', depois)
ok = antes[0] == 1 and restaurado == (10, antes[1]) and depois == (11, antes[1] + 1)
print('FALHAS: ' + ('nenhuma' if ok else '1'))
sys.exit(0 if ok else 1)
