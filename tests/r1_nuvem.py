import sys, os; sys.path.insert(0, os.path.dirname(__file__))
from nuvem import *
from playwright.sync_api import sync_playwright
def txt(pg): return pg.locator('.manuscript').inner_text()
with sync_playwright() as p:
    b = p.chromium.launch()
    def caso(f):
        try: f()
        except Exception as e: ok(f.__doc__, False, 'exceção: ' + str(e).split('\n')[0][:160])
    def c1():
        "texto digitado durante o envio também chega à nuvem"
        n = Nuvem(b); ca, A = n.aparelho(); n.abre(A)
        A.evaluate("window.__lat=2500"); A.locator('.manuscript').click(); A.keyboard.type('primeira parte.')
        A.wait_for_timeout(5200); A.keyboard.type(' FIM DIGITADO NO ENVIO.'); A.wait_for_timeout(16000)
        cb, B = n.aparelho(); n.abre(B); B.wait_for_timeout(1500)
        ok(c1.__doc__, 'FIM DIGITADO' in txt(B), txt(B)[:60] + ' | status A: ' + str(A.locator('.sync').get_attribute('title'))); ca.close(); cb.close()
    def c2():
        "capítulo grande sincroniza (acima de 256 KB)"
        n = Nuvem(b); ca, A = n.aparelho(); n.abre(A)
        A.evaluate("""()=>{const c=[];for(let i=0;i<1600;i++)c.push({type:'paragraph',content:[{type:'text',text:i+' o mar batia nas pedras verdes enquanto ela contava as voltas da luz do farol apagado, como quem reza baixinho antes de dormir numa casa vazia e fria demais para o inverno.'}]});window.escritaEditor.commands.setContent({type:'doc',content:c})}""")
        A.wait_for_timeout(14000); st = A.locator('.sync').get_attribute('title')
        cb, B = n.aparelho(); n.abre(B); B.wait_for_timeout(4000)
        ok(c2.__doc__, '1599 o mar' in txt(B), f'status A: {st}; B tem {len(txt(B))} letras'); ca.close(); cb.close()
    def c3():
        "conexão ruim num aparelho novo não apaga o texto da nuvem"
        n = Nuvem(b); ca, A = n.aparelho(); n.abre(A); A.locator('.manuscript').click(); A.keyboard.type('Texto valioso.'); A.wait_for_timeout(5000); ca.close()
        antes = dict(n.store)
        cb, B = n.aparelho(); B.add_init_script("window.addEventListener('DOMContentLoaded',()=>{window.__semConfirmar=true});window.__semConfirmar=true"); 
        B.goto(n.url); B.evaluate("window.__semConfirmar=true"); B.wait_for_timeout(11000); cb.close()
        cc, C = n.aparelho(); C.goto(n.url); C.wait_for_timeout(3000); nome = [x for x in C.locator('.book-title').all_inner_texts()]
        C.locator('.book-open', has_text='Meu livro').first.click(); C.wait_for_timeout(2500)
        ok(c3.__doc__, 'Texto valioso' in txt(C), txt(C)[:50] + f' livros={nome}'); cc.close()
    def c4():
        "renomear num aparelho e escrever no outro (offline) preserva os dois"
        n = Nuvem(b); ca, A = n.aparelho(); n.abre(A); A.locator('.manuscript').click(); A.keyboard.type('Base.'); A.wait_for_timeout(5000)
        cb, B = n.aparelho(); n.abre(B); B.wait_for_timeout(2500)
        r = []
        for i in range(2):
            ca.set_offline(True); cb.set_offline(True)
            A.locator('.chapter-title').fill(f'Titulo novo {i}'); A.keyboard.press('Enter'); A.wait_for_timeout(1200)
            B.locator('.manuscript').click(); B.keyboard.type(f' mais texto {i}'); B.wait_for_timeout(1500)
            ca.set_offline(False); A.wait_for_timeout(5000); cb.set_offline(False); B.wait_for_timeout(9000)
            r.append((A.locator('.chapter-title').input_value(), B.locator('.chapter-title').input_value()))
        ok(c4.__doc__, r == [('Titulo novo 0',)*2, ('Titulo novo 1',)*2], r); ca.close(); cb.close()
    def c5():
        "texto escrito offline sobe depois, mesmo sem reabrir aquele capítulo"
        n = Nuvem(b); ca, A = n.aparelho(); n.abre(A); A.locator('.manuscript').click(); A.keyboard.type('Um.'); A.wait_for_timeout(4500)
        ca.set_offline(True); A.keyboard.type(' ESCRITO NO AVIAO.'); A.wait_for_timeout(1500)
        A.get_by_role('button', name='Ir para a biblioteca').click(); A.wait_for_timeout(500); A.close(); ca.set_offline(False)
        A2 = ca.new_page(); A2.goto(n.url); A2.wait_for_timeout(9000)
        cb, B = n.aparelho(); n.abre(B); B.wait_for_timeout(2000)
        ok(c5.__doc__, 'AVIAO' in txt(B), txt(B)[:60]); ca.close(); cb.close()
    def c6():
        "aparelho novo baixa os capítulos para ler sem internet"
        n = Nuvem(b); ca, A = n.aparelho(); n.abre(A); A.locator('.manuscript').click(); A.keyboard.type('Capitulo que preciso no aviao.'); A.wait_for_timeout(5000)
        cb, B = n.aparelho(); B.goto(n.url); B.wait_for_timeout(9000); cb.set_offline(True)
        B.locator('.book-open', has_text='Meu livro').first.click(); B.wait_for_timeout(2500)
        ok(c6.__doc__, 'no aviao' in txt(B), repr(txt(B)[:40])); 
        cb.set_offline(False); B.wait_for_timeout(5000)
        A.wait_for_timeout(1500)
        ok('a contagem do capítulo não é zerada pelo aparelho que não o baixou', '0' != A.locator('.ch-row .ch-num').first.inner_text(), A.locator('.ch-row .ch-num').first.inner_text()); ca.close(); cb.close()
    def c7():
        "mais de 64 capítulos continuam sincronizando"
        n = Nuvem(b); ca, A = n.aparelho(); n.abre(A)
        for i in range(70): A.get_by_role('button', name='Novo capítulo').click(); A.wait_for_timeout(60)
        A.wait_for_timeout(1500); A.keyboard.press('Control+k'); A.keyboard.type('zz'); A.wait_for_timeout(6000); A.keyboard.press('Escape')
        subs = A.evaluate('window.__subs')
        ok(c7.__doc__, subs < 60 and not A.erros, f'escutas={subs} erros={A.erros[:1]}'); ca.close()
    def c8():
        "aparelho novo não troca o nome do livro por 'Meu livro' ao entrar"
        r = []
        for i in range(4):
            n = Nuvem(b); ca, A = n.aparelho(); n.abre(A)
            A.locator('.chapter-title').fill('A maré'); A.keyboard.press('Enter'); A.keyboard.type('oi'); A.wait_for_timeout(4500)
            cb, B = n.aparelho(); B.add_init_script("const u=window.claude.use;window.claude={use:async(n)=>{await new Promise(r=>setTimeout(r,9500));return u(n)}}")
            B.goto(n.url); B.wait_for_timeout(16000)
            A.wait_for_timeout(1500); r.append((A.locator('.chapter-title').input_value(), len(B.locator('.book-card').all())))
            ca.close(); cb.close()
        ok(c8.__doc__, all(x == ('A maré', 2) for x in r), r)
    quais = sys.argv[1:] or ['c1','c2','c3','c4','c5','c6','c7','c8']
    for q in quais: caso(globals()[q])
    b.close()
print('\nFALHAS:', len(FALHAS))
