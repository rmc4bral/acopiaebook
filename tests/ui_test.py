"""Prueba de interfaz sin capturas: recorre pantallas en escritorio y celular con las 3 paletas,
verifica errores de consola, desbordes horizontales, alto aprovechado, controles nativos prohibidos,
y prueba el flujo real: registro → documento → libro gratis → lector → resaltar → compartir.
Uso: python3 tests/ui_test.py  (requiere haber hecho el build)
"""
import os, shutil, subprocess, sys, tempfile, time
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
TMP = tempfile.mkdtemp(prefix='acopia-ui-')
ENV = dict(os.environ, ACOPIA_DB_PATH=f'{TMP}/t.sqlite', ACOPIA_STORAGE=f'{TMP}/st', ACOPIA_TEST='1')
PORT = 8766
BASE = f'http://127.0.0.1:{PORT}'
ok = fail = 0


def check(name, cond, extra=''):
    global ok, fail
    if cond: ok += 1; print(f'  ✓ {name}')
    else: fail += 1; print(f'  ✗ {name} {extra}')


AUDIT = """() => {
  const out = {};
  const de = document.documentElement;
  out.overflowX = de.scrollWidth > window.innerWidth + 1;
  out.native = [...document.querySelectorAll('select, input[type=date], input[type=time], input[type=range], input[type=checkbox], input[type=radio]')]
     .filter(e => e.offsetParent !== null).map(e => e.outerHTML.slice(0, 80));
  const main = document.querySelector('.main, .landing, .auth, .reader');
  out.fill = main ? main.getBoundingClientRect().height >= window.innerHeight - 2 : false;
  // controles con borde redondeado + borde visible (cajas genéricas)
  out.boxes = [...document.querySelectorAll('button, a, div, section, article, input')].filter(e => {
    const s = getComputedStyle(e);
    return parseFloat(s.borderRadius) > 2 && parseFloat(s.borderRadius) < 40 && parseFloat(s.borderTopWidth) > 0 && s.borderTopStyle !== 'none' && e.offsetParent !== null;
  }).map(e => e.className).slice(0, 5);
  // tamaños de fuente usados (proporción)
  out.fonts = [...new Set([...document.querySelectorAll('body *')].filter(e => e.offsetParent !== null && e.childNodes.length && [...e.childNodes].some(n => n.nodeType === 3 && n.textContent.trim())).map(e => Math.round(parseFloat(getComputedStyle(e).fontSize))))].sort((a,b)=>a-b);
  // superposición con barra inferior en móvil
  const tab = document.querySelector('.tabbar');
  const foot = document.querySelector('.foot');
  out.tabOverlap = tab && foot && getComputedStyle(tab).display !== 'none' ? foot.getBoundingClientRect().bottom > tab.getBoundingClientRect().top + 1 && window.scrollY + window.innerHeight >= de.scrollHeight - 2 : false;
  return out;
}"""


def main():
    subprocess.run(['php', 'api/install.php', 'admin@acopia.app', 'clave-admin-1', '--demo'], cwd=ROOT, env=ENV, check=True, capture_output=True)
    srv = subprocess.Popen(['php', '-S', f'127.0.0.1:{PORT}', 'router.php'], cwd=ROOT, env=ENV, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    time.sleep(0.8)
    try:
        with sync_playwright() as p:
            br = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
            run(br)
            br.close()
    finally:
        srv.terminate()
        shutil.rmtree(TMP, ignore_errors=True)
    print(f'\n{ok} correctas · {fail} fallidas')
    sys.exit(1 if fail else 0)


def set_palette(admin_ctx, pal):
    page = admin_ctx.new_page()
    page.goto(BASE + '/tienda')
    page.evaluate("p => fetch('/api/?r=admin/settings', {method:'POST', headers:{'X-Acopia':'1','Content-Type':'application/json'}, body: JSON.stringify({palette:p})})", pal)
    page.close()


def run(br):
    admin = br.new_context()
    pg = admin.new_page()
    pg.goto(BASE + '/ingresar')
    pg.fill('input[type=email]', 'admin@acopia.app')
    pg.fill('input[type=password]', 'clave-admin-1')
    pg.click('form button.btn-primary')
    pg.wait_for_url('**/cuenta', timeout=8000)
    check('login admin por formulario', True)
    pg.close()

    screens = ['/', '/tienda', '/libro/manual-de-lectura-lenta', '/ingresar', '/tienda?category=Ensayo', '/cuenta', '/admin', '/admin/libros/1', '/admin/ajustes', '/admin/codigos']
    for pal in ['prisma', 'lima', 'papel']:
        set_palette(admin, pal)
        for vp_name, vp in [('escritorio', {'width': 1440, 'height': 900}), ('celular', {'width': 390, 'height': 844})]:
            print(f'Paleta {pal} · {vp_name}')
            ctx = br.new_context(viewport=vp, storage_state=admin.storage_state(), has_touch=vp_name == 'celular')
            page = ctx.new_page()
            errors = []
            page.on('console', lambda m: m.type == 'error' and errors.append(m.text))
            page.on('pageerror', lambda e: errors.append(str(e)))
            for s in screens:
                page.goto(BASE + s)
                page.wait_for_timeout(900)
                a = page.evaluate(AUDIT)
                pal_now = page.evaluate('document.documentElement.dataset.palette')
                issues = []
                if a['overflowX']: issues.append('desborde horizontal')
                if a['native']: issues.append(f"controles nativos {a['native']}")
                if not a['fill']: issues.append('no ocupa todo el alto')
                if a['boxes']: issues.append(f"cajas redondeadas {a['boxes']}")
                if pal_now != pal: issues.append(f'paleta {pal_now}')
                if a['tabOverlap']: issues.append('pie tapado por la barra inferior')
                if len(a['fonts']) > 12: issues.append(f"demasiados tamaños de fuente {a['fonts']}")
                check(f'{s}', not issues, '; '.join(issues))
            check('sin errores de consola', not errors, errors[:3])
            ctx.close()

    set_palette(admin, 'prisma')
    print('Flujo de lector (celular)')
    ctx = br.new_context(viewport={'width': 390, 'height': 844}, has_touch=True)
    page = ctx.new_page()
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.goto(BASE + '/ingresar?m=registro')
    page.fill('input[autocomplete=name]', 'Lectora')
    page.fill('input[type=email]', 'lectora@test.com')
    page.fill('input[type=password]', 'clave-lectora')
    page.click('form button.btn-primary')
    page.wait_for_url('**/cuenta', timeout=8000)
    check('registro por formulario', True)
    page.goto(BASE + '/libro/pequena-guia-de-estrellas')
    page.click('.buybar .btn-primary')
    page.wait_for_selector('.sheet')
    # documento con selects propios
    page.fill('.sheet input[placeholder="Sin puntos ni espacios"]', '27111222')
    page.click('.sheet form button.btn-primary')
    page.wait_for_selector('text=Obtener gratis', timeout=5000)
    page.click('.sheet .btn-primary')
    page.wait_for_selector('.bigcode', timeout=5000)
    code = page.inner_text('.bigcode')
    check('código emitido en pantalla', code.startswith('ACP-'), code)
    page.click('text=Canjear y leer')
    page.wait_for_url('**/leer/*', timeout=8000)
    page.wait_for_selector('.pv-text span', timeout=15000)
    check('lector abre el PDF y la capa de texto', True)
    # seleccionar texto de la página 2 programáticamente
    page.evaluate("document.querySelector('[data-page=\"2\"]').scrollIntoView()")
    page.wait_for_selector('[data-page="2"] .pv-text span', timeout=10000)
    page.evaluate("""() => {
      const spans = [...document.querySelectorAll('[data-page="2"] .pv-text span')].filter(s => s.textContent.trim().length > 10);
      const r = document.createRange(); r.selectNodeContents(spans[1]);
      const s = window.getSelection(); s.removeAllRanges(); s.addRange(r);
    }""")
    page.wait_for_selector('.selbar', timeout=3000)
    check('barra de selección aparece', True)
    page.click('.selbar .swatch.hl-c')
    page.wait_for_selector('[data-page="2"] .hl.hl-c', timeout=4000)
    check('resaltado dibujado en la página', True)
    page.evaluate("document.querySelector('.rscroll').scrollBy(0, -60)")
    page.wait_for_selector('[aria-label="Marcar página"]', timeout=4000)
    check('barras reaparecen al subir', True)
    page.click('[aria-label="Marcar página"]')
    page.wait_for_timeout(500)
    page.evaluate("document.querySelector('[data-page=\"2\"] .hl.hl-c').scrollIntoView({block: 'center'})")
    page.wait_for_timeout(400)
    page.click('[data-page="2"] .hl.hl-c', force=True)
    page.wait_for_selector('.selbar [aria-label="Compartir"]')
    box = page.evaluate("JSON.parse(JSON.stringify(document.querySelector('.selbar').getBoundingClientRect()))")
    check('barra de acciones dentro de la pantalla', box['left'] >= 0 and box['right'] <= 390, box)
    page.click('.selbar [aria-label="Compartir"]')
    page.wait_for_selector('.share canvas')
    page.wait_for_timeout(1200)
    info = page.evaluate("""() => { const c = document.querySelector('.share canvas'); const d = c.getContext('2d').getImageData(0,0,4,4).data; return {w: c.width, h: c.height, alpha: d[3]} }""")
    check('imagen 1080×1920 con fondo transparente', info['w'] == 1080 and info['h'] == 1920 and info['alpha'] == 0, info)
    page.click('.share .seg button:has-text("Aura")')
    page.wait_for_timeout(600)
    alpha = page.evaluate("document.querySelector('.share canvas').getContext('2d').getImageData(0,0,1,1).data[3]")
    check('fondo aura opaco', alpha == 255)
    page.click('.sheet-head [aria-label="Cerrar"]')
    page.click('[aria-label="Resaltados y notas"]')
    page.wait_for_selector('.rnote')
    check('panel de resaltados lista la frase', page.locator('.rnote').count() == 1)
    page.click('.sheet .seg button:has-text("Buscar")')
    page.fill('.rpanel input', 'cruz')
    page.press('.rpanel input', 'Enter')
    page.wait_for_selector('.rresult', timeout=8000)
    check('búsqueda dentro del libro', page.locator('.rresult').count() >= 1)
    a = page.evaluate(AUDIT)
    check('lector sin desborde ni controles nativos', not a['overflowX'] and not a['native'], a)
    check('lector sin errores JS', not errors, errors[:3])
    ctx.close()

    print('Alta de libro desde el panel')
    page = admin.new_page()
    errs = []
    page.on('pageerror', lambda e: errs.append(str(e)))
    page.goto(BASE + '/admin/libros/nuevo')
    page.wait_for_selector('.bform')
    page.set_input_files('input[accept="application/pdf,.pdf"]', os.path.join(ROOT, 'sql/demo/manual-de-lectura-lenta.pdf'))
    page.wait_for_function("document.querySelector('.bform-cover img')?.src?.startsWith('data:image/jpeg')", timeout=15000)
    check('portada generada desde la página 1', True)
    pages = page.input_value('input[inputmode=numeric]')
    title = page.input_value('.bform-main input >> nth=0')
    check('páginas y título leídos del PDF', pages == '5' and title == 'Manual de lectura lenta', (pages, title))
    page.fill('.bform-main input >> nth=0', 'Manual de lectura lenta · 2.ª edición')
    page.click('.bform-main .select-btn >> nth=0')  # autor: combo propio
    page.keyboard.type('Inés Aranda')
    page.keyboard.press('Enter')
    page.click('.bform-main .seg button:has-text("Publicado")')
    page.click('.bform-main button:has-text("Crear libro")')
    page.wait_for_function("/\/admin\/libros\/\d+$/.test(location.pathname)", timeout=15000)
    page.wait_for_timeout(500)
    check('libro creado y publicado', page.locator('.bform-main .seg .is-on').inner_text() == 'Publicado')
    check('panel sin errores JS', not errs, errs[:3])
    page.close()


if __name__ == '__main__':
    main()
