@echo off
setlocal
cd /d "%~dp0Zenfit66\Tracking"
where node >nul 2>nul || (
  echo Install Node.js 24 with npm, then run this file again.
  pause
  exit /b 1
)
if not exist node_modules\@libsql\client\package.json (
  call npm.cmd install --ignore-scripts --no-audit --no-fund
  if errorlevel 1 (
    pause
    exit /b 1
  )
)
set "PORT=3003"
node -e "fetch('http://localhost:3003/login.html',{signal:AbortSignal.timeout(2000)}).then(r=>r.text()).then(t=>process.exit(t.includes('signupForm')?0:1)).catch(()=>process.exit(1))"
if not errorlevel 1 (
  echo ZENFIT is already running at http://localhost:3003
  if not defined ZENFIT_NO_BROWSER start "" "http://localhost:3003/"
  exit /b 0
)
echo Keep this window open. Visit http://localhost:3003 to use ZENFIT.
if not defined ZENFIT_NO_BROWSER set "ZENFIT_OPEN=1"
node backend\server.js
if errorlevel 1 pause
