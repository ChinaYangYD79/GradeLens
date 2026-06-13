@echo off
chcp 65001 >nul
cd /d "%~dp0backend"

echo [GradeLens] Checking frontend build...
if not exist "static\index.html" (
    echo [GradeLens] Building frontend...
    cd /d "%~dp0frontend"
    if not exist "node_modules" (
        echo [GradeLens] Installing frontend dependencies...
        call npm install
    )
    call npm run build
    cd /d "%~dp0backend"
    if not exist "static" mkdir static
    xcopy /E /Y "%~dp0frontend\dist\*" "static\"
    echo [GradeLens] Frontend build complete.
)

if not exist "venv" (
    echo [GradeLens] Creating Python virtual environment...
    python -m venv venv
    call venv\Scripts\activate
    echo [GradeLens] Installing Python dependencies...
    pip install -r requirements.txt -q
) else (
    call venv\Scripts\activate
)

echo [GradeLens] Starting server...
cd /d "%~dp0"
start http://localhost:8000
uvicorn backend.main:app --host 127.0.0.1 --port 8000
pause
