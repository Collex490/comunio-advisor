@echo off
setlocal
cd /d "%~dp0"
echo Starting Comunio Advisor development environment...
echo Secrets are loaded from .env or your shell environment; this script does not contain secrets.
npm run dev
