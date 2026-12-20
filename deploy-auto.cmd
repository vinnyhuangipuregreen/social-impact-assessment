@echo off
chcp 65001 >nul
cd /d "%~dp0"
title SIA 部署中
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0deploy.ps1" -Yes -SkipBuild
echo.
echo 部署流程結束，請將上方結果截圖或保留此視窗。
pause
