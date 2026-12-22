@echo off
rem Opens two windows: the transcriber and the Expo server with the QR code.
cd /d "%~dp0"
start "transcriber" /d "%~dp0transcriber" cmd /k ".venv\Scripts\python server.py"
start "expo" /d "%~dp0app" cmd /k "npx expo start"
