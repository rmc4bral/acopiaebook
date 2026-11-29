"""Prueba la vista previa de GitHub Pages (/docs) servida como sitio estático en una subcarpeta, sin PHP.
Uso: cd frontend && npm run build:pages && cd .. && python3 tests/pages_test.py
"""
import os, subprocess, sys, time
sys.path.insert(0, os.path.dirname(__file__))
from playwright.sync_api import sync_playwright
from ui_test import AUDIT

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PORT = 8780
BASE = f'http://127.0.0.1:{PORT}/docs/'
ok = fail = 0


def check(name, cond, extra=''):
    global ok, fail
    if cond: ok += 1; print(f'  ✓ {name}')
    else: fail += 1; print(f'  ✗ {name} {extra}')


def login(page, email, pw):
    page.goto(BASE + '#/ingresar')
    page.fill('input[type=email]', email)
    page.fill('input[type=password]', pw)
    page.click('form button.btn-primary')
    page.wait_for_function("location.hash.startsWith('#/cuenta')", timeout=8000)


def run(br):
    for vp_name, vp in [('escritorio', {'width': 1440, 'height': 900}), ('celular', {'width': 390, 'height': 844})]:
        print(f'Pantallas · {vp_name}')
        ctx = br.new_context(viewport=vp, has_touch=vp_name == 'celular')
        page = ctx.new_page()
        errors = []
        page.on('pageerror', lambda e: errors.append(str(e)))
        page.on('console', lambda m: m.type == 'error' and errors.append(m.text))
        for s in ['', '#/tienda', '#/libro/manual-de-lectura-lenta', '#/ingresar', '#/tienda?keyword=relatos']:
            page.goto(BASE + s); page.wait_for_timeout(900)
            a = page.evaluate(AUDIT)
            issues = [k for k in ('overflowX',) if a[k]] + (['controles nativos'] if a['native'] else []) + ([] if a['fill'] else ['alto'])
            check(s or 'landing', not issues, issues)
        page.goto(BASE + '#/tienda'); page.wait_for_selector('.bcard'); page.wait_for_timeout(700)
        n = page.locator('.bcard').count()
        check('catálogo con 3 libros', n == 3, n)
        imgs = page.evaluate("[...document.querySelectorAll('.bcard img')].every(i => i.complete && i.naturalWidth > 0)")
        check('portadas cargan desde la subcarpeta', imgs)
        check('sin errores de consola', not errors, errors[:3])
        ctx.close()

    print('Flujo completo con códigos')
    ctx = br.new_context(viewport={'width': 1280, 'height': 860})
    page = ctx.new_page()
    errs = []
    page.on('pageerror', lambda e: errs.append(str(e)))
    # Ana compra un libro pago
    page.goto(BASE + '#/ingresar?m=registro')
    page.fill('input[autocomplete=name]', 'Ana')
    page.fill('input[type=email]', 'ana@test.com')
    page.fill('input[type=password]', 'clave-ana-1')
    page.click('form button.btn-primary')
    page.wait_for_function("location.hash.startsWith('#/cuenta')", timeout=8000)
    page.goto(BASE + '#/libro/manual-de-lectura-lenta')
    page.click('.buybar .btn-primary')
    page.fill('.sheet input[placeholder="Sin puntos ni espacios"]', '30123456')
    page.click('.sheet form button.btn-primary')
    page.wait_for_selector('text=Confirmar pedido')
    page.click('.sheet .btn-primary')
    page.wait_for_selector('.paybox')
    check('pedido creado con instrucciones de pago', True)
    page.click('.sheet-head [aria-label="Cerrar"]')
    page.goto(BASE + '#/cuenta/perfil'); page.click('text=Cerrar sesión'); page.wait_for_function("location.hash === '#/'"); page.wait_for_timeout(300)
    # el admin confirma el pago
    login(page, 'admin@acopia.demo', 'acopia-demo')
    page.goto(BASE + '#/admin/pedidos')
    page.click('text=Confirmar pago')
    page.wait_for_selector('.toast >> text=/Pago confirmado/')
    page.click('.seg button:has-text("Pagados")')
    page.wait_for_selector('.row .mono >> text=/ACP-/')
    code = page.locator('.row .mono').filter(has_text='ACP-').first.inner_text().split()[0]
    check('admin confirma pago y emite código', code.startswith('ACP-'), code)
    page.goto(BASE + '#/cuenta/perfil'); page.click('text=Cerrar sesión'); page.wait_for_function("location.hash === '#/'"); page.wait_for_timeout(300)
    # Beto intenta usar el código de Ana
    page.goto(BASE + '#/ingresar?m=registro')
    page.fill('input[type=email]', 'beto@test.com'); page.fill('input[type=password]', 'clave-beto-1')
    page.click('form button.btn-primary')
    page.wait_for_function("location.hash.startsWith('#/cuenta')")
    page.goto(BASE + '#/cuenta/canjear')
    page.fill('input[placeholder="Sin puntos ni espacios"]', 'AB998877')
    page.click('form button.btn-primary')
    page.wait_for_selector('input[placeholder="ACP-XXXX-XXXX-XXXX"]')
    page.fill('input[placeholder="ACP-XXXX-XXXX-XXXX"]', code)
    page.click('form button.btn-primary')
    page.wait_for_selector('.field-error')
    check('código de Ana rechazado en la cuenta de Beto', 'otra cuenta' in page.inner_text('.field-error'))
    page.goto(BASE + '#/cuenta/perfil'); page.click('text=Cerrar sesión'); page.wait_for_function("location.hash === '#/'"); page.wait_for_timeout(300)
    # Ana canjea y lee
    login(page, 'ana@test.com', 'clave-ana-1')
    page.goto(BASE + '#/cuenta/canjear')
    page.fill('input[placeholder="ACP-XXXX-XXXX-XXXX"]', code)
    page.click('form button.btn-primary')
    page.wait_for_selector('text=Empezar a leer')
    check('Ana canjea su código', True)
    page.click('text=Empezar a leer')
    page.wait_for_selector('.pv-text span', timeout=15000)
    check('lector abre el PDF desde Pages', True)
    page.evaluate("document.querySelector('[data-page=\"2\"]').scrollIntoView()")
    page.wait_for_selector('[data-page="2"] .pv-text span', timeout=10000)
    page.evaluate("""() => { const s = [...document.querySelectorAll('[data-page="2"] .pv-text span')].filter(x => x.textContent.trim().length > 10)[0];
      const r = document.createRange(); r.selectNodeContents(s); getSelection().removeAllRanges(); getSelection().addRange(r) }""")
    page.wait_for_selector('.selbar'); page.click('.selbar .swatch.hl-a')
    page.wait_for_selector('[data-page="2"] .hl.hl-a')
    check('resaltado guardado', True)
    page.reload(); page.wait_for_selector('[data-page="2"] .hl.hl-a', timeout=15000)
    check('resaltado persiste al recargar', True)
    page.evaluate("document.querySelector('[data-page=\"2\"] .hl.hl-a').scrollIntoView({block: 'center'})"); page.wait_for_timeout(400)
    page.click('[data-page="2"] .hl.hl-a', force=True)
    page.click('.selbar [aria-label="Compartir"]')
    page.wait_for_selector('.share canvas'); page.wait_for_timeout(1000)
    w = page.evaluate("document.querySelector('.share canvas').width")
    check('imagen para compartir generada', w == 1080)
    check('sin errores JS en el flujo', not errs, errs[:3])
    ctx.close()


def main():
    srv = subprocess.Popen([sys.executable, '-m', 'http.server', str(PORT), '--bind', '127.0.0.1'], cwd=ROOT, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    time.sleep(0.8)
    try:
        with sync_playwright() as p:
            br = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
            run(br)
            br.close()
    finally:
        srv.terminate()
    print(f'\n{ok} correctas · {fail} fallidas')
    sys.exit(1 if fail else 0)


if __name__ == '__main__':
    main()
