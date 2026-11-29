#!/bin/bash
cd "$(dirname "$0")"
if ! command -v php >/dev/null; then
  echo "Falta PHP. Instalalo con:  brew install php   y volvé a abrir este archivo."; read -r; exit 1
fi
[ -f api/config.php ] || cp api/config.sample.php api/config.php
if [ ! -f storage/acopia.sqlite ]; then
  php api/install.php admin@acopia.local acopia-local --demo
  echo "Administrador local:  admin@acopia.local  /  acopia-local"
fi
(sleep 1; open http://localhost:8000 2>/dev/null || xdg-open http://localhost:8000) &
php -S localhost:8000 router.php
