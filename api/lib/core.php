<?php
declare(strict_types=1);

function cfg(?string $key = null)
{
    static $c = null;
    if ($c === null) {
        $file = __DIR__ . '/../config.php';
        if (!is_file($file) && getenv('ACOPIA_TEST')) $file = __DIR__ . '/../config.sample.php';
        if (!is_file($file)) {
            json_out(['error' => 'Falta api/config.php (copiá config.sample.php).'], 500);
        }
        $c = require $file;
        if (getenv('ACOPIA_MYSQL_DB')) {           // pruebas automáticas contra MySQL
            $c['db'] = ['driver' => 'mysql', 'host' => 'localhost', 'name' => getenv('ACOPIA_MYSQL_DB'), 'user' => getenv('ACOPIA_MYSQL_USER'), 'pass' => getenv('ACOPIA_MYSQL_PASS')];
        } elseif (getenv('ACOPIA_DB_PATH')) {      // pruebas automáticas con SQLite
            $c['db']['driver'] = 'sqlite';
            $c['db']['path'] = getenv('ACOPIA_DB_PATH');
        }
        if (getenv('ACOPIA_STORAGE')) {
            $c['storage_dir'] = getenv('ACOPIA_STORAGE');
            $c['covers_dir'] = getenv('ACOPIA_STORAGE') . '/covers';
        }
    }
    return $key === null ? $c : ($c[$key] ?? null);
}

function db(): PDO
{
    static $pdo = null;
    if ($pdo) return $pdo;
    $d = cfg('db');
    if ($d['driver'] === 'sqlite') {
        $pdo = new PDO('sqlite:' . $d['path']);
        $pdo->exec('PRAGMA foreign_keys = ON; PRAGMA journal_mode = WAL;');
    } else {
        $pdo = new PDO(
            "mysql:host={$d['host']};dbname={$d['name']};charset=utf8mb4",
            $d['user'],
            $d['pass']
        );
    }
    $pdo->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
    $pdo->setAttribute(PDO::ATTR_DEFAULT_FETCH_MODE, PDO::FETCH_ASSOC);
    $pdo->setAttribute(PDO::ATTR_EMULATE_PREPARES, false);
    return $pdo;
}

function q(string $sql, array $p = []): PDOStatement
{
    $st = db()->prepare($sql);
    $st->execute($p);
    return $st;
}
function one(string $sql, array $p = []): ?array
{
    $r = q($sql, $p)->fetch();
    return $r === false ? null : $r;
}
function all(string $sql, array $p = []): array
{
    return q($sql, $p)->fetchAll();
}
function now(): string
{
    return gmdate('Y-m-d H:i:s');
}

function json_out($data, int $code = 200): void
{
    http_response_code($code);
    header('Content-Type: application/json; charset=utf-8');
    header('Cache-Control: no-store');
    echo json_encode($data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}
function fail(string $msg, int $code = 400, array $extra = []): void
{
    json_out(['error' => $msg] + $extra, $code);
}

function body(): array
{
    static $b = null;
    if ($b !== null) return $b;
    $ct = $_SERVER['CONTENT_TYPE'] ?? '';
    if (stripos($ct, 'application/json') !== false) {
        $b = json_decode(file_get_contents('php://input') ?: '[]', true) ?: [];
    } else {
        $b = $_POST;
    }
    return $b;
}
function in(string $k, $def = '')
{
    $v = body()[$k] ?? $def;
    return is_string($v) ? trim($v) : $v;
}

function setting(string $k, $def = null)
{
    static $cache = null;
    if ($cache === null) {
        $cache = [];
        foreach (all('SELECT k, v FROM settings') as $r) $cache[$r['k']] = $r['v'];
    }
    return $cache[$k] ?? $def;
}
function setting_set(string $k, string $v): void
{
    if (one('SELECT k FROM settings WHERE k = ?', [$k])) q('UPDATE settings SET v = ? WHERE k = ?', [$v, $k]);
    else q('INSERT INTO settings (k, v) VALUES (?, ?)', [$k, $v]);
}

function client_ip(): string
{
    return substr($_SERVER['HTTP_X_FORWARDED_FOR'] ?? $_SERVER['REMOTE_ADDR'] ?? '', 0, 60);
}

function slugify(string $s): string
{
    $s = iconv('UTF-8', 'ASCII//TRANSLIT//IGNORE', $s) ?: $s;
    $s = strtolower(preg_replace('/[^A-Za-z0-9]+/', '-', $s));
    return trim($s, '-') ?: 'libro';
}

function send_mail(string $to, string $subject, string $html): bool
{
    $from = cfg('mail_from');
    $name = cfg('mail_name');
    $headers = "MIME-Version: 1.0\r\nContent-Type: text/html; charset=UTF-8\r\n"
        . 'From: =?UTF-8?B?' . base64_encode($name) . "?= <$from>\r\n";
    $wrap = '<div style="font-family:Helvetica,Arial,sans-serif;font-size:15px;color:#15130f;max-width:520px">'
        . '<p style="font-size:22px;letter-spacing:.04em;margin:0 0 24px">Acopia</p>' . $html
        . '<p style="color:#8a857c;font-size:12px;margin-top:32px">Mensaje automático de ' . htmlspecialchars(cfg('app_url')) . '</p></div>';
    return @mail($to, '=?UTF-8?B?' . base64_encode($subject) . '?=', $wrap, $headers);
}

function public_book(array $b): array
{
    $b['id'] = (int)$b['id'];
    $b['pages'] = (int)$b['pages'];
    $b['price'] = (float)$b['price'];
    $b['featured'] = (int)$b['featured'];
    $b['keywords'] = array_values(array_filter(array_map('trim', explode(',', (string)$b['keywords']))));
    $b['cover_url'] = $b['cover'] ? cfg('covers_url') . '/' . $b['cover'] : null;
    unset($b['pdf_file'], $b['cover']);
    return $b;
}
