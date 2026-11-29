<?php
declare(strict_types=1);

route('GET', 'admin/stats', function () {
    require_admin();
    $n = fn($sql, $p = []) => (int)(one($sql, $p)['n'] ?? 0);
    $since = gmdate('Y-m-d H:i:s', time() - 30 * 86400);
    json_out([
        'books' => $n("SELECT COUNT(*) n FROM books WHERE status = 'published'"),
        'drafts' => $n("SELECT COUNT(*) n FROM books WHERE status = 'draft'"),
        'users' => $n('SELECT COUNT(*) n FROM users'),
        'pending' => $n("SELECT COUNT(*) n FROM orders WHERE status = 'pending'"),
        'sales30' => $n("SELECT COUNT(*) n FROM orders WHERE status = 'paid' AND paid_at > ?", [$since]),
        'revenue30' => (float)(one("SELECT COALESCE(SUM(amount),0) n FROM orders WHERE status = 'paid' AND paid_at > ?", [$since])['n'] ?? 0),
        'redeemed' => $n("SELECT COUNT(*) n FROM codes WHERE status = 'redeemed'"),
        'blocked' => $n("SELECT COUNT(*) n FROM code_attempts WHERE reason IN ('otra_cuenta','firma')"),
        'share_clicks' => $n('SELECT COALESCE(SUM(share_clicks),0) n FROM books'),
    ]);
});

route('GET', 'admin/books', function () {
    require_admin();
    $rows = all('SELECT b.*, (SELECT COUNT(*) FROM library l WHERE l.book_id = b.id) readers FROM books b ORDER BY b.updated_at DESC');
    json_out(['books' => array_map(function ($r) {
        $b = public_book($r);
        $b['has_pdf'] = (bool)$r['pdf_file'];
        $b['readers'] = (int)$r['readers'];
        return $b;
    }, $rows)]);
});

function save_upload_cover(int $id): ?string
{
    $dir = cfg('covers_dir');
    if (!is_dir($dir)) mkdir($dir, 0755, true);
    $data = null;
    if (!empty($_FILES['cover']['tmp_name']) && is_uploaded_file($_FILES['cover']['tmp_name'])) {
        $data = file_get_contents($_FILES['cover']['tmp_name']);
    } elseif (preg_match('#^data:image/(jpeg|png|webp);base64,#', (string)in('cover_data'))) {
        $data = base64_decode(substr((string)in('cover_data'), strpos((string)in('cover_data'), ',') + 1));
    }
    if (!$data) return null;
    if (strlen($data) > 8 * 1024 * 1024) fail('La portada supera 8 MB.');
    $info = @getimagesizefromstring($data);
    $ext = ['image/jpeg' => 'jpg', 'image/png' => 'png', 'image/webp' => 'webp'][$info['mime'] ?? ''] ?? null;
    if (!$ext) fail('La portada debe ser JPG, PNG o WEBP.');
    $name = 'b' . $id . '-' . bin2hex(random_bytes(4)) . '.' . $ext;
    file_put_contents($dir . '/' . $name, $data);
    return $name;
}

route('POST', 'admin/books/save', function () {
    require_admin();
    $id = (int)in('id');
    $title = in('title');
    $author = in('author');
    if ($title === '' || $author === '') fail('Título y autor son obligatorios.');
    $date = in('published_at');
    if ($date !== '' && !preg_match('/^\d{4}-\d{2}-\d{2}$/', $date)) fail('Fecha de publicación inválida.');
    $kw = implode(',', array_unique(array_filter(array_map(fn($k) => mb_substr(trim($k), 0, 40), explode(',', (string)in('keywords'))))));
    $fields = [
        'title' => mb_substr($title, 0, 255),
        'subtitle' => mb_substr(in('subtitle'), 0, 255),
        'author' => mb_substr($author, 0, 190),
        'description' => (string)in('description'),
        'keywords' => $kw,
        'category' => mb_substr(in('category'), 0, 120),
        'language' => mb_substr(in('language', 'Español'), 0, 40),
        'pages' => max(0, (int)in('pages')),
        'published_at' => $date ?: null,
        'publisher' => mb_substr(in('publisher'), 0, 190),
        'isbn' => mb_substr(in('isbn'), 0, 40),
        'price' => max(0, round((float)str_replace(',', '.', (string)in('price')), 2)),
        'currency' => strtoupper(substr(in('currency', 'ARS'), 0, 3)),
        'status' => in('status') === 'published' ? 'published' : 'draft',
        'featured' => in('featured') === '1' ? 1 : 0,
    ];
    // slug único
    $base = slugify(in('slug') ?: $title);
    $slug = $base;
    for ($i = 2; one('SELECT id FROM books WHERE slug = ? AND id <> ?', [$slug, $id]); $i++) $slug = "$base-$i";
    $fields['slug'] = $slug;
    $fields['updated_at'] = now();

    if ($id) {
        $old = one('SELECT * FROM books WHERE id = ?', [$id]);
        if (!$old) fail('Libro no encontrado.', 404);
        $sets = implode(', ', array_map(fn($k) => "$k = ?", array_keys($fields)));
        q("UPDATE books SET $sets WHERE id = ?", [...array_values($fields), $id]);
    } else {
        $fields['created_at'] = now();
        $cols = implode(', ', array_keys($fields));
        q("INSERT INTO books ($cols) VALUES (" . implode(',', array_fill(0, count($fields), '?')) . ')', array_values($fields));
        $id = (int)db()->lastInsertId();
        $old = null;
    }

    // PDF
    if (!empty($_FILES['pdf']['tmp_name'])) {
        if (!is_uploaded_file($_FILES['pdf']['tmp_name']) && !getenv('ACOPIA_TEST')) fail('Subida inválida.');
        $fh = fopen($_FILES['pdf']['tmp_name'], 'rb');
        $magic = fread($fh, 5);
        fclose($fh);
        if ($magic !== '%PDF-') fail('El archivo no es un PDF válido.');
        $dir = cfg('storage_dir') . '/pdfs';
        if (!is_dir($dir)) mkdir($dir, 0750, true);
        $name = 'b' . $id . '-' . bin2hex(random_bytes(8)) . '.pdf';
        $ok = getenv('ACOPIA_TEST') ? copy($_FILES['pdf']['tmp_name'], "$dir/$name") : move_uploaded_file($_FILES['pdf']['tmp_name'], "$dir/$name");
        if (!$ok) fail('No se pudo guardar el PDF.');
        if ($old && $old['pdf_file']) @unlink($dir . '/' . $old['pdf_file']);
        q('UPDATE books SET pdf_file = ? WHERE id = ?', [$name, $id]);
    } elseif (($_FILES['pdf']['error'] ?? 4) !== 4) {
        fail('Error al subir el PDF (revisá el tamaño máximo permitido por el hosting).');
    }
    $cover = save_upload_cover($id);
    if ($cover) {
        if ($old && $old['cover']) @unlink(cfg('covers_dir') . '/' . $old['cover']);
        q('UPDATE books SET cover = ? WHERE id = ?', [$cover, $id]);
    }
    $b = one('SELECT * FROM books WHERE id = ?', [$id]);
    if ($b['status'] === 'published' && !$b['pdf_file']) {
        q("UPDATE books SET status = 'draft' WHERE id = ?", [$id]);
        $b['status'] = 'draft';
        json_out(['book' => public_book($b), 'warning' => 'Se guardó como borrador: falta el PDF.']);
    }
    json_out(['book' => public_book($b)]);
});

route('GET', 'admin/book', function () {
    require_admin();
    $b = one('SELECT * FROM books WHERE id = ?', [(int)($_GET['id'] ?? 0)]);
    if (!$b) fail('Libro no encontrado.', 404);
    $out = public_book($b);
    $out['has_pdf'] = (bool)$b['pdf_file'];
    json_out(['book' => $out]);
});

route('POST', 'admin/books/delete', function () {
    require_admin();
    $b = one('SELECT * FROM books WHERE id = ?', [(int)in('id')]);
    if (!$b) fail('Libro no encontrado.', 404);
    if (one('SELECT id FROM library WHERE book_id = ?', [$b['id']])) fail('Hay lectores con este libro: despublicalo en lugar de borrarlo.', 409);
    if ($b['pdf_file']) @unlink(cfg('storage_dir') . '/pdfs/' . $b['pdf_file']);
    if ($b['cover']) @unlink(cfg('covers_dir') . '/' . $b['cover']);
    q('DELETE FROM codes WHERE book_id = ?', [$b['id']]);
    q('DELETE FROM orders WHERE book_id = ?', [$b['id']]);
    q('DELETE FROM books WHERE id = ?', [$b['id']]);
    json_out(['ok' => true]);
});

route('GET', 'admin/orders', function () {
    require_admin();
    $status = $_GET['status'] ?? '';
    $p = [];
    $w = '';
    if (in_array($status, ['pending', 'paid', 'cancelled'], true)) { $w = 'WHERE o.status = ?'; $p[] = $status; }
    json_out(['orders' => all("SELECT o.*, u.email, u.name, u.doc_type, u.doc_number, b.title, c.code, c.status code_status
        FROM orders o JOIN users u ON u.id = o.user_id JOIN books b ON b.id = o.book_id LEFT JOIN codes c ON c.order_id = o.id
        $w ORDER BY o.id DESC LIMIT 300", $p)]);
});

route('POST', 'admin/orders/confirm', function () {
    require_admin();
    $o = one('SELECT * FROM orders WHERE id = ?', [(int)in('id')]);
    if (!$o) fail('Pedido no encontrado.', 404);
    $existing = one('SELECT code FROM codes WHERE order_id = ?', [$o['id']]);
    if ($existing) json_out(['code' => $existing['code']]);
    $u = one('SELECT * FROM users WHERE id = ?', [$o['user_id']]);
    q("UPDATE orders SET status = 'paid', paid_at = ?, note = ? WHERE id = ?", [now(), in('note') ?: $o['note'], $o['id']]);
    $c = issue_code($u, (int)$o['book_id'], (int)$o['id']);
    $b = one('SELECT title FROM books WHERE id = ?', [$o['book_id']]);
    send_mail($u['email'], 'Tu código para «' . $b['title'] . '»',
        '<p>¡Gracias por tu compra!</p><p>Tu código de desbloqueo es:</p><p style="font-size:24px;letter-spacing:.12em;font-family:monospace">' . $c['code'] . '</p>'
        . '<p>Ingresalo en <a href="' . cfg('app_url') . '/cuenta/canjear">' . cfg('app_url') . '/cuenta/canjear</a>. Es personal: funciona solo en tu cuenta y con tu documento.</p>');
    json_out(['code' => $c['code']]);
});

route('POST', 'admin/orders/cancel', function () {
    require_admin();
    q("UPDATE orders SET status = 'cancelled' WHERE id = ? AND status = 'pending'", [(int)in('id')]);
    json_out(['ok' => true]);
});

route('GET', 'admin/codes', function () {
    require_admin();
    json_out([
        'codes' => all('SELECT c.*, u.email, u.name, b.title FROM codes c JOIN users u ON u.id = c.user_id JOIN books b ON b.id = c.book_id ORDER BY c.id DESC LIMIT 500'),
        'attempts' => all('SELECT a.*, u.email, o.email owner_email FROM code_attempts a JOIN users u ON u.id = a.user_id LEFT JOIN users o ON o.id = a.owner_id ORDER BY a.id DESC LIMIT 100'),
    ]);
});

/** Emisión manual: regalo, cortesía, venta fuera de la web. */
route('POST', 'admin/codes/issue', function () {
    require_admin();
    $u = one('SELECT * FROM users WHERE email = ?', [strtolower(in('email'))]);
    if (!$u) fail('No existe una cuenta con ese correo.', 404);
    if (!$u['doc_number']) fail('Esa cuenta todavía no asoció su documento.', 409);
    $b = one('SELECT * FROM books WHERE id = ?', [(int)in('book_id')]);
    if (!$b) fail('Libro no encontrado.', 404);
    $c = issue_code($u, (int)$b['id']);
    if (in('notify') === '1') {
        send_mail($u['email'], 'Te enviamos «' . $b['title'] . '»', '<p>Tu código de desbloqueo:</p><p style="font-size:24px;letter-spacing:.12em;font-family:monospace">' . $c['code'] . '</p><p>Canjealo en ' . cfg('app_url') . '/cuenta/canjear</p>');
    }
    json_out(['code' => $c['code']]);
});

route('POST', 'admin/codes/revoke', function () {
    require_admin();
    $c = one('SELECT * FROM codes WHERE id = ?', [(int)in('id')]);
    if (!$c) fail('Código no encontrado.', 404);
    q("UPDATE codes SET status = 'revoked' WHERE id = ?", [$c['id']]);
    if (in('remove_access') === '1') q('DELETE FROM library WHERE user_id = ? AND book_id = ? AND code_id = ?', [$c['user_id'], $c['book_id'], $c['id']]);
    json_out(['ok' => true]);
});

route('GET', 'admin/users', function () {
    require_admin();
    $rows = all('SELECT u.id, u.email, u.name, u.role, u.doc_type, u.doc_country, u.doc_number, u.google_sub, u.created_at,
                 (SELECT COUNT(*) FROM library l WHERE l.user_id = u.id) books FROM users u ORDER BY u.id DESC LIMIT 1000');
    foreach ($rows as &$r) { $r['google'] = (bool)$r['google_sub']; unset($r['google_sub']); }
    json_out(['users' => $rows]);
});

route('POST', 'admin/users/role', function () {
    $me = require_admin();
    if ((int)in('id') === (int)$me['id']) fail('No podés cambiar tu propio rol.');
    q('UPDATE users SET role = ? WHERE id = ?', [in('role') === 'admin' ? 'admin' : 'user', (int)in('id')]);
    json_out(['ok' => true]);
});

route('POST', 'admin/users/document', function () {
    require_admin();
    $id = (int)in('id');
    if (one("SELECT id FROM codes WHERE user_id = ? AND status = 'issued'", [$id])) fail('El usuario tiene códigos sin canjear: anulalos antes de cambiar su documento.', 409);
    q('UPDATE users SET doc_type = NULL, doc_country = NULL, doc_number = NULL, doc_set_at = NULL WHERE id = ?', [$id]);
    json_out(['ok' => true]);
});

route('GET', 'admin/quotes', function () {
    require_admin();
    json_out(['quotes' => all('SELECT q.*, b.title book_title FROM quotes q LEFT JOIN books b ON b.id = q.book_id ORDER BY q.sort, q.id DESC')]);
});

route('POST', 'admin/quotes/save', function () {
    require_admin();
    $text = mb_substr(in('text'), 0, 600);
    if ($text === '') fail('Escribí la cita.');
    $f = [$text, mb_substr(in('author'), 0, 190), mb_substr(in('source'), 0, 190), (int)in('book_id') ?: null, in('active', '1') === '0' ? 0 : 1, (int)in('sort')];
    if ((int)in('id')) q('UPDATE quotes SET text=?, author=?, source=?, book_id=?, active=?, sort=? WHERE id = ?', [...$f, (int)in('id')]);
    else q('INSERT INTO quotes (text, author, source, book_id, active, sort, created_at) VALUES (?,?,?,?,?,?,?)', [...$f, now()]);
    json_out(['ok' => true]);
});

route('POST', 'admin/quotes/delete', function () {
    require_admin();
    q('DELETE FROM quotes WHERE id = ?', [(int)in('id')]);
    json_out(['ok' => true]);
});

route('GET', 'admin/settings', function () {
    require_admin();
    json_out([
        'palette' => setting('palette', 'prisma'),
        'tagline' => setting('tagline', 'Libros que se quedan con vos.'),
        'currency' => setting('currency', 'ARS'),
        'payment_instructions' => setting('payment_instructions', ''),
        'google_configured' => (bool)cfg('google_client_id'),
        'app_url' => cfg('app_url'),
    ]);
});

route('POST', 'admin/settings', function () {
    require_admin();
    if (in_array(in('palette'), ['prisma', 'lima', 'papel'], true)) setting_set('palette', in('palette'));
    foreach (['tagline' => 160, 'payment_instructions' => 2000, 'currency' => 3] as $k => $max) {
        if (array_key_exists($k, body())) setting_set($k, mb_substr((string)in($k), 0, $max));
    }
    json_out(['ok' => true]);
});
