@echo off
chcp 65001 >nul
cd /d "%~dp0"
echo === Winter Wishes: Пригода для Максима ===
echo Збірка та запуск локального сервера...
call npm.cmd run build
if errorlevel 1 (
  echo Помилка збірки!
  pause
  exit /b 1
)
start "" "http://127.0.0.1:4173"
call npm.cmd run preview -- --host 127.0.0.1 --port 4173
