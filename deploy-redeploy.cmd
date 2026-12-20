@echo off
chcp 65001 >nul
cd /d "%~dp0"
title SIA 重新部署（程式）
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0deploy.ps1" -Yes -SkipBuild -SkipDb
echo.
echo 部署流程結束。
pause
