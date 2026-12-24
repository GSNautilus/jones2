@echo off
rem Open the Jones 2 host panel: your online games, each player's link, and New game.
rem Double-click this file. It opens your saved host link, which signs the browser in as the
rem host every time, so it works even after the browser has forgotten you (cleared data,
rem a new browser, a private window).
rem The link lives in host-link.txt beside this file; "npm run host-link -w @jones2/host"
rem writes it (docs/SUPABASE.md, section 5). It opens the published site, not the local dev
rem server, because player links are built from the page's address.
title Jones 2 host
cd /d "%~dp0"
if not exist host-link.txt (
  echo No saved host link yet. Make one once, in PowerShell, with your Supabase secret key:
  echo.
  echo   cd "%~dp0"
  echo   $env:SUPABASE_URL="https://adqanptxzjlxoiwhvvvk.supabase.co"; $env:SUPABASE_SECRET_KEY="sb_secret_..."
  echo   npm run host-link -w @jones2/host
  echo   $env:SUPABASE_SECRET_KEY=$null
  echo.
  echo See docs\SUPABASE.md, section 5.
  pause
  exit /b 1
)
set /p LINK=<host-link.txt
start "" "%LINK%"
