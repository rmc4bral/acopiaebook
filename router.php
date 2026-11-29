<?php
// Servidor local:  php -S localhost:8000 router.php
// Emula las reglas del .htaccess de Hostinger.
$path = parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH);
if (preg_match('#^/(frontend|sql|tools|tests|storage|api/lib|api/routes)(/|$)#', $path) || preg_match('#^/api/config#', $path)) {
    http_response_code(403); exit('Prohibido');
}
if ($path === '/api' || $path === '/api/' || $path === '/api/index.php') { require __DIR__ . '/api/index.php'; return true; }
if ($path === '/api/install.php') { require __DIR__ . '/api/install.php'; return true; }
$file = __DIR__ . $path;
if ($path !== '/' && is_file($file)) {
    if (str_ends_with($file, '.mjs')) { header('Content-Type: application/javascript'); readfile($file); return true; }
    return false;
}
header('Content-Type: text/html; charset=utf-8');
readfile(__DIR__ . '/index.html');
return true;
