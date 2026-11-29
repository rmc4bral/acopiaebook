<?php
// Copiá este archivo como config.php y completá los datos.
// En Hostinger: hPanel → Bases de datos → MySQL para obtener nombre, usuario y clave.
return [
    'db' => [
        // 'sqlite' para pruebas locales · 'mysql' para Hostinger
        'driver' => 'sqlite',
        'path'   => __DIR__ . '/../storage/acopia.sqlite',
        'host'   => 'localhost',
        'name'   => 'u000000000_acopia',
        'user'   => 'u000000000_acopia',
        'pass'   => '',
    ],
    // URL pública sin barra final (se usa en correos y enlaces compartidos)
    'app_url' => 'http://localhost:8000',
    // Clave secreta larga y aleatoria: firma los códigos de desbloqueo. NO cambiarla luego de emitir códigos.
    'secret' => 'CAMBIAR-por-una-clave-larga-y-aleatoria',
    // ID de cliente OAuth de Google (console.cloud.google.com → Credenciales). Vacío = botón oculto.
    'google_client_id' => '',
    // Carpeta privada para PDFs. En Hostinger conviene ubicarla fuera de public_html.
    'storage_dir' => __DIR__ . '/../storage',
    // Carpeta pública de portadas y su URL relativa
    'covers_dir' => __DIR__ . '/../uploads/covers',
    'covers_url' => '/uploads/covers',
    'mail_from' => 'no-responder@acopia.app',
    'mail_name' => 'Acopia',
];
