<?php
declare(strict_types=1);

function start_session(): void
{
    if (session_status() === PHP_SESSION_ACTIVE) return;
    $secure = (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off')
        || (($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? '') === 'https');
    session_name('acopia_sid');
    session_set_cookie_params([
        'lifetime' => 60 * 60 * 24 * 30,
        'path' => '/',
        'secure' => $secure,
        'httponly' => true,
        'samesite' => 'Lax',
    ]);
    session_start();
}

function current_user(): ?array
{
    static $u = false;
    if ($u !== false) return $u;
    $id = $_SESSION['uid'] ?? null;
    $u = $id ? one('SELECT * FROM users WHERE id = ?', [$id]) : null;
    return $u;
}

function require_user(): array
{
    $u = current_user();
    if (!$u) fail('Iniciá sesión para continuar.', 401);
    return $u;
}
function require_admin(): array
{
    $u = require_user();
    if ($u['role'] !== 'admin') fail('Acceso solo para administración.', 403);
    return $u;
}
function require_document(array $u): void
{
    if (!$u['doc_number']) fail('Antes de tu primera compra asociá tu documento de identidad.', 409, ['need' => 'document']);
}

function login_as(int $id): void
{
    session_regenerate_id(true);
    $_SESSION['uid'] = $id;
}

function public_user(?array $u): ?array
{
    if (!$u) return null;
    $doc = $u['doc_number'] ? $u['doc_type'] . ' ' . mask_doc($u['doc_number']) : null;
    return [
        'id' => (int)$u['id'],
        'email' => $u['email'],
        'name' => $u['name'],
        'avatar' => $u['avatar'],
        'role' => $u['role'],
        'has_password' => (bool)$u['password_hash'],
        'google' => (bool)$u['google_sub'],
        'document' => $doc ? ['label' => $doc, 'type' => $u['doc_type'], 'country' => $u['doc_country']] : null,
        'created_at' => $u['created_at'],
    ];
}

function mask_doc(string $n): string
{
    $len = strlen($n);
    return $len <= 3 ? $n : str_repeat('•', max(0, $len - 3)) . substr($n, -3);
}

function normalize_doc(string $n): string
{
    return strtoupper(preg_replace('/[^A-Za-z0-9]/', '', $n));
}

/** Verifica el ID token de Google Identity Services contra el endpoint oficial. */
function google_verify(string $credential): ?array
{
    $cid = cfg('google_client_id');
    if (!$cid || !$credential) return null;
    $url = 'https://oauth2.googleapis.com/tokeninfo?id_token=' . urlencode($credential);
    $ch = curl_init($url);
    curl_setopt_array($ch, [CURLOPT_RETURNTRANSFER => true, CURLOPT_TIMEOUT => 10]);
    $res = curl_exec($ch);
    $code = curl_getinfo($ch, CURLINFO_HTTP_CODE);
    curl_close($ch);
    if ($code !== 200 || !$res) return null;
    $t = json_decode($res, true);
    if (!$t || ($t['aud'] ?? '') !== $cid) return null;
    if (!in_array($t['iss'] ?? '', ['accounts.google.com', 'https://accounts.google.com'], true)) return null;
    if (($t['email_verified'] ?? '') !== 'true' && ($t['email_verified'] ?? false) !== true) return null;
    if ((int)($t['exp'] ?? 0) < time()) return null;
    return $t;
}
