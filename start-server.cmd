@echo off
setlocal
chcp 65001 >nul
pushd "%~dp0" || exit /b 1
title Faultline Front Server

where node.exe >nul 2>&1
if errorlevel 1 (
    echo 未找到 Node.js。请先安装 Node.js，再双击此脚本。
    pause
    popd
    exit /b 1
)

if not exist "node_modules\three\build\three.module.js" goto install
if not exist "node_modules\ws\package.json" goto install
goto start

:install
echo 正在安装游戏依赖，首次安装需要联网……
call npm ci --omit=dev --no-audit --no-fund
if errorlevel 1 (
    echo 依赖安装失败。请确认 npm 可用、网络正常后重新运行。
    pause
    popd
    exit /b 1
)

:start
echo 正在启动游戏服务。请保持窗口打开，服务不会自动打开浏览器。
if /i "%~1"=="--local" (
    node "%~dp0server.mjs"
) else (
    set "HOST=0.0.0.0"
    node "%~dp0server.mjs" --lan
)
set "SERVER_EXIT=%errorlevel%"
if not "%SERVER_EXIT%"=="0" (
    echo 服务未能正常启动或已经退出。请查看上面的提示；如果服务已在运行，直接使用原来的地址即可。
    pause
)
popd
exit /b %SERVER_EXIT%
