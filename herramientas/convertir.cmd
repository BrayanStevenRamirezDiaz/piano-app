@echo off
chcp 65001 >nul
"%USERPROFILE%\piano-herramientas\Scripts\python.exe" "%~dp0convertir.py" %*
pause
