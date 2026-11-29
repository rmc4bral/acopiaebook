@echo off
chcp 65001 >nul
title Acopia - servidor local
cd /d "%~dp0"
where php >nul 2>nul
if errorlevel 1 (
  echo.
  echo  Falta PHP en esta computadora.
  echo  Instalalo una sola vez abriendo PowerShell y ejecutando:
  echo.
  echo      winget install PHP.PHP.8.3
  echo.
  echo  Despues cerra esta ventana y volve a abrir INICIAR-WINDOWS.bat
  echo.
  pause
  exit /b
)
rem PHP de winget no trae php.ini: se activan las extensiones necesarias desde aca
for /f "delims=" %%i in ('where php') do (set "PHPDIR=%%~dpi" & goto :found)
:found
set PHPOPTS=-d extension_dir="%PHPDIR%ext" -d extension=pdo_sqlite -d extension=sqlite3 -d extension=mbstring -d extension=curl -d extension=openssl -d extension=fileinfo -d display_startup_errors=0 -d upload_max_filesize=256M -d post_max_size=260M
if not exist "api\config.php" copy "api\config.sample.php" "api\config.php" >nul
if not exist "storage\acopia.sqlite" (
  echo Instalando base de datos local con libros de muestra...
  php %PHPOPTS% api\install.php admin@acopia.local acopia-local --demo
  echo.
  echo  Administrador local:  admin@acopia.local  /  acopia-local
  echo.
)
start "" http://localhost:8000
echo Acopia corriendo en http://localhost:8000  (cerra esta ventana para detenerla)
php %PHPOPTS% -S localhost:8000 router.php
