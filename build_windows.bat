@echo off
setlocal EnableExtensions EnableDelayedExpansion
if defined DEBUG_BUILD echo on

set "VENV_DIR=.venv"
set "PY_FOR_VENV="

REM --- Python topish (py launcher ba'zi installlarda Python'ni ko'rmaydi) ---
REM 1) py launcher ishlasa - ishlatamiz
py -c "import sys" >nul 2>nul
if not errorlevel 1 (
  set "PY_FOR_VENV=py"
)

REM 2) python PATH'da bo'lsa
if not defined PY_FOR_VENV (
  python -c "import sys" >nul 2>nul
  if not errorlevel 1 set "PY_FOR_VENV=python"
)

REM 3) Microsoft Store / per-user shim (LOCALAPPDATA\Python\bin\python.exe)
if not defined PY_FOR_VENV (
  if exist "%LOCALAPPDATA%\Python\bin\python.exe" set "PY_FOR_VENV=%LOCALAPPDATA%\Python\bin\python.exe"
)

REM 4) Eng ko'p uchraydigan python.org install yo'llari
for %%P in (
  "%LOCALAPPDATA%\Programs\Python\Python314\python.exe"
  "%LOCALAPPDATA%\Programs\Python\Python313\python.exe"
  "%LOCALAPPDATA%\Programs\Python\Python312\python.exe"
  "%LOCALAPPDATA%\Programs\Python\Python311\python.exe"
  "%LOCALAPPDATA%\Programs\Python\Python310\python.exe"
  "%ProgramFiles%\Python314\python.exe"
  "%ProgramFiles%\Python313\python.exe"
  "%ProgramFiles%\Python312\python.exe"
  "%ProgramFiles%\Python311\python.exe"
  "%ProgramFiles%\Python310\python.exe"
) do (
  if not defined PY_FOR_VENV if exist "%%~P" set "PY_FOR_VENV=%%~P"
)

if not defined PY_FOR_VENV (
  echo.
  echo [ERROR] Python topilmadi.
  echo - Python'ni o'rnating ^(tavsiya: python.org dan 64-bit Python 3.10+^).
  echo - Yoki PATH'ga python.exe ni qo'shing.
  echo.
  exit /b 1
)

if not exist "%VENV_DIR%" (
  echo Creating venv: "%VENV_DIR%"  ^(using "%PY_FOR_VENV%"^)
  "%PY_FOR_VENV%" -m venv "%VENV_DIR%"
  if errorlevel 1 exit /b 1
)

call "%VENV_DIR%\Scripts\activate"
if errorlevel 1 exit /b 1

python -m pip install --upgrade pip setuptools wheel
if errorlevel 1 exit /b 1

REM PyTorch CPU wheels from official PyTorch index for Windows packaging reliability.
python -m pip install torch torchvision --index-url https://download.pytorch.org/whl/cpu
if errorlevel 1 exit /b 1

python -m pip install -r requirements-windows.txt
if errorlevel 1 exit /b 1

REM CLIP dependency for YOLOWorld without requiring a local git installation.
if defined SKIP_CLIP (
  echo SKIP_CLIP=1 -> CLIP install skip qilindi.
) else if defined CLIP_ZIP (
  if exist "%CLIP_ZIP%" (
    python -m pip install "%CLIP_ZIP%"
    if errorlevel 1 exit /b 1
  ) else (
    echo.
    echo [ERROR] CLIP_ZIP ko'rsatilgan, lekin fayl topilmadi: "%CLIP_ZIP%"
    exit /b 1
  )
) else (
  python -m pip install https://github.com/ultralytics/CLIP/archive/81ff68ed7ffcac3b40484c914f104f816757308d.zip
  if errorlevel 1 exit /b 1
)

if exist build rmdir /s /q build
if exist dist rmdir /s /q dist

python -m PyInstaller --noconfirm FlowerRoverControl.spec
if errorlevel 1 exit /b 1

copy /Y config.example.json dist\FlowerRoverControl\config.example.json >nul
if errorlevel 1 exit /b 1
copy /Y windows\START_FLOWER_ROVER.bat dist\FlowerRoverControl\START_FLOWER_ROVER.bat >nul
if errorlevel 1 exit /b 1
copy /Y windows\DOCTOR_CHECK.bat dist\FlowerRoverControl\DOCTOR_CHECK.bat >nul
if errorlevel 1 exit /b 1

if not exist dist\FlowerRoverControl\config.json (
  copy /Y config.example.json dist\FlowerRoverControl\config.json >nul
  if errorlevel 1 exit /b 1
)

echo.
echo Running packaging smoke test...
if defined SKIP_SMOKE_TEST (
  echo SKIP_SMOKE_TEST=1 -> smoke test skip qilindi.
) else (
  dist\FlowerRoverControl\FlowerRoverControl.exe doctor --skip-cameras --skip-esp32
  if errorlevel 1 exit /b 1
)

echo.
echo Build tayyor: dist\FlowerRoverControl\
echo Ishga tushirish uchun START_FLOWER_ROVER.bat yoki FlowerRoverControl.exe ni oching.
echo Doctor tekshiruvi uchun DOCTOR_CHECK.bat ni ishga tushiring.
if exist dist\FlowerRoverControl\.cache\clip\ViT-B-32.pt (
  echo CLIP cache bundled: yes
) else (
  echo CLIP cache bundled: no
  echo Internet kerak bo'lishi mumkin, birinchi ishga tushirishda model cache yuklanadi.
)
