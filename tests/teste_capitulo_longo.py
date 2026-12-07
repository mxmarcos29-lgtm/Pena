# Capítulo longo (~40 mil palavras): tempo por tecla
from playwright.sync_api import sync_playwright
import time
with sync_playwright() as p:
    b=p.chromium.launch(); ctx=b.new_context(viewport={'width':1440,'height':900}); ctx.add_init_script("localStorage.setItem('escrita.debug','1')")
    pg=ctx.new_page(); pg.on('pageerror', lambda e: print('ERR', e)); pg.on('console', lambda m: print('CONSOLE', m.text[:200]) if m.type=='error' else None); pg.goto('http://localhost:4173/'); pg.wait_for_timeout(2000)
    pg.get_by_text('Meu livro').first.click(); pg.wait_for_timeout(1200)
    pg.evaluate("""()=>{const c=[];for(let i=0;i<1200;i++){c.push({type:'paragraph',content:[{type:'text',text:(i%4==1?'— ':'')+'Lorem ipsum dolor sit amet consectetur adipiscing elit sed do eiusmod tempor incididunt ut labore et dolore magna aliqua ut enim ad minim veniam.'}]})};window.escritaEditor.commands.setContent({type:'doc',content:c})}""")
    pg.wait_for_timeout(2500)
    pg.evaluate("window.escritaEditor.commands.focus('end')")
    t=time.time(); pg.keyboard.type('Testando a velocidade de digitação num capítulo longo.', delay=0); dt=time.time()-t
    pg.wait_for_timeout(1500); print('palavras:', pg.locator('.status').inner_text().split('\n')[0], '| ms por tecla: %.1f' % (dt*1000/55))
    pg.get_by_role('tab', name='Revisão').click(); pg.get_by_role('button', name='Ligar modo revisão').click(); pg.wait_for_timeout(1500)
    t=time.time(); pg.keyboard.type('Mais um pouco com a revisão ligada.', delay=0); dt=time.time()-t
    print('com revisão ligada, ms por tecla: %.1f' % (dt*1000/35))
    b.close()
