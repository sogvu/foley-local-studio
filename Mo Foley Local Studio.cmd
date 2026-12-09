@echo off
setlocal
chcp 65001 >nul
rem Packaged build first; otherwise the development runtime prepared by scripts\setup.cjs.
set "FOLEY_APP="
for /d %%D in ("%~dp0dist\Foley-Local-Studio-*-win-x64") do if exist "%%D\Foley Local Studio.exe" set "FOLEY_APP=%%D\Foley Local Studio.exe"
if defined FOLEY_APP (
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
