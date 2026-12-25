@echo off
title ENERGY SPORTS - Web Server
color 0A
echo ================================================================
echo   ENERGY SPORTS POS - MAY CHU WEB BAN HANG
echo   Truong Dai hoc Su pham TP.HCM - Khoa Cong nghe Thong tin
echo ================================================================
echo.
echo Dang khoi dong Web Server tai http://localhost:3000...
echo.

if not exist "node_modules\" (
    echo Lan dau chay: dang cai dat thu vien ^(npm install^)...
    call npm install
    if errorlevel 1 (
        echo [LOI] Cai dat that bai. Vui long kiem tra da cai Node.js chua.
        pause
        exit /b 1
    )
    echo.
)

start http://localhost:3000
npm start

pause

