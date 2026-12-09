@echo off
setlocal
chcp 65001 >nul
rem Packaged build first; otherwise the development runtime prepared by scripts\setup.cjs.
set "FOLEY_APP=%~dp0dist\Foley-Local-Studio-0.5.0-win-x64\Foley Local Studio.exe"
if exist "%FOLEY_APP%" (
  start "" "%FOLEY_APP%"
  exit /b 0
)
set "FOLEY_DEV=%~dp0.cache\electron-runtime\electron.exe"
if exist "%FOLEY_DEV%" (
  set "ELECTRON_RUN_AS_NODE="
  start "" /D "%~dp0." "%FOLEY_DEV%" "%~dp0."
  exit /b 0
)
echo Chua co runtime de mo Foley Local Studio.
echo Mo PowerShell trong thu muc nay va chay: node scripts\setup.cjs
echo (can Node.js; tai va kiem tra checksum Electron + FFmpeg), roi mo lai file nay.
pause
