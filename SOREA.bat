@echo off
chcp 65001 >nul
title SOREA
rem Lance SOREA (site en développement) puis l'ouvre comme une application Chrome.
rem Double-clic sur ce fichier : rien d'autre à faire.

cd /d "%~dp0"

rem 1. Le serveur tourne déjà (port 3000) ? Sinon on le démarre dans une fenêtre réduite.
netstat -ano | findstr ":3000 " | findstr "LISTENING" >nul
if errorlevel 1 (
  echo Démarrage de SOREA...
  start "SOREA - serveur (laisser ouvert)" /min cmd /k "npm run dev"
)

rem 2. On attend que le site réponde.
:attente
netstat -ano | findstr ":3000 " | findstr "LISTENING" >nul
if errorlevel 1 (
  timeout /t 2 /nobreak >nul
  goto attente
)

rem 3. On ouvre SOREA dans sa fenêtre d'application (sans barre d'adresse ni onglets).
start "" "C:\Program Files\Google\Chrome\Application\chrome.exe" --app=http://localhost:3000
exit
