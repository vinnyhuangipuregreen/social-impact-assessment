@echo off
chcp 65001 >nul
cd /d "%~dp0"
title SIA 本機伺服器
where node >nul 2>nul
if errorlevel 1 (
  echo [錯誤] 找不到 Node.js，請先到 https://nodejs.org 下載安裝 LTS 版本，安裝後重新雙擊本檔案。
  pause
  exit /b 1
)
echo Node.js 版本：
node -v
if not exist "node_modules\next" (
  echo.
  echo 第一次執行：正在安裝套件，約需 1~3 分鐘，請稍候...
  call npm install --no-audit --no-fund
  if errorlevel 1 (
    echo [錯誤] 套件安裝失敗，請將上方訊息截圖給 Claude。
    pause
    exit /b 1
  )
)
echo.
echo 啟動中... 約 10 秒後瀏覽器會自動開啟 http://localhost:3000
echo 前台：http://localhost:3000     後台：http://localhost:3000/admin（密碼 sia-admin-2026）
echo 使用期間請勿關閉此視窗；要停止伺服器請按 Ctrl+C 或直接關閉視窗。
echo.
start "" cmd /c "timeout /t 12 >nul & start http://localhost:3000"
call npm run dev
pause
