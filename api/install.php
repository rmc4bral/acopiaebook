<?php
/*
 * Instalador de Acopia.
 *  CLI:  php api/install.php admin@correo.com "clave-segura" [--demo]
 *  Web:  https://tu-dominio/api/install.php  (solo funciona si todavía no hay administrador)
 * Luego de instalar en Hostinger, BORRÁ este archivo del servidor.
 */
declare(strict_types=1);
require __DIR__ . '/lib/core.php';

function schema_sql(): array
{
    $sql = file_get_contents(__DIR__ . '/../sql/schema.mysql.sql');
    $sql = preg_replace('/^--.*$/m', '', $sql);
    if (cfg('db')['driver'] === 'sqlite') {
        $sql = str_replace('SET NAMES utf8mb4;', '', $sql);
        $sql = str_replace('INT UNSIGNED AUTO_INCREMENT PRIMARY KEY', 'INTEGER PRIMARY KEY AUTOINCREMENT', $sql);
        $sql = str_replace(' UNSIGNED', '', $sql);
        $sql = preg_replace('/\) ENGINE=.*?;/', ');', $sql);
        $sql = preg_replace('/UNIQUE KEY \w+ \(/', 'UNIQUE (', $sql);
        // índices simples: se quitan del CREATE y se crean aparte
        $sql = preg_replace('/,\s*KEY \w+ \([^)]*\)(, KEY \w+ \([^)]*\))*/', '', $sql);
    }
    return array_filter(array_map('trim', explode(';', $sql)));
}

function install(string $email, string $pass, bool $demo): string
{
    foreach (schema_sql() as $stmt) db()->exec($stmt);
    $email = strtolower(trim($email));
    if (!filter_var($email, FILTER_VALIDATE_EMAIL) || strlen($pass) < 8) throw new RuntimeException('Correo inválido o clave menor a 8 caracteres.');
    $ex = one('SELECT id FROM users WHERE email = ?', [$email]);
    if ($ex) q("UPDATE users SET role = 'admin', password_hash = ? WHERE id = ?", [password_hash($pass, PASSWORD_DEFAULT), $ex['id']]);
    else q("INSERT INTO users (email, password_hash, name, role, created_at) VALUES (?,?,?,?,?)", [$email, password_hash($pass, PASSWORD_DEFAULT), 'R. Maldonado', 'admin', now()]);

    if (!one('SELECT k FROM settings WHERE k = ?', ['palette'])) {
        foreach ([
            'palette' => 'prisma',
            'tagline' => 'Libros que se quedan con vos.',
            'currency' => 'ARS',
            'payment_instructions' => "Transferí el importe al alias ACOPIA.LIBROS e indicá tu número de pedido en el concepto.\nApenas acreditemos el pago te enviamos tu código personal.",
        ] as $k => $v) q('INSERT INTO settings (k, v) VALUES (?, ?)', [$k, $v]);
    }
    if (!one('SELECT id FROM quotes LIMIT 1')) {
        $quotes = [
            ['El que lee mucho y anda mucho, ve mucho y sabe mucho.', 'Miguel de Cervantes', 'Don Quijote de la Mancha'],
            ['Los hermanos sean unidos, porque esa es la ley primera.', 'José Hernández', 'La vuelta de Martín Fierro'],
            ['Las ideas no se matan.', 'Domingo F. Sarmiento', 'Facundo'],
            ['Tenemos el arte para no morir de la verdad.', 'Friedrich Nietzsche', 'Fragmentos póstumos'],
            ['La lectura es a la mente lo que el ejercicio es al cuerpo.', 'Joseph Addison', 'The Tatler'],
            ['No es que tengamos poco tiempo, es que perdemos mucho.', 'Séneca', 'De la brevedad de la vida'],
        ];
        foreach ($quotes as $i => $qq) q('INSERT INTO quotes (text, author, source, active, sort, created_at) VALUES (?,?,?,?,?,?)', [$qq[0], $qq[1], $qq[2], 1, $i, now()]);
    }
    if ($demo) seed_demo();
    return 'Instalación completa. Administrador: ' . $email;
}

function seed_demo(): void
{
    $src = __DIR__ . '/../sql/demo';
    if (!is_dir($src)) return;
    $pdfDir = cfg('storage_dir') . '/pdfs';
    $covDir = cfg('covers_dir');
    @mkdir($pdfDir, 0750, true);
    @mkdir($covDir, 0755, true);
    $books = json_decode(file_get_contents("$src/books.json"), true);
    foreach ($books as $b) {
        if (one('SELECT id FROM books WHERE slug = ?', [$b['slug']])) continue;
        copy("$src/{$b['pdf']}", "$pdfDir/{$b['pdf']}");
        if (!empty($b['cover'])) copy("$src/{$b['cover']}", "$covDir/{$b['cover']}");
        q('INSERT INTO books (slug, title, subtitle, author, description, keywords, category, language, pages, published_at, publisher, isbn, price, currency, cover, pdf_file, status, featured, created_at, updated_at)
           VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)', [
            $b['slug'], $b['title'], $b['subtitle'] ?? '', $b['author'], $b['description'], $b['keywords'], $b['category'], $b['language'], $b['pages'],
            $b['published_at'], $b['publisher'] ?? '', '', $b['price'], 'ARS', $b['cover'] ?? null, $b['pdf'], 'published', $b['featured'] ?? 0, now(), now(),
        ]);
    }
}

if (PHP_SAPI === 'cli') {
    $args = array_values(array_filter(array_slice($argv, 1), fn($a) => $a !== '--demo'));
    if (count($args) < 2) { fwrite(STDERR, "Uso: php api/install.php correo clave [--demo]\n"); exit(1); }
    echo install($args[0], $args[1], in_array('--demo', $argv, true)) . PHP_EOL;
    exit;
}

header('Content-Type: text/html; charset=utf-8');
$msg = '';
$hasAdmin = false;
try { $hasAdmin = (bool)one("SELECT id FROM users WHERE role = 'admin' LIMIT 1"); } catch (Throwable $e) {}
if ($hasAdmin) { $msg = 'Acopia ya está instalada. Borrá este archivo del servidor.'; }
elseif ($_SERVER['REQUEST_METHOD'] === 'POST') {
    try { $msg = install($_POST['email'] ?? '', $_POST['password'] ?? '', !empty($_POST['demo'])) . '. Ahora borrá api/install.php.'; $hasAdmin = true; }
    catch (Throwable $e) { $msg = 'Error: ' . $e->getMessage(); }
}
?><!doctype html><html lang="es"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Instalar Acopia</title>
<style>body{font:16px/1.5 system-ui;background:#0c0b10;color:#eeeae2;max-width:420px;margin:12vh auto;padding:0 24px}label{display:block;font-size:12px;letter-spacing:.12em;text-transform:uppercase;color:#8e8a96;margin-top:24px}input[type=email],input[type=password]{width:100%;background:none;border:0;border-bottom:1px solid #3a3742;color:inherit;font:inherit;padding:8px 0;outline:0}button{margin-top:32px;background:#ff4f3b;color:#0c0b10;border:0;padding:14px 22px;font:inherit;font-weight:600;cursor:pointer}p{color:#c9c4bb}</style>
<h1 style="font-weight:500">Instalar Acopia</h1><p><?= htmlspecialchars($msg) ?></p>
<?php if (!$hasAdmin): ?><form method="post"><label>Correo del administrador</label><input type="email" name="email" required><label>Clave (mín. 8)</label><input type="password" name="password" minlength="8" required><label><input type="checkbox" name="demo" value="1"> Cargar libros de muestra</label><button>Instalar</button></form><?php endif; ?>
</html>
