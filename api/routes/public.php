<?php
declare(strict_types=1);

route('GET', 'config', function () {
    json_out([
        'palette' => setting('palette', 'prisma'),
        'tagline' => setting('tagline', 'Libros que se quedan con vos.'),
        'currency' => setting('currency', 'ARS'),
        'payment_instructions' => setting('payment_instructions', ''),
        'google_client_id' => cfg('google_client_id') ?: null,
        'app_url' => cfg('app_url'),
    ]);
});

/** Catálogo con filtros: q, category, author, language, keyword, year, publisher, sort, page */
route('GET', 'books', function () {
    $where = ["status = 'published'"];
    $p = [];
    $map = ['category' => 'category', 'author' => 'author', 'language' => 'language', 'publisher' => 'publisher'];
    foreach ($map as $k => $col) {
        if (!empty($_GET[$k])) { $where[] = "$col = ?"; $p[] = $_GET[$k]; }
    }
    if (!empty($_GET['year'])) { $where[] = 'published_at >= ? AND published_at <= ?'; $p[] = $_GET['year'] . '-01-01'; $p[] = $_GET['year'] . '-12-31'; }
    if (!empty($_GET['keyword'])) { $where[] = "(',' || REPLACE(keywords, ', ', ',') || ',') LIKE ?"; $p[] = '%,' . $_GET['keyword'] . ',%'; }
    if (!empty($_GET['q'])) {
        $where[] = '(title LIKE ? OR author LIKE ? OR keywords LIKE ? OR description LIKE ?)';
        $like = '%' . $_GET['q'] . '%';
        array_push($p, $like, $like, $like, $like);
    }
    $sort = match ($_GET['sort'] ?? '') {
        'title' => 'title ASC',
        'price' => 'price ASC',
        'published' => 'published_at DESC',
        default => 'featured DESC, created_at DESC',
    };
    $sql = 'SELECT * FROM books WHERE ' . implode(' AND ', $where) . " ORDER BY $sort LIMIT 200";
    if (cfg('db')['driver'] === 'mysql') $sql = str_replace("(',' || REPLACE(keywords, ', ', ',') || ',')", "CONCAT(',', REPLACE(keywords, ', ', ','), ',')", $sql);
    json_out(['books' => array_map('public_book', all($sql, $p))]);
});

route('GET', 'facets', function () {
    $f = [];
    foreach (['category', 'author', 'language'] as $col) {
        $f[$col] = array_column(all("SELECT $col v, COUNT(*) n FROM books WHERE status = 'published' AND $col <> '' GROUP BY $col ORDER BY n DESC, $col"), 'n', 'v');
    }
    $years = [];
    $kw = [];
    foreach (all("SELECT published_at, keywords FROM books WHERE status = 'published'") as $r) {
        if ($r['published_at']) { $y = substr($r['published_at'], 0, 4); $years[$y] = ($years[$y] ?? 0) + 1; }
        foreach (array_filter(array_map('trim', explode(',', (string)$r['keywords']))) as $k) $kw[$k] = ($kw[$k] ?? 0) + 1;
    }
    krsort($years);
    arsort($kw);
    $f['year'] = $years;
    $f['keyword'] = array_slice($kw, 0, 30, true);
    json_out($f);
});

route('GET', 'book', function () {
    $b = one("SELECT * FROM books WHERE slug = ? AND status = 'published'", [$_GET['slug'] ?? '']);
    if (!$b) fail('Libro no encontrado.', 404);
    $u = current_user();
    $out = public_book($b);
    $out['owned'] = $u ? owns_book((int)$u['id'], (int)$b['id']) : false;
    $out['pending_order'] = $u ? one("SELECT ref, status, amount, currency FROM orders WHERE user_id = ? AND book_id = ? AND status = 'pending' ORDER BY id DESC", [$u['id'], $b['id']]) : null;
    $out['related'] = array_map('public_book', all(
        "SELECT * FROM books WHERE status = 'published' AND id <> ? AND (author = ? OR category = ?) ORDER BY featured DESC, created_at DESC LIMIT 6",
        [$b['id'], $b['author'], $b['category']]
    ));
    json_out($out);
});

/** Conteo de visitas que llegan desde una frase compartida */
route('POST', 'share/hit', function () {
    $key = 'hit_' . (int)in('book_id');
    if (empty($_SESSION[$key])) {
        q('UPDATE books SET share_clicks = share_clicks + 1 WHERE id = ?', [(int)in('book_id')]);
        $_SESSION[$key] = 1;
        $_SESSION['share_ref'] = substr((string)in('ref'), 0, 40);
    }
    json_out(['ok' => true]);
});

route('GET', 'quotes', function () {
    $quotes = all('SELECT q.id, q.text, q.author, q.source, b.slug FROM quotes q LEFT JOIN books b ON b.id = q.book_id WHERE q.active = 1 ORDER BY q.sort, q.id DESC LIMIT 40');
    $new = array_map('public_book', all("SELECT * FROM books WHERE status = 'published' ORDER BY created_at DESC LIMIT 5"));
    json_out(['quotes' => $quotes, 'new' => $new]);
});
