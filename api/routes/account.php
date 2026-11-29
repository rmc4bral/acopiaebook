<?php
declare(strict_types=1);

route('GET', 'auth/me', function () {
    json_out(['user' => public_user(current_user())]);
});

route('POST', 'auth/register', function () {
    $email = strtolower(in('email'));
    $pass = (string)in('password');
    $name = mb_substr(in('name'), 0, 120);
    if (!filter_var($email, FILTER_VALIDATE_EMAIL)) fail('Ingresá un correo válido.');
    if (strlen($pass) < 8) fail('La contraseña debe tener al menos 8 caracteres.');
    if (one('SELECT id FROM users WHERE email = ?', [$email])) fail('Ya existe una cuenta con ese correo.', 409);
    q('INSERT INTO users (email, password_hash, name, role, created_at) VALUES (?,?,?,?,?)',
        [$email, password_hash($pass, PASSWORD_DEFAULT), $name, 'user', now()]);
    login_as((int)db()->lastInsertId());
    json_out(['user' => public_user(one('SELECT * FROM users WHERE email = ?', [$email]))]);
});

route('POST', 'auth/login', function () {
    $u = one('SELECT * FROM users WHERE email = ?', [strtolower(in('email'))]);
    $key = 'login_fail_' . md5(client_ip());
    if (($_SESSION[$key] ?? 0) >= 10) fail('Demasiados intentos. Esperá unos minutos.', 429);
    if (!$u || !$u['password_hash'] || !password_verify((string)in('password'), $u['password_hash'])) {
        $_SESSION[$key] = ($_SESSION[$key] ?? 0) + 1;
        fail('Correo o contraseña incorrectos.', 401);
    }
    unset($_SESSION[$key]);
    login_as((int)$u['id']);
    json_out(['user' => public_user($u)]);
});

route('POST', 'auth/google', function () {
    $t = google_verify((string)in('credential'));
    if (!$t) fail('No pudimos verificar tu cuenta de Google.', 401);
    $email = strtolower($t['email']);
    $u = one('SELECT * FROM users WHERE google_sub = ?', [$t['sub']]) ?: one('SELECT * FROM users WHERE email = ?', [$email]);
    if ($u) {
        q('UPDATE users SET google_sub = ?, avatar = COALESCE(avatar, ?), name = CASE WHEN name = \'\' THEN ? ELSE name END WHERE id = ?',
            [$t['sub'], $t['picture'] ?? null, $t['name'] ?? '', $u['id']]);
        $id = (int)$u['id'];
    } else {
        q('INSERT INTO users (email, google_sub, name, avatar, role, created_at) VALUES (?,?,?,?,?,?)',
            [$email, $t['sub'], $t['name'] ?? '', $t['picture'] ?? null, 'user', now()]);
        $id = (int)db()->lastInsertId();
    }
    login_as($id);
    json_out(['user' => public_user(one('SELECT * FROM users WHERE id = ?', [$id]))]);
});

route('POST', 'auth/logout', function () {
    $_SESSION = [];
    session_destroy();
    json_out(['ok' => true]);
});

route('POST', 'auth/forgot', function () {
    $u = one('SELECT * FROM users WHERE email = ?', [strtolower(in('email'))]);
    if ($u) {
        $token = bin2hex(random_bytes(24));
        q('UPDATE users SET reset_token = ?, reset_expires = ? WHERE id = ?', [hash('sha256', $token), gmdate('Y-m-d H:i:s', time() + 3600), $u['id']]);
        $link = cfg('app_url') . '/restablecer?t=' . $token;
        send_mail($u['email'], 'Restablecer contraseña', '<p>Para elegir una nueva contraseña entrá a:</p><p><a href="' . $link . '">' . $link . '</a></p><p>El enlace vence en una hora.</p>');
    }
    json_out(['ok' => true]); // misma respuesta exista o no la cuenta
});

route('POST', 'auth/reset', function () {
    $pass = (string)in('password');
    if (strlen($pass) < 8) fail('La contraseña debe tener al menos 8 caracteres.');
    $u = one('SELECT * FROM users WHERE reset_token = ? AND reset_expires > ?', [hash('sha256', (string)in('token')), now()]);
    if (!$u) fail('El enlace venció o no es válido.', 410);
    q('UPDATE users SET password_hash = ?, reset_token = NULL, reset_expires = NULL WHERE id = ?', [password_hash($pass, PASSWORD_DEFAULT), $u['id']]);
    login_as((int)$u['id']);
    json_out(['user' => public_user(one('SELECT * FROM users WHERE id = ?', [$u['id']]))]);
});

route('POST', 'profile', function () {
    $u = require_user();
    $name = mb_substr(in('name'), 0, 120);
    q('UPDATE users SET name = ? WHERE id = ?', [$name, $u['id']]);
    if (in('new_password')) {
        if ($u['password_hash'] && !password_verify((string)in('password'), $u['password_hash'])) fail('La contraseña actual no es correcta.', 401);
        if (strlen((string)in('new_password')) < 8) fail('La nueva contraseña debe tener al menos 8 caracteres.');
        q('UPDATE users SET password_hash = ? WHERE id = ?', [password_hash((string)in('new_password'), PASSWORD_DEFAULT), $u['id']]);
    }
    json_out(['user' => public_user(one('SELECT * FROM users WHERE id = ?', [$u['id']]))]);
});

/** Documento de identidad: obligatorio antes de la primera compra. Una vez usado en una compra, solo administración puede cambiarlo. */
route('POST', 'profile/document', function () {
    $u = require_user();
    $type = in('doc_type');
    $country = strtoupper(substr(in('doc_country'), 0, 2));
    $number = normalize_doc((string)in('doc_number'));
    if (!in_array($type, ['DNI', 'PASAPORTE', 'CI', 'RUT', 'CPF', 'OTRO'], true)) fail('Elegí el tipo de documento.');
    if (!preg_match('/^[A-Z]{2}$/', $country)) fail('Elegí el país emisor.');
    if (strlen($number) < 5 || strlen($number) > 20) fail('El número de documento no parece válido.');
    if ($u['doc_number']) {
        $used = one('SELECT id FROM codes WHERE user_id = ?', [$u['id']]) ?: one("SELECT id FROM orders WHERE user_id = ? AND status <> 'cancelled'", [$u['id']]);
        if ($used) fail('Tu documento ya está vinculado a compras. Para cambiarlo escribinos.', 409);
    }
    $dupe = one('SELECT id FROM users WHERE doc_country = ? AND doc_type = ? AND doc_number = ? AND id <> ?', [$country, $type, $number, $u['id']]);
    if ($dupe) fail('Ese documento ya está asociado a otra cuenta.', 409);
    q('UPDATE users SET doc_type = ?, doc_country = ?, doc_number = ?, doc_set_at = ? WHERE id = ?', [$type, $country, $number, now(), $u['id']]);
    json_out(['user' => public_user(one('SELECT * FROM users WHERE id = ?', [$u['id']]))]);
});

route('POST', 'orders', function () {
    $u = require_user();
    require_document($u);
    $b = one("SELECT * FROM books WHERE id = ? AND status = 'published'", [(int)in('book_id')]);
    if (!$b) fail('Libro no disponible.', 404);
    if (owns_book((int)$u['id'], (int)$b['id'])) fail('Ya tenés este libro en tu biblioteca.', 409);
    $pending = one("SELECT * FROM orders WHERE user_id = ? AND book_id = ? AND status = 'pending'", [$u['id'], $b['id']]);
    if ($pending) json_out(['order' => $pending, 'existing' => true]);
    $ref = 'A' . strtoupper(b32(random_bytes(8), 7));
    $free = (float)$b['price'] <= 0;
    q('INSERT INTO orders (ref, user_id, book_id, amount, currency, status, share_ref, created_at, paid_at) VALUES (?,?,?,?,?,?,?,?,?)',
        [$ref, $u['id'], $b['id'], $b['price'], $b['currency'], $free ? 'paid' : 'pending', $_SESSION['share_ref'] ?? (in('ref') ?: null), now(), $free ? now() : null]);
    $orderId = (int)db()->lastInsertId();
    $code = null;
    if ($free) $code = issue_code($u, (int)$b['id'], $orderId)['code'];
    json_out(['order' => one('SELECT * FROM orders WHERE id = ?', [$orderId]), 'code' => $code]);
});

route('GET', 'orders/mine', function () {
    $u = require_user();
    $rows = all('SELECT o.ref, o.amount, o.currency, o.status, o.created_at, o.paid_at, b.title, b.slug, b.id book_id, c.code, c.status code_status
                 FROM orders o JOIN books b ON b.id = o.book_id LEFT JOIN codes c ON c.order_id = o.id
                 WHERE o.user_id = ? ORDER BY o.id DESC', [$u['id']]);
    // Códigos emitidos manualmente (sin pedido)
    $loose = all('SELECT c.code, c.status code_status, c.created_at, b.title, b.slug, b.id book_id FROM codes c JOIN books b ON b.id = c.book_id
                  WHERE c.user_id = ? AND c.order_id IS NULL ORDER BY c.id DESC', [$u['id']]);
    json_out(['orders' => $rows, 'codes' => $loose]);
});

route('POST', 'codes/redeem', function () {
    $u = require_user();
    require_document($u);
    json_out(redeem_code($u, (string)in('code')));
});

route('GET', 'library', function () {
    $u = require_user();
    $rows = all('SELECT b.*, l.created_at added_at, p.page last_page, p.total, p.updated_at read_at
                 FROM library l JOIN books b ON b.id = l.book_id LEFT JOIN progress p ON p.user_id = l.user_id AND p.book_id = l.book_id
                 WHERE l.user_id = ? ORDER BY COALESCE(p.updated_at, l.created_at) DESC', [$u['id']]);
    json_out(['books' => array_map(function ($r) {
        $b = public_book($r);
        $b['last_page'] = (int)($r['last_page'] ?? 0);
        $b['progress'] = ($r['total'] ?? 0) > 0 ? round(((int)$r['last_page'] / (int)$r['total']) * 100) : 0;
        return $b;
    }, $rows)]);
});
