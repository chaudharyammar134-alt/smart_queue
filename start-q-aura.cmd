@echo off
setlocal

set "ROOT=%~dp0"
set "NODE_EXE=C:\Program Files\nodejs\node.exe"

if not exist "%NODE_EXE%" (
  echo Node.js was not found at "%NODE_EXE%".
  echo Install Node.js LTS, then run this script again.
  exit /b 1
)

if not exist "%ROOT%backend\server.js" (
  echo Could not find the backend at "%ROOT%backend\server.js".
  exit /b 1
)

if not exist "%ROOT%frontend\node_modules\vite\bin\vite.js" (
  echo Could not find the frontend Vite launcher at "%ROOT%frontend\node_modules\vite\bin\vite.js".
  echo Re-extract the project or reinstall frontend dependencies if needed.
  exit /b 1
)

powershell -NoProfile -Command "if (Get-NetTCPConnection -State Listen -LocalPort 5000 -ErrorAction SilentlyContinue) { exit 10 }"
if errorlevel 10 (
  echo Backend already appears to be running on port 5000.
) else (
  start "q-aura backend" cmd /k "cd /d \"%ROOT%backend\" && \"%NODE_EXE%\" server.js"
)

powershell -NoProfile -Command "if (Get-NetTCPConnection -State Listen -LocalPort 3000 -ErrorAction SilentlyContinue) { exit 10 }"
if errorlevel 10 (
  echo Frontend already appears to be running on port 3000.
) else (
  start "q-aura frontend" cmd /k "cd /d \"%ROOT%frontend\" && \"%NODE_EXE%\" .\node_modules\vite\bin\vite.js"
)

echo.
echo q-aura launch complete.
echo Frontend: http://localhost:3000/
echo Backend:  http://localhost:5000/
echo.
echo Close the opened command windows to stop each service.
