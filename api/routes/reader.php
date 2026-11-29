<?php
declare(strict_types=1);

function reader_book(array $u, int $bookId): array
{
    $b = one('SELECT * FROM books WHERE id = ?', [$bookId]);
    if (!$b) fail('Libro no encontrado.', 404);
    if ($u['role'] !== 'admin' && !owns_book((int)$u['id'], $bookId)) fail('Este libro no está desbloqueado en tu cuenta.', 403);
    return $b;
}

/** Entrega el PDF solo a quien lo tiene desbloqueado. El archivo vive en una carpeta privada. */
route('GET', 'reader/pdf', function () {
    $u = require_user();
    $b = reader_book($u, (int)($_GET['book'] ?? 0));
    $path = cfg('storage_dir') . '/pdfs/' . basename((string)$b['pdf_file']);
    if (!$b['pdf_file'] || !is_file($path)) fail('El archivo del libro no está disponible.', 404);
    session_write_close();
    header('Content-Type: application/pdf');
    header('Content-Length: ' . filesize($path));
    header('Content-Disposition: inline; filename="acopia-' . $b['slug'] . '.pdf"');
    header('Cache-Control: private, no-store');
    header('X-Robots-Tag: noindex');
    readfile($path);
    exit;
});

route('GET', 'reader/state', function () {
    $u = require_user();
    $b = reader_book($u, (int)($_GET['book'] ?? 0));
    $p = one('SELECT page, total, reminder FROM progress WHERE user_id = ? AND book_id = ?', [$u['id'], $b['id']]);
    $hl = all('SELECT id, page, text, color, note, rects, created_at FROM highlights WHERE user_id = ? AND book_id = ? ORDER BY page, id', [$u['id'], $b['id']]);
    foreach ($hl as &$h) { $h['id'] = (int)$h['id']; $h['page'] = (int)$h['page']; $h['rects'] = json_decode($h['rects'], true) ?: []; }
    $bm = all('SELECT id, page, label, created_at FROM bookmarks WHERE user_id = ? AND book_id = ? ORDER BY page', [$u['id'], $b['id']]);
    foreach ($bm as &$m) { $m['id'] = (int)$m['id']; $m['page'] = (int)$m['page']; }
    json_out([
        'book' => public_book($b),
        'page' => (int)($p['page'] ?? 1),
        'reminder' => $p['reminder'] ?? null,
        'highlights' => $hl,
        'bookmarks' => $bm,
        'license' => trim(($u['name'] ?: $u['email']) . ($u['doc_number'] ? ' · ' . $u['doc_type'] . ' ' . mask_doc($u['doc_number']) : '')),
    ]);
});

function upsert_progress(int $uid, int $bid, array $set): void
{
    $row = one('SELECT user_id FROM progress WHERE user_id = ? AND book_id = ?', [$uid, $bid]);
    if ($row) {
        $cols = implode(', ', array_map(fn($k) => "$k = ?", array_keys($set)));
        q("UPDATE progress SET $cols, updated_at = ? WHERE user_id = ? AND book_id = ?", [...array_values($set), now(), $uid, $bid]);
    } else {
        $set += ['page' => 1, 'total' => 0];
        $cols = implode(', ', array_keys($set));
        $qs = implode(', ', array_fill(0, count($set), '?'));
        q("INSERT INTO progress (user_id, book_id, $cols, updated_at) VALUES (?, ?, $qs, ?)", [$uid, $bid, ...array_values($set), now()]);
    }
}

route('POST', 'reader/progress', function () {
    $u = require_user();
    $b = reader_book($u, (int)in('book_id'));
    upsert_progress((int)$u['id'], (int)$b['id'], ['page' => max(1, (int)in('page')), 'total' => max(0, (int)in('total'))]);
    json_out(['ok' => true]);
});

route('POST', 'reader/reminder', function () {
    $u = require_user();
    $b = reader_book($u, (int)in('book_id'));
    $r = in('reminder');
    if ($r !== '' && !preg_match('/^(daily|weekdays|weekend)@([01]\d|2[0-3]):[0-5]\d$/', $r)) fail('Recordatorio inválido.');
    upsert_progress((int)$u['id'], (int)$b['id'], ['reminder' => $r ?: null]);
    json_out(['ok' => true]);
});

route('POST', 'reader/highlight', function () {
    $u = require_user();
    $b = reader_book($u, (int)in('book_id'));
    $rects = body()['rects'] ?? [];
    if (!is_array($rects) || !$rects || count($rects) > 200) fail('Selección inválida.');
    $clean = [];
    foreach ($rects as $r) {
        $clean[] = array_map(fn($v) => round(max(0, min(1, (float)$v)), 5), [$r[0] ?? 0, $r[1] ?? 0, $r[2] ?? 0, $r[3] ?? 0]);
    }
    $color = in_array(in('color'), ['a', 'b', 'c', 'd'], true) ? in('color') : 'a';
    q('INSERT INTO highlights (user_id, book_id, page, text, color, note, rects, created_at) VALUES (?,?,?,?,?,?,?,?)',
        [$u['id'], $b['id'], max(1, (int)in('page')), mb_substr((string)in('text'), 0, 4000), $color, mb_substr((string)in('note'), 0, 4000) ?: null, json_encode($clean), now()]);
    json_out(['id' => (int)db()->lastInsertId()]);
});

route('POST', 'reader/highlight/update', function () {
    $u = require_user();
    $h = one('SELECT * FROM highlights WHERE id = ? AND user_id = ?', [(int)in('id'), $u['id']]);
    if (!$h) fail('Resaltado no encontrado.', 404);
    $color = in_array(in('color'), ['a', 'b', 'c', 'd'], true) ? in('color') : $h['color'];
    $note = array_key_exists('note', body()) ? (mb_substr((string)in('note'), 0, 4000) ?: null) : $h['note'];
    q('UPDATE highlights SET color = ?, note = ? WHERE id = ?', [$color, $note, $h['id']]);
    json_out(['ok' => true]);
});

route('POST', 'reader/highlight/delete', function () {
    $u = require_user();
    q('DELETE FROM highlights WHERE id = ? AND user_id = ?', [(int)in('id'), $u['id']]);
    json_out(['ok' => true]);
});

route('POST', 'reader/bookmark', function () {
    $u = require_user();
    $b = reader_book($u, (int)in('book_id'));
    $page = max(1, (int)in('page'));
    $ex = one('SELECT id FROM bookmarks WHERE user_id = ? AND book_id = ? AND page = ?', [$u['id'], $b['id'], $page]);
    if ($ex) {
        q('DELETE FROM bookmarks WHERE id = ?', [$ex['id']]);
        json_out(['on' => false]);
    }
    q('INSERT INTO bookmarks (user_id, book_id, page, label, created_at) VALUES (?,?,?,?,?)', [$u['id'], $b['id'], $page, mb_substr((string)in('label'), 0, 190), now()]);
    json_out(['on' => true, 'id' => (int)db()->lastInsertId()]);
});
