<?php
declare(strict_types=1);

/*
 * Códigos de desbloqueo: ACP-XXXX-XXXX-FFFF
 *  - XXXX-XXXX: 8 caracteres aleatorios (base32 Crockford, sin letras ambiguas)
 *  - FFFF: firma HMAC del aleatorio + cuenta + documento + libro.
 * El código queda ligado a una sola cuenta: si otra cuenta lo ingresa, la firma
 * no coincide con su documento y además el registro pertenece a otro usuario.
 */
const CODE_ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';

function b32(string $bytes, int $len): string
{
    $out = '';
    foreach (str_split($bytes) as $ch) {
        $out .= CODE_ALPHABET[ord($ch) & 31];
        if (strlen($out) >= $len) break;
    }
    return $out;
}

function code_signature(string $rand, array $user, int $bookId): string
{
    $msg = $rand . '|' . $user['id'] . '|' . $user['doc_country'] . $user['doc_type'] . $user['doc_number'] . '|' . $bookId;
    return b32(hash_hmac('sha256', $msg, (string)cfg('secret'), true), 4);
}

function issue_code(array $user, int $bookId, ?int $orderId = null): array
{
    if (!$user['doc_number']) throw new RuntimeException('El usuario no tiene documento asociado.');
    for ($i = 0; $i < 6; $i++) {
        $rand = b32(random_bytes(16), 8);
        $code = 'ACP-' . substr($rand, 0, 4) . '-' . substr($rand, 4, 4) . '-' . code_signature($rand, $user, $bookId);
        if (!one('SELECT id FROM codes WHERE code = ?', [$code])) {
            q('INSERT INTO codes (code, user_id, book_id, order_id, status, created_at) VALUES (?,?,?,?,?,?)',
                [$code, $user['id'], $bookId, $orderId, 'issued', now()]);
            return one('SELECT * FROM codes WHERE code = ?', [$code]);
        }
    }
    throw new RuntimeException('No se pudo generar un código único.');
}

function normalize_code(string $raw): string
{
    $c = strtoupper(preg_replace('/[^A-Za-z0-9]/', '', $raw));
    $c = strtr($c, ['O' => '0', 'I' => '1', 'L' => '1', 'U' => 'V']);
    if (strlen($c) === 15 && str_starts_with($c, 'ACP')) $c = substr($c, 3);
    if (strlen($c) !== 12) return '';
    return 'ACP-' . substr($c, 0, 4) . '-' . substr($c, 4, 4) . '-' . substr($c, 8, 4);
}

function log_attempt(array $user, string $code, string $reason, ?int $ownerId = null): void
{
    q('INSERT INTO code_attempts (user_id, code, reason, owner_id, ip, created_at) VALUES (?,?,?,?,?,?)',
        [$user['id'], substr($code, 0, 40), $reason, $ownerId, client_ip(), now()]);
}

function redeem_code(array $user, string $raw): array
{
    $since = gmdate('Y-m-d H:i:s', time() - 15 * 60);
    $fails = (int)one('SELECT COUNT(*) n FROM code_attempts WHERE user_id = ? AND created_at > ?', [$user['id'], $since])['n'];
    if ($fails >= 8) fail('Demasiados intentos fallidos. Probá de nuevo en 15 minutos.', 429);

    $code = normalize_code($raw);
    if ($code === '') {
        log_attempt($user, $raw, 'formato');
        fail('El formato del código no es válido. Debe verse como ACP-XXXX-XXXX-XXXX.');
    }
    $row = one('SELECT * FROM codes WHERE code = ?', [$code]);
    if (!$row) {
        log_attempt($user, $code, 'inexistente');
        fail('Ese código no existe. Revisá que esté bien escrito.');
    }
    if ((int)$row['user_id'] !== (int)$user['id']) {
        log_attempt($user, $code, 'otra_cuenta', (int)$row['user_id']);
        fail('Este código está asociado a otra cuenta y documento. No puede usarse aquí.', 403);
    }
    $rand = substr(str_replace('-', '', substr($code, 4)), 0, 8);
    if (!hash_equals(code_signature($rand, $user, (int)$row['book_id']), substr($code, -4))) {
        log_attempt($user, $code, 'firma');
        fail('El código no coincide con el documento de esta cuenta.', 403);
    }
    if ($row['status'] === 'revoked') fail('Este código fue anulado. Escribinos si creés que es un error.', 410);
    $book = one('SELECT id, slug, title FROM books WHERE id = ?', [$row['book_id']]);
    if ($row['status'] === 'redeemed') {
        return ['already' => true, 'book' => $book];
    }
    db()->beginTransaction();
    q('UPDATE codes SET status = ?, redeemed_at = ? WHERE id = ? AND status = ?', ['redeemed', now(), $row['id'], 'issued']);
    if (!one('SELECT id FROM library WHERE user_id = ? AND book_id = ?', [$user['id'], $row['book_id']])) {
        q('INSERT INTO library (user_id, book_id, code_id, created_at) VALUES (?,?,?,?)', [$user['id'], $row['book_id'], $row['id'], now()]);
    }
    db()->commit();
    return ['already' => false, 'book' => $book];
}

function owns_book(int $userId, int $bookId): bool
{
    return (bool)one('SELECT id FROM library WHERE user_id = ? AND book_id = ?', [$userId, $bookId]);
}
