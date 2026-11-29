# Acopia · tienda y lector de ebooks

Tienda de libros digitales con lector propio. Cada compra genera un **código único firmado con la cuenta y el documento de identidad** del comprador: si se ingresa en otra cuenta, se rechaza y el intento queda registrado.

**Stack:** React 19 + Motion + pdf.js (frontend) · PHP 8.1+ con PDO (API) · MySQL/MariaDB en Hostinger o SQLite en local.

---

## Qué incluye

**Tienda.** Landing de presentación, sidebar de vidrio con citas que rotan y libros recién llegados. El catálogo filtra por categoría, idioma, año y temas. En la ficha, cada dato del libro (autor, categoría, idioma, año, editorial, palabras clave) es un enlace que filtra el catálogo.

**Cuentas.** Ingreso con Google o con correo y contraseña, y recuperación por correo. Antes de la primera compra hay que asociar un documento (DNI, pasaporte, CI, RUT, CPF u otro, más el país emisor). Cada documento puede estar en una sola cuenta.

**Códigos.** El formato es `ACP-XXXX-XXXX-FFFF`. Los 8 primeros caracteres son aleatorios y los 4 últimos son una firma HMAC de *aleatorio + cuenta + documento + libro*. Un código solo funciona en la cuenta a la que pertenece. Hay un límite de 8 intentos fallidos cada 15 minutos.

**Compra.** El usuario confirma el pedido y ve tus instrucciones de pago. Desde Admin → Pedidos confirmás el pago, y en ese momento se emite el código y se envía por correo. El usuario lo canjea y el libro queda en su biblioteca. Los libros gratis emiten el código al instante.

**Lector.**
- PDF con texto seleccionable.
- Resaltado en 4 colores, con notas.
- Marcadores de página.
- Búsqueda dentro del libro.
- Vuelve a la última página leída.
- Zoom y tono de página (papel, sepia o noche).
- Una marca de licencia en cada página, con el nombre y el documento enmascarado.
- Recordatorio de lectura: diario, de lunes a viernes o fines de semana. Avisa en la app y se puede exportar al calendario (.ics).

**Compartir frases.** Genera una imagen PNG en formato historia (9:16), post (4:5) o cuadrado. El fondo puede ser transparente, aura o sólido, y siempre lleva el isotipo de Acopia. Podés elegir si se comparte **solo la imagen** o **vinculada a la compra**, con un enlace directo a la ficha (`?ref=frase`). Las visitas que llegan por ese enlace se cuentan en Admin.

**Admin.**
- Resumen con métricas.
- Libros: subida de PDF con lectura automática de páginas, título y autor; portada generada desde la página 1 o subida aparte; todos los metadatos.
- Pedidos.
- Códigos: emisión manual, anulación y registro de intentos rechazados.
- Usuarios.
- Citas del sidebar.
- Ajustes: paleta, frase de portada, instrucciones de pago y moneda.

## Paletas (se eligen en Admin → Ajustes)

| Paleta | Fondo | Texto | Acento | Acento 2 | Carácter |
|---|---|---|---|---|---|
| **Prisma** (por defecto) | `#0D0C11` | `#F0ECE4` | `#FF4F3B` coral | `#7B61FF` violeta | Nocturna, nace del degradado iridiscente |
| **Lima** | `#0A0A0A` | `#F2F2F2` | `#CCFF00` lima | `#2BD9A8` | La más audaz, alineada con la identidad Acopia |
| **Papel** | `#F2EEE6` | `#15130F` | `#2B3BFF` ultramar | `#FF6A3D` | Luminosa y editorial |

Todas las pantallas (landing, tienda, login, lector y admin) usan solo estas variables (`frontend/src/styles/tokens.css`).

## Logo

El isotipo (`frontend/src/components/Logo.jsx`, `logo-mark.svg`) combina las tres referencias:
- la silueta orgánica de "A" con contraforma ovalada (el ojo que lee);
- un corte curvo que nace del óvalo como una página que se da vuelta;
- los pies redondeados.

La tipografía es Jost (geométrica, estilo Futura) y las citas van en Instrument Serif. Las dos están incluidas en el build, sin depender de Google Fonts.

---

## Estructura

```
/                    ← raíz del repo = public_html
├─ index.html, assets/       build de React (generado)
├─ .htaccess, .user.ini      reglas de Hostinger y límites de subida
├─ api/                      API PHP (index.php, routes/, lib/, install.php, config.sample.php)
├─ storage/                  PDFs privados (bloqueado por .htaccess)
├─ uploads/covers/           portadas públicas
├─ sql/                      esquema MySQL + libros de muestra
├─ frontend/                 código fuente React (bloqueado por .htaccess)
├─ tests/                    pruebas automáticas (API e interfaz)
└─ router.php                servidor local que emula el .htaccess
```

## Uso local

Requiere PHP 8.1+ (con pdo_sqlite) y Node 20+.

```bash
cp api/config.sample.php api/config.php        # ya viene con SQLite
php api/install.php tu@correo.com "clave-segura" --demo
php -S localhost:8000 router.php               # abrir http://localhost:8000
```

Para modificar el diseño con recarga en vivo:

```bash
cd frontend && npm install && npm run dev      # http://localhost:5173 (usa la API del puerto 8000)
npm run build                                  # vuelve a generar index.html + assets/ en la raíz
```

## Publicar en Hostinger (con el repo rmc4bral/acopiaebook)

1. **Subí el código al repo.** Incluí el build: `index.html` y `assets/` se versionan a propósito, porque Hostinger no ejecuta npm.
2. **Creá la base de datos.** En hPanel → Bases de datos → MySQL, creá la base y el usuario.
3. **Conectá Git.** En hPanel → Avanzado → Git, vinculá el repositorio (rama `main`) con la carpeta `public_html`. Opcional: activá el despliegue automático con el webhook.
4. **Creá `api/config.php`.** En el Administrador de archivos, copiá `api/config.sample.php` como `api/config.php`. Este archivo no está en Git, así que los despliegues no lo pisan. Completá:
   - `driver` → `mysql`, junto con `name`, `user` y `pass`.
   - `app_url` → `https://tu-dominio`.
   - `secret` → una clave larga y aleatoria. **No la cambies después de emitir códigos**, porque los firma.
   - `mail_from` → un correo del dominio. Creá ese buzón en hPanel → Correos para que los envíos no caigan en spam.
5. **Instalá.** Entrá a `https://tu-dominio/api/install.php`, creá el administrador y, si querés, cargá los libros de muestra. El instalador se bloquea solo cuando ya existe un administrador.
6. **(Opcional) Activá el ingreso con Google.**
   - En console.cloud.google.com → APIs y servicios → Credenciales, creá un **ID de cliente OAuth de tipo Aplicación web**.
   - En *Orígenes autorizados de JavaScript*, agregá `https://tu-dominio`.
   - Pegá el ID en `google_client_id`. El botón aparece automáticamente.
7. **Hacé una prueba completa.** Registrate con una cuenta de prueba, asociá un documento, pedí un libro, confirmá el pago desde Admin, canjeá el código y leé.

PDFs grandes: `.user.ini` sube el límite a 256 MB. Si tu plan tiene otro tope, ajustalo en hPanel → Avanzado → Configuración de PHP.

## Pruebas automáticas (sin capturas)

```bash
python3 tests/api_test.py    # 58 pruebas: cuentas, documento, códigos no transferibles, PDF protegido, lector, admin, CSRF
python3 tests/ui_test.py     # 84 pruebas en Chrome headless (requiere el build y playwright)
```

`ui_test.py` recorre 10 pantallas con las 3 paletas, en escritorio y en celular. En cada una verifica:
- errores de consola;
- desbordes horizontales;
- que se ocupe todo el alto;
- que no haya controles nativos del navegador ni cajas de bordes redondeados;
- que la paleta sea consistente;
- que el pie no quede tapado por la barra inferior.

Además prueba el flujo real: registro → documento → código → lector → resaltar → compartir (PNG transparente de 1080×1920) → búsqueda → alta de un libro desde el panel.

Para correr las pruebas de API contra MySQL: `ACOPIA_MYSQL_DB=… ACOPIA_MYSQL_USER=… ACOPIA_MYSQL_PASS=… python3 tests/api_test.py`.

## Próximos pasos sugeridos

- Integrar Mercado Pago (Checkout Pro + webhook) para que el pago confirme el pedido y emita el código sin intervención manual.
- Convertir la app en PWA (instalable y con notificaciones push reales para los recordatorios).
