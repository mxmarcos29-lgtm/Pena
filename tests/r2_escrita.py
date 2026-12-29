import sys, os, re, json, time; sys.path.insert(0, os.path.dirname(__file__))
from nuvem import *
from playwright.sync_api import sync_playwright
P = "[...document.querySelectorAll('.manuscript p')].map(p=>[p.textContent.slice(0,22), p.dataset.estilo||null, p.dataset.recuo||null])"
def paste(pg, t, html=None):
    pg.evaluate("""([t,h])=>{const d=new DataTransfer();d.setData('text/plain',t);if(h)d.setData('text/html',h);document.querySelector('.manuscript').dispatchEvent(new ClipboardEvent('paste',{clipboardData:d,bubbles:true,cancelable:true}))}""", [t, html]); pg.wait_for_timeout(600)
def aba(pg, n): pg.get_by_role('tab', name=n).click(); pg.wait_for_timeout(250)
with sync_playwright() as p:
    b = p.chromium.launch()
    def novo(**kw):
        n = Nuvem(b); c, A = n.aparelho(**kw); n.abre(A); A.locator('.manuscript').click(); return n, c, A
    def t1():
        "recuo da narração continua depois de uma fala"
        n, c, A = novo(); A.keyboard.press('Tab'); A.keyboard.type('Narrou.'); A.keyboard.press('Enter'); A.keyboard.type('- Oi.'); A.keyboard.press('Enter'); A.keyboard.type('Voltou.'); A.wait_for_timeout(300)
        r = A.evaluate(P); ok(t1.__doc__, r[2][2] == 'sim' and r[1][1] == 'dialogo' and r[2][1] is None, r); c.close()
    def t2():
        "tempo de escrita é contado digitando rápido"
        n, c, A = novo(); A.keyboard.type('o mar batia nas pedras verdes enquanto ela contava as voltas da luz ' * 3, delay=170); A.wait_for_timeout(4000)
        d = [json.loads(v) for k, v in n.store.items() if k.endswith('/ws')]
        s = A.evaluate("""async()=>{const r=await new Promise(res=>{const q=indexedDB.open('escrita:ws');q.onsuccess=()=>res(q.result)});return 1}""")
        A.locator('.brand').click(); A.wait_for_timeout(300)
        A.evaluate("localStorage.setItem('escrita.view','\"history\"')"); A.reload(); A.wait_for_timeout(2500)
        t = A.locator('.card .small.muted').first.inner_text(); hoje = A.locator('.stat b').nth(1).inner_text()
        segs = A.evaluate("1"); ok('histórico conta as palavras certas', hoje == '39', hoje); ok(t2.__doc__, not t.startswith('0 min'), t); c.close()
    def t3():
        "exportar .md leva listas, citações e negrito"
        n, c, A = novo(); A.evaluate("""()=>window.escritaEditor.commands.setContent('<p>Um <strong>forte </strong>e <em>leve</em>.</p><ul><li><p>item A</p></li><li><p>item B</p></li></ul><blockquote><p>citado</p></blockquote><hr><p>fim</p>')"""); A.wait_for_timeout(900)
        A.get_by_role('button', name='Exportar').first.click(); A.wait_for_timeout(400)
        with A.expect_download() as d: A.get_by_role('button', name='Texto (.md)').click()
        t = open(d.value.path(), encoding='utf-8').read(); ok(t3.__doc__, all(x in t for x in ['- item A', '- item B', '> citado', '**forte** e *leve*', '* * *', 'fim']), t.replace('\n', '|')[:160]); c.close()
    def t4():
        "backup leva capítulos, fichas e versões, e volta num aparelho limpo"
        n, c, A = novo(); A.keyboard.type('Texto do backup.'); A.wait_for_timeout(900)
        aba(A, 'Versões'); A.get_by_label('Nome da versão').fill('v-um'); A.get_by_role('button', name='Salvar', exact=True).click(); A.wait_for_timeout(800)
        aba(A, 'Fichas'); A.get_by_label('Nome do novo personagem').fill('Helena'); A.get_by_role('button', name='Criar', exact=True).click(); A.wait_for_timeout(500)
        A.locator('.sync').click(); A.wait_for_timeout(300)
        with A.expect_download() as d: A.get_by_role('button', name='Baixar backup completo').click()
        f = '/tmp/bk.json'; d.value.save_as(f); c.close()
        n2 = Nuvem(b); c2, B = n2.aparelho(); B.goto(n2.url); B.wait_for_timeout(2500); B.locator('.sync').click(); B.wait_for_timeout(300)
        B.locator('input[type=file]').set_input_files(f); B.wait_for_timeout(1500); av = B.locator('.toast').all_inner_texts(); B.keyboard.press('Escape'); B.wait_for_timeout(300)
        cards = B.locator('.book-card').count(); B.locator('.book-open', has_text='Meu livro').first.click(); B.wait_for_timeout(1500)
        t = B.locator('.manuscript').inner_text(); aba(B, 'Versões'); v = B.locator('.version').count(); aba(B, 'Fichas'); h = 'Helena' in B.locator('.rpanel-body').inner_text()
        ok(t4.__doc__, 'Texto do backup' in t and v == 1 and h and cards == 2, (av, t[:20], v, h, cards))
        j=json.load(open(f)); j['ws']=j['ws'][:len(j['ws'])//8*4]; json.dump(j,open('/tmp/ruim.json','w')); B.locator('.sync').click(); B.wait_for_timeout(200); B.locator('input[type=file]').set_input_files('/tmp/ruim.json'); B.wait_for_timeout(700)
        av = ' '.join(B.locator('.toast').all_inner_texts()); ok('backup danificado é recusado com aviso', 'danificado' in av, av); c2.close()
    def t5():
        "dividir e juntar não perdem texto nem contam palavras em dobro"
        n, c, A = novo(); A.keyboard.type('Primeira metade aqui.'); A.keyboard.press('Enter'); A.keyboard.type('Segunda metade ali.'); A.wait_for_timeout(1000)
        A.keyboard.press('Home'); A.locator('.ch-row.on').hover(); A.get_by_label('Opções de Capítulo 1', exact=True).click(); A.get_by_text('Dividir no cursor').click(); A.wait_for_timeout(1800)
        a = A.locator('.manuscript').inner_text().strip(); A.locator('.ch-open').first.click(); A.wait_for_timeout(1200); a1 = A.locator('.manuscript').inner_text().strip()
        A.locator('.ch-row.on').hover(); A.get_by_label('Opções de Capítulo 1', exact=True).click(); A.get_by_text('Juntar com').click(); A.wait_for_timeout(1800)
        t = A.locator('.manuscript').inner_text(); h = A.locator('.status').inner_text().split('Hoje:')[1].strip()
        ok(t5.__doc__, a == 'Segunda metade ali.' and a1 == 'Primeira metade aqui.' and 'Segunda metade' in t and h.startswith('+6'), (a, a1, h)); c.close()
    def t6():
        "restaurar versão traz o texto de volta e guarda o atual"
        n, c, A = novo(); A.keyboard.type('Versao original boa.'); A.wait_for_timeout(800); aba(A, 'Versões'); A.get_by_role('button', name='Salvar', exact=True).click(); A.wait_for_timeout(700)
        A.locator('.manuscript').click(); A.keyboard.press('Control+a'); A.keyboard.type('estraguei'); A.wait_for_timeout(800)
        A.get_by_role('button', name='Restaurar').first.click(); A.get_by_role('button', name='Confirmar').click(); A.wait_for_timeout(1000)
        ok(t6.__doc__, 'original boa' in A.locator('.manuscript').inner_text() and A.locator('.version').count() == 2, A.locator('.version-main').all_inner_texts()); c.close()
    def t7():
        "colar do Word/Google Docs (HTML) mantém parágrafos e falas"
        n, c, A = novo(); paste(A, 'x', '<p style="margin:0">Ela entrou.</p><p>- Oi, <b>você</b>.</p><p>— Tchau.</p><h1>Parte</h1><p>Fim.</p>')
        r = A.evaluate(P); ok(t7.__doc__, [x[1] for x in r][:3] == [None, 'dialogo', 'dialogo'] and 'Fim' in A.locator('.manuscript').inner_text(), r); c.close()
    def t8():
        "desfazer volta passo a passo sem perder o começo"
        n, c, A = novo(); A.keyboard.type('Começo.'); A.wait_for_timeout(700); A.keyboard.type(' Meio.'); A.wait_for_timeout(700); A.keyboard.press('Control+z'); A.wait_for_timeout(200)
        t = A.locator('.manuscript').inner_text().strip(); A.keyboard.press('Control+Shift+z'); A.wait_for_timeout(200); ok(t8.__doc__, t == 'Começo.' and 'Meio' in A.locator('.manuscript').inner_text(), t); c.close()
    def t9():
        "revisão: Trocar corrige espaço duplo e grafia sem estragar o texto"
        n, c, A = novo(); A.keyboard.type('Ele foi  embora concerteza hoje.'); aba(A, 'Revisão'); A.get_by_role('button', name='Ligar modo revisão').click(); A.wait_for_timeout(400)
        for _ in range(4):
            x = A.locator('.rev-item .btn.primary')
            if not x.count(): break
            x.first.click(); A.wait_for_timeout(250)
        t = A.locator('.manuscript').inner_text().strip(); ok(t9.__doc__, t == 'Ele foi embora com certeza hoje.', t); c.close()
    def t10():
        "sinônimo troca a palavra e mantém a maiúscula"
        n, c, A = novo(); A.keyboard.type('Triste ela saiu.'); A.wait_for_timeout(300); A.keyboard.press('Home'); A.keyboard.press('ArrowRight'); aba(A, 'Dicionário'); A.wait_for_timeout(1500)
        w = A.locator('.syn').first.inner_text(); A.locator('.syn').first.click(); A.wait_for_timeout(300); t = A.locator('.manuscript').inner_text().strip()
        ok(t10.__doc__, t.lower() == f'{w} ela saiu.'.lower() and t[0].isupper(), (w, t)); c.close()
    def t11():
        "notas do capítulo escritas em outro aparelho aparecem aqui"
        n, c, A = novo(); A.keyboard.type('a'); A.wait_for_timeout(4500); c2, B = n.aparelho(); n.abre(B); B.wait_for_timeout(1000); aba(A, 'Geral'); aba(B, 'Geral')
        A.get_by_label('Notas do capítulo').fill('lembrar da carta'); A.wait_for_timeout(5000); ok(t11.__doc__, B.get_by_label('Notas do capítulo').input_value() == 'lembrar da carta', B.get_by_label('Notas do capítulo').input_value()); c.close(); c2.close()
    def t12():
        "marcação liga e desliga na mesma palavra"
        n, c, A = novo(); A.keyboard.type('uma palavra aqui'); A.keyboard.press('ArrowLeft'); A.keyboard.press('Alt+1'); A.wait_for_timeout(150); a = A.locator('.manuscript .tag').count(); A.keyboard.press('Alt+1'); A.wait_for_timeout(150)
        ok(t12.__doc__, (a, A.locator('.manuscript .tag').count()) == (1, 0), (a, A.locator('.manuscript .tag').count())); c.close()
    def t13():
        "duas abas abertas no mesmo capítulo não se atropelam"
        n, c, A = novo(); A.keyboard.type('Aba um.'); A.wait_for_timeout(900); B = c.new_page(); B.goto(n.url); B.wait_for_timeout(2500); B.locator('.manuscript').click(); B.keyboard.press('Control+End'); B.keyboard.type(' Aba dois.'); B.wait_for_timeout(700); A.keyboard.type(' De novo um.'); A.wait_for_timeout(900)
        x, y = A.locator('.manuscript').inner_text(), B.locator('.manuscript').inner_text(); ok(t13.__doc__, x == y and 'Aba dois' in x and 'De novo um' in x, x); c.close()
    def t14():
        "fechar o app logo depois de digitar não perde o texto"
        n, c, A = novo(); A.keyboard.type('Ultima frase antes de fechar.'); A.wait_for_timeout(150); A.close(); B = c.new_page(); B.goto(n.url); B.wait_for_timeout(2500)
        n.abre(B); ok(t14.__doc__, 'antes de fechar.' in B.locator('.manuscript').inner_text(), B.locator('.manuscript').inner_text()[:40]); c.close()
    def t15():
        "clicar no espaço em branco da página mantém a escrita"
        n, c, A = novo(); A.keyboard.type('Antes.'); A.mouse.click(620, 600); A.keyboard.type(' Depois.'); A.wait_for_timeout(300); ok(t15.__doc__, A.locator('.manuscript').inner_text().strip() == 'Antes. Depois.', A.locator('.manuscript').inner_text()); c.close()
    def t16():
        "PDF com capítulo em página ímpar, sumário, listas e acentos"
        n, c, A = novo(); A.keyboard.type('Ação e coração às três.'); A.wait_for_timeout(700)
        for _ in range(2): A.get_by_role('button', name='Novo capítulo').click(); A.wait_for_timeout(900); A.locator('.manuscript').click(); A.keyboard.type('Texto do capítulo.'); A.wait_for_timeout(700)
        A.get_by_role('button', name='Exportar').first.click(); A.wait_for_timeout(400); A.get_by_text('Capítulo em página ímpar').click()
        with A.expect_download(timeout=90000) as d: A.get_by_role('button', name='Exportar PDF').click()
        d.value.save_as('/tmp/impar.pdf'); import subprocess
        pgs = subprocess.run(['pdftotext','-layout','/tmp/impar.pdf','-'],capture_output=True,text=True).stdout.split('\f'); ini = [i+1 for i,x in enumerate(pgs) if 'Capítulo ' in x and 'Sumário' not in x]
        ok(t16.__doc__, len(ini) == 3 and all(i % 2 for i in ini) and 'Ação e coração' in ''.join(pgs), f'capítulos começam nas páginas {ini}'); c.close()
    def t17():
        "lixeira de capítulos e livros devolve o que foi apagado"
        n, c, A = novo(); A.keyboard.type('Nao me apague.'); A.wait_for_timeout(900); A.locator('.ch-row.on').hover(); A.get_by_label('Opções de Capítulo 1', exact=True).click(); A.get_by_role('menuitem', name='Mover para a lixeira').click(); A.wait_for_timeout(500)
        A.locator('.side-sec.trash summary').click(); A.get_by_role('button', name='Restaurar').click(); A.wait_for_timeout(300); A.locator('.ch-open').first.click(); A.wait_for_timeout(1000); ok(t17.__doc__, 'Nao me apague' in A.locator('.manuscript').inner_text(), ''); c.close()
    for q in (sys.argv[1:] or ['t%d' % i for i in range(1, 18)]):
        try: globals()[q]()
        except Exception as e: ok(globals()[q].__doc__, False, 'exceção: ' + str(e).split('\n')[0][:200])
    b.close()
print('\nFALHAS:', len(FALHAS), FALHAS)
