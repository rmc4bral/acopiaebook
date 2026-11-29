<?php
declare(strict_types=1);

require __DIR__ . '/lib/core.php';
require __DIR__ . '/lib/auth.php';
require __DIR__ . '/lib/codes.php';

set_exception_handler(function (Throwable $e) {
    error_log('[acopia] ' . $e->getMessage() . ' @ ' . $e->getFile() . ':' . $e->getLine());
    $msg = $e instanceof PDOException && str_contains($e->getMessage(), 'no such table')
        ? 'La base de datos no está instalada. Ejecutá api/install.php.'
        : 'Error interno. Intentá nuevamente.';
    json_out(['error' => $msg], 500);
});

header('X-Content-Type-Options: nosniff');
header('Referrer-Policy: strict-origin-when-cross-origin');

$method = $_SERVER['REQUEST_METHOD'];
$route = trim((string)($_GET['r'] ?? ''), '/');

// Protección CSRF: toda escritura debe traer el encabezado propio de la app
// (un sitio ajeno no puede enviarlo sin permiso CORS, que no se otorga).
if ($method !== 'GET' && ($_SERVER['HTTP_X_ACOPIA'] ?? '') !== '1') {
    fail('Solicitud no permitida.', 403);
}

start_session();

$routes = [];
function route(string $m, string $path, callable $fn): void
{
    global $routes;
    $routes["$m $path"] = $fn;
}

require __DIR__ . '/routes/public.php';
require __DIR__ . '/routes/account.php';
require __DIR__ . '/routes/reader.php';
require __DIR__ . '/routes/admin.php';

$key = "$method $route";
if (!isset($routes[$key])) fail('Ruta inexistente.', 404);
$routes[$key]();
