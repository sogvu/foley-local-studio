@echo off
setlocal
set "FOLEY_APP=%~dp0dist\Foley-Local-Studio-0.5.0-win-x64\Foley Local Studio.exe"
if exist "%FOLEY_APP%" (
  start "" "%FOLEY_APP%"
  exit /b 0
)
echo Portable runtime was moved or is missing.
echo Extract Foley-Local-Studio-0.5.0-win-x64.zip and open Foley Local Studio.exe.
pause
