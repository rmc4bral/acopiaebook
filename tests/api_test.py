"""Prueba de punta a punta de la API de Acopia (sin navegador).
Uso:  python3 tests/api_test.py   (levanta un servidor PHP temporal con SQLite)
"""
import urllib.parse, http.cookiejar, json, os, shutil, subprocess, sys, tempfile, time, urllib.request, urllib.error, uuid

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
TMP = tempfile.mkdtemp(prefix='acopia-test-')
ENV = dict(os.environ, ACOPIA_DB_PATH=f'{TMP}/t.sqlite', ACOPIA_STORAGE=f'{TMP}/st', ACOPIA_TEST='1')
# Para probar contra MySQL/MariaDB:  ACOPIA_MYSQL_DB=base ACOPIA_MYSQL_USER=usuario ACOPIA_MYSQL_PASS=clave python3 tests/api_test.py
if os.environ.get('ACOPIA_MYSQL_DB'):
    print('Motor: MySQL/MariaDB')
PORT = 8765
BASE = f'http://127.0.0.1:{PORT}'
ok = fail = 0


def check(name, cond, extra=''):
    global ok, fail
    if cond: ok += 1; print(f'  ✓ {name}')
    else: fail += 1; print(f'  ✗ {name} {extra}')


class Client:
    def __init__(self):
        self.op = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(http.cookiejar.CookieJar()))

    def req(self, route, body=None, method=None, headers=None, raw=False, params=''):
        url = f'{BASE}/api/?r={route}' + urllib.parse.quote(params, safe='&=%')
        h = {'X-Acopia': '1'} if (body is not None or method == 'POST') else {}
        h.update(headers or {})
        data = None
        if isinstance(body, bytes):
            data = body
        elif body is not None:
            data = json.dumps(body).encode(); h['Content-Type'] = 'application/json'
        r = urllib.request.Request(url, data=data, headers=h, method=method or ('POST' if data is not None else 'GET'))
        try:
            res = self.op.open(r)
            content = res.read()
            return res.status, (content if raw else json.loads(content or b'{}'))
        except urllib.error.HTTPError as e:
            content = e.read()
            try: return e.code, json.loads(content)
            except Exception: return e.code, content

    def get(self, path):
        try:
            res = self.op.open(f'{BASE}{path}')
            return res.status, res.read()
        except urllib.error.HTTPError as e:
            return e.code, e.read()


def multipart(fields, files):
    b = uuid.uuid4().hex
    out = b''
    for k, v in fields.items():
        out += f'--{b}\r\nContent-Disposition: form-data; name="{k}"\r\n\r\n{v}\r\n'.encode()
    for k, (fn, data, ct) in files.items():
        out += f'--{b}\r\nContent-Disposition: form-data; name="{k}"; filename="{fn}"\r\nContent-Type: {ct}\r\n\r\n'.encode() + data + b'\r\n'
    return out + f'--{b}--\r\n'.encode(), f'multipart/form-data; boundary={b}'


def main():
    subprocess.run(['php', 'api/install.php', 'admin@acopia.app', 'clave-admin-1', '--demo'], cwd=ROOT, env=ENV, check=True, capture_output=True)
    srv = subprocess.Popen(['php', '-S', f'127.0.0.1:{PORT}', 'router.php'], cwd=ROOT, env=ENV, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    time.sleep(0.8)
    try:
        run()
    finally:
        srv.terminate()
        shutil.rmtree(TMP, ignore_errors=True)
    print(f'\n{ok} correctas · {fail} fallidas')
    sys.exit(1 if fail else 0)


def run():
    pub, a, b, adm = Client(), Client(), Client(), Client()

    print('Público')
    s, r = pub.req('books'); check('catálogo con 3 libros demo', s == 200 and len(r['books']) == 3)
    s, r = pub.req('books', params='&keyword=astronom%C3%ADa'); check('filtro por palabra clave', len(r['books']) == 1)
    s, r = pub.req('books', params='&author=Inés%20Aranda'); check('filtro por autor', len(r['books']) == 1)
    s, r = pub.req('books', params='&year=2024'); check('filtro por año', len(r['books']) == 1)
    s, r = pub.req('facets'); check('facetas', 'Ensayo' in r['category'] and '2025' in r['year'])
    s, r = pub.req('quotes'); check('citas para el sidebar', len(r['quotes']) == 6 and len(r['new']) == 3)
    s, r = pub.req('book', params='&slug=manual-de-lectura-lenta'); book1 = r; check('ficha del libro', s == 200 and r['owned'] is False)
    s, _ = pub.req('auth/register', {'email': 'x@x.com', 'password': '12345678'}, headers={'X-Acopia': '0'})
    check('CSRF: escritura sin encabezado rechazada', s == 403)
    s, _ = pub.get('/storage/pdfs/manual-de-lectura-lenta.pdf'); check('carpeta storage bloqueada', s == 403)
    s, _ = pub.get('/api/config.php'); check('config.php bloqueado', s == 403)
    s, _ = pub.req('reader/pdf', params=f'&book={book1["id"]}', raw=True); check('PDF sin sesión → 401', s == 401)

    print('Cuentas y documento')
    s, r = a.req('auth/register', {'email': 'ana@test.com', 'password': 'clave-ana-1', 'name': 'Ana'}); check('registro A', s == 200 and r['user']['email'] == 'ana@test.com')
    s, r = b.req('auth/register', {'email': 'beto@test.com', 'password': 'clave-beto-1', 'name': 'Beto'}); check('registro B', s == 200)
    s, _ = b.req('auth/register', {'email': 'ana@test.com', 'password': 'otra-clave'}); check('correo duplicado rechazado', s == 409)
    s, r = a.req('orders', {'book_id': book1['id']}); check('compra sin documento → 409', s == 409 and r.get('need') == 'document')
    s, r = a.req('profile/document', {'doc_type': 'DNI', 'doc_country': 'AR', 'doc_number': '30.123.456'}); check('documento A', s == 200 and r['user']['document']['label'].endswith('456'))
    s, _ = b.req('profile/document', {'doc_type': 'DNI', 'doc_country': 'AR', 'doc_number': '30123456'}); check('mismo documento en otra cuenta → 409', s == 409)
    s, _ = b.req('profile/document', {'doc_type': 'PASAPORTE', 'doc_country': 'UY', 'doc_number': 'AB998877'}); check('documento B', s == 200)

    print('Compra y código')
    s, r = a.req('orders', {'book_id': book1['id']}); order = r['order']; check('pedido pendiente', s == 200 and order['status'] == 'pending')
    s, r = a.req('orders', {'book_id': book1['id']}); check('no duplica pedido pendiente', r.get('existing') is True)
    s, _ = a.req('profile/document', {'doc_type': 'DNI', 'doc_country': 'AR', 'doc_number': '99999999'}); check('documento bloqueado tras comprar', s == 409)
    s, _ = adm.req('auth/login', {'email': 'admin@acopia.app', 'password': 'mala'}); check('login admin con clave errónea', s == 401)
    s, _ = adm.req('auth/login', {'email': 'admin@acopia.app', 'password': 'clave-admin-1'}); check('login admin', s == 200)
    s, _ = a.req('admin/stats'); check('usuario común no entra a admin', s == 403)
    s, r = adm.req('admin/orders', params='&status=pending'); oid = r['orders'][0]['id']; check('admin ve pedido', len(r['orders']) == 1)
    s, r = adm.req('admin/orders/confirm', {'id': oid}); code = r.get('code', ''); check('pago confirmado → código', s == 200 and code.startswith('ACP-') and len(code) == 18, r)
    s, r = adm.req('admin/orders/confirm', {'id': oid}); check('reconfirmar no emite otro código', r.get('code') == code)

    s, r = b.req('codes/redeem', {'code': code}); check('código usado en OTRA cuenta → rechazado', s == 403, r)
    s, _ = b.req('reader/pdf', params=f'&book={book1["id"]}', raw=True); check('B no puede leer el PDF', s == 403)
    s, r = a.req('codes/redeem', {'code': code.lower().replace('-', ' ')}); check('A canjea (formato flexible)', s == 200 and r['already'] is False, r)
    s, r = a.req('codes/redeem', {'code': code}); check('re-canje idempotente', s == 200 and r['already'] is True)
    s, r = b.req('codes/redeem', {'code': code}); check('sigue rechazado en B tras canjear', s == 403)
    s, r = adm.req('admin/codes'); check('intento bloqueado registrado', any(x['reason'] == 'otra_cuenta' and x['email'] == 'beto@test.com' for x in r['attempts']))
    s, r = a.req('library'); check('libro en la biblioteca de A', len(r['books']) == 1)
    s, body = a.req('reader/pdf', params=f'&book={book1["id"]}', raw=True); check('A descarga el PDF protegido', s == 200 and body[:5] == b'%PDF-')

    print('Libro gratis')
    s, r = pub.req('book', params='&slug=pequena-guia-de-estrellas'); free = r
    s, r = a.req('orders', {'book_id': free['id']}); check('gratis: código inmediato', s == 200 and r.get('code'))
    s, r = a.req('codes/redeem', {'code': r['code']}); check('gratis: canje', s == 200)

    print('Lector')
    bid = book1['id']
    s, r = a.req('reader/highlight', {'book_id': bid, 'page': 2, 'text': 'Leer es quedarse', 'color': 'b', 'rects': [[0.1, 0.2, 0.3, 0.02]]}); hid = r.get('id'); check('resaltado', s == 200 and hid)
    s, _ = a.req('reader/highlight/update', {'id': hid, 'note': 'Me encanta'}); check('nota en resaltado', s == 200)
    s, _ = b.req('reader/highlight/update', {'id': hid, 'note': 'hack'}); check('B no edita resaltado ajeno', s == 404)
    s, r = a.req('reader/bookmark', {'book_id': bid, 'page': 3}); check('marcador', r.get('on') is True)
    s, _ = a.req('reader/progress', {'book_id': bid, 'page': 4, 'total': 5}); check('progreso', s == 200)
    s, _ = a.req('reader/reminder', {'book_id': bid, 'reminder': 'weekdays@21:30'}); check('recordatorio', s == 200)
    s, _ = a.req('reader/reminder', {'book_id': bid, 'reminder': 'siempre'}); check('recordatorio inválido rechazado', s == 400)
    s, r = a.req('reader/state', params=f'&book={bid}')
    check('estado del lector completo', r['page'] == 4 and r['reminder'] == 'weekdays@21:30' and r['highlights'][0]['note'] == 'Me encanta' and r['bookmarks'][0]['page'] == 3 and 'DNI' in r['license'])
    s, r = a.req('library'); check('progreso en biblioteca', r['books'][-1]['progress'] in (80, 100) or any(x['progress'] == 80 for x in r['books']))

    print('Administración')
    pdf = open(os.path.join(ROOT, 'sql/demo/cartografia-del-viento.pdf'), 'rb').read()
    body, ct = multipart({'title': 'Libro Nuevo de Prueba', 'author': 'Autora Test', 'keywords': 'uno, dos', 'category': 'Ensayo', 'language': 'Español',
                          'pages': '4', 'published_at': '2026-01-15', 'price': '1500', 'currency': 'ARS', 'status': 'published', 'featured': '1'},
                         {'pdf': ('x.pdf', pdf, 'application/pdf')})
    s, r = adm.req('admin/books/save', body, headers={'Content-Type': ct}); nb = r.get('book', {}); check('alta de libro con PDF', s == 200 and nb.get('status') == 'published', r)
    body, ct = multipart({'title': 'Falso', 'author': 'X'}, {'pdf': ('x.pdf', b'hola no soy pdf', 'application/pdf')})
    s, r = adm.req('admin/books/save', body, headers={'Content-Type': ct}); check('PDF inválido rechazado', s == 400)
    s, r = pub.req('books', params='&keyword=dos'); check('palabra clave nueva filtrable', len(r['books']) == 1)
    s, r = adm.req('admin/codes/issue', {'email': 'beto@test.com', 'book_id': nb['id'], 'notify': '0'}); gift = r.get('code'); check('emisión manual', s == 200 and gift)
    s, _ = a.req('codes/redeem', {'code': gift}); check('código regalado de B no sirve en A', s == 403)
    s, _ = b.req('codes/redeem', {'code': gift}); check('B canjea su regalo', s == 200)
    s, r = adm.req('admin/settings', {'palette': 'lima', 'tagline': 'Prueba'}); s, r = pub.req('config'); check('ajuste de paleta', r['palette'] == 'lima')
    s, r = adm.req('admin/quotes/save', {'text': 'Nueva cita', 'author': 'Yo', 'book_id': nb['id']}); s, r = pub.req('quotes'); check('cita vinculada a libro', any(q['slug'] for q in r['quotes']))
    s, r = adm.req('admin/stats'); check('estadísticas', r['blocked'] >= 2 and r['redeemed'] >= 3, r)
    s, _ = adm.req('admin/books/delete', {'id': bid}); check('no borra libro con lectores', s == 409)
    s, _ = pub.req('share/hit', {'book_id': bid, 'ref': 'frase'}); s, r = adm.req('admin/books'); check('conteo de visitas por frase', any(x['share_clicks'] == 1 for x in r['books']))
    s, _ = a.req('auth/logout', {}); s, r = a.req('auth/me'); check('cierre de sesión', r['user'] is None)


if __name__ == '__main__':
    main()
