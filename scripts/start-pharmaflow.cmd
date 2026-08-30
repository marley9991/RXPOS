@echo off
setlocal
cd /d "%~dp0.."

where node >nul 2>nul
if errorlevel 1 (
  echo Node.js 20 or newer is required. Install it, then run this file again.
  pause
  exit /b 1
)

where pnpm >nul 2>nul
if errorlevel 1 (
  echo pnpm is required. Run: npm install -g pnpm
  pause
  exit /b 1
)

if not exist .env (
  copy .env.example .env >nul
  echo Created .env from .env.example. Review printer settings before first use.
)

call pnpm install --frozen-lockfile
if errorlevel 1 goto failed
call pnpm build
if errorlevel 1 goto failed

if not exist logs mkdir logs
start "PharmaFlow Local Service" /b cmd /c "set NODE_ENV=production&&pnpm start > logs\pharmaflow.log 2>&1"
timeout /t 2 /nobreak >nul
start "" http://127.0.0.1:3001
echo PharmaFlow is running locally at http://127.0.0.1:3001
pause
exit /b 0

:failed
echo PharmaFlow could not start. Review the messages above, then see docs\LOCAL-DEPLOYMENT.md.
pause
exit /b 1
