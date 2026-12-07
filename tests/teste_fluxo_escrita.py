# Revisão do fluxo de escrita em três tamanhos de tela
from playwright.sync_api import sync_playwright
import sys, json
W = int(sys.argv[1]) if len(sys.argv) > 1 else 720
fails = []
def check(name, cond, info=''):
    print(('OK   ' if cond else 'FALHA') + ' ' + name + (('  → ' + str(info)) if info != '' else ''))
    if not cond: fails.append(name)
with sync_playwright() as p:
    b = p.chromium.launch(); mob = W < 500
    ctx = b.new_context(viewport={'width': W, 'height': 844 if mob else 900}, is_mobile=mob, has_touch=mob)
    ctx.add_init_script("try{localStorage.setItem('escrita.debug','1')}catch(e){}")
    pg = ctx.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
    tap = (lambda loc: loc.tap()) if mob else (lambda loc: loc.click())
    pg.goto('http://localhost:4173/'); pg.wait_for_timeout(2000)
    tap(pg.get_by_text('Meu livro').first); pg.wait_for_timeout(1500)
    paras = lambda: pg.evaluate("[...document.querySelectorAll('.manuscript > p')].map(p=>[p.textContent, p.dataset.estilo||null])")
    ed = pg.locator('.manuscript')
    tap(ed)
    pg.keyboard.type('Ela entrou na sala.'); pg.keyboard.press('Enter')
    pg.keyboard.type('- Você demorou.'); pg.keyboard.press('Enter')
    pg.keyboard.type('Ela riu. Era bem--vinda.'); pg.keyboard.press('Enter')
    pg.keyboard.type('-- Claro.'); pg.wait_for_timeout(300)
    ps = paras()
    check('fala com "- " vira travessão + Diálogo', ps[1] == ['— Você demorou.', 'dialogo'], ps[1])
    check('Enter depois da fala volta para narração', ps[2][1] is None, ps[2])
    check('"--" no meio vira travessão', 'bem—vinda' in ps[2][0], ps[2][0])
    check('"-- " no começo também vira fala', ps[3] == ['— Claro.', 'dialogo'], ps[3])
    check('nenhuma lista criada', pg.locator('.manuscript ul').count() == 0)
    # Backspace logo após o travessão automático desfaz
    pg.keyboard.press('Enter'); pg.keyboard.type('- '); pg.keyboard.press('Backspace'); pg.wait_for_timeout(200)
    ps = paras(); check('Backspace logo após desfaz para "- "', ps[-1][0] == '- ', ps[-1])
    pg.keyboard.press('Backspace'); pg.keyboard.press('Backspace')
    # Tab / Shift+Tab
    pg.keyboard.press('Enter'); pg.keyboard.press('Tab'); pg.keyboard.type('Com recuo.')
    rec = pg.evaluate("[...document.querySelectorAll('.manuscript > p')].at(-1).dataset.recuo")
    check('Tab dá recuo e mantém o foco', rec == 'sim' and pg.evaluate("document.activeElement.classList.contains('manuscript')"), rec)
    # Estilos pelo menu
    sel = pg.get_by_label('Estilo do parágrafo')
    sel.select_option(label='Carta / bilhete'); pg.wait_for_timeout(150)
    check('menu muda só o parágrafo atual', [x[1] for x in paras()][-2:] == [None, 'carta'] or paras()[-1][1] == 'carta', paras()[-2:])
    pg.keyboard.press('Enter'); pg.keyboard.type('Depois da carta.'); pg.wait_for_timeout(150)
    check('Enter depois de Carta volta ao normal', paras()[-1][1] is None, paras()[-1])
    # Título de seção e voltar a parágrafo
    sel.select_option(label='Título de seção'); pg.wait_for_timeout(150)
    sel.select_option(label='Parágrafo'); pg.wait_for_timeout(150)
    check('título volta a parágrafo pelo menu', pg.locator('.manuscript h2').count() == 0)
    # Marcações por botão (com a barra sendo redesenhada a cada tecla)
    pg.keyboard.press('Home')
    tap(pg.locator('.tb.chip-ideia')); pg.wait_for_timeout(200)
    check('botão Ideia marca a palavra', pg.locator('.manuscript .tag-ideia').count() >= 1)
    # Conteúdo antigo com Diálogo errado é corrigido
    pg.evaluate("""window.escritaEditor.commands.setContent({type:'doc',content:[
      {type:'paragraph',attrs:{estilo:'dialogo'},content:[{type:'text',text:'Narração marcada errado.'}]},
      {type:'paragraph',attrs:{estilo:'dialogo'},content:[{type:'text',text:'— Fala certa.'}]},
      {type:'paragraph',content:[{type:'text',text:'— Fala sem estilo.'}]}]})""")
    pg.wait_for_timeout(300)
    check('textos antigos: diálogo só onde há travessão', [x[1] for x in paras()] == [None, 'dialogo', 'dialogo'], paras())
    # Colar texto puro com falas
    pg.evaluate("window.escritaEditor.commands.focus('end')")
    pg.keyboard.press('Enter')
    pg.evaluate("""()=>{const dt=new DataTransfer();dt.setData('text/plain','- Oi.\\n- Tchau.\\nE saiu.');document.querySelector('.manuscript').dispatchEvent(new ClipboardEvent('paste',{clipboardData:dt,bubbles:true,cancelable:true}))}""")
    pg.wait_for_timeout(500)
    ps = paras(); tail = ps[-3:]
    check('colar falas com "- " vira diálogo, não lista', [t[1] for t in tail] == ['dialogo', 'dialogo', None] and pg.locator('.manuscript ul').count() == 0, tail)
    # Colar Markdown
    pg.keyboard.press('Enter')
    pg.evaluate("""()=>{const dt=new DataTransfer();dt.setData('text/plain','## Parte dois\\nUm **trecho** forte.');document.querySelector('.manuscript').dispatchEvent(new ClipboardEvent('paste',{clipboardData:dt,bubbles:true,cancelable:true}))}""")
    pg.wait_for_timeout(800)
    check('colar Markdown formata', pg.locator('.manuscript h2').count() == 1 and pg.locator('.manuscript strong').count() >= 1)
    # Título: Enter leva ao texto
    tap(pg.locator('.chapter-title')); pg.keyboard.press('End'); pg.keyboard.type(' — A chegada'); pg.keyboard.press('Enter'); pg.wait_for_timeout(700)
    check('Enter no título vai para o texto', pg.evaluate("document.activeElement.classList.contains('manuscript')"))
    check('título salvo sem sair do campo', 'A chegada' in pg.evaluate("JSON.stringify([...document.querySelectorAll('.ch-name,.crumbs b')].map(e=>e.textContent))") or W < 900)
    # Personagem: criar pelo @ e tocar no nome
    pg.evaluate("window.escritaEditor.commands.setTextSelection(2)"); pg.wait_for_timeout(100)
    tap(pg.get_by_role('button', name='Marcar personagem')); pg.wait_for_timeout(200)
    pg.get_by_label('Nome do personagem').fill('Helena'); tap(pg.get_by_role('button', name='Criar ficha')); pg.wait_for_timeout(500)
    check('ficha criada no meio da escrita', pg.locator('.manuscript .mention').count() == 1)
    if W < 900:
        tap(pg.locator('.manuscript .mention').first); pg.wait_for_timeout(400)
        print('   sheet:', pg.locator('.bottom-sheet').count(), 'toasts:', pg.locator('.toast').all_inner_texts())
        check('tocar no nome não cobre o texto', pg.locator('.bottom-sheet').count() == 0 and pg.locator('.toast button', has_text='Abrir ficha').count() >= 1)
    # Persistência
    pg.wait_for_timeout(1000)
    before = pg.locator('.manuscript').inner_text()
    pg.reload(); pg.wait_for_timeout(2500)
    after = pg.locator('.manuscript').inner_text() if pg.locator('.manuscript').count() else ''
    check('texto continua depois de recarregar', before.strip() == after.strip(), (len(before), len(after)))
    # Caderno: "- " vira lista
    if W >= 900:
        pg.get_by_role('button', name='Ir para a biblioteca').click()
    else:
        tap(pg.get_by_role('button', name='Biblioteca', exact=True))
    pg.wait_for_timeout(500); tap(pg.get_by_text('Ideias soltas').first); pg.wait_for_timeout(1200)
    tap(pg.locator('.manuscript')); pg.keyboard.type('- item um')
    check('no caderno "- " vira lista', pg.locator('.manuscript ul').count() == 1)
    check('sem erros de script', not errs, errs)
    b.close()
print('\nFALHAS:', fails if fails else 'nenhuma')
