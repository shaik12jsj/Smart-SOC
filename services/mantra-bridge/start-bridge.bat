@echo off
REM =======================================================
REM   SmartSOC - Mantra MFS100 USB Hardware Bridge Launcher
REM =======================================================
cd /d "C:\Users\roomaan\Downloads\Smart-SOC-main"
"C:\Program Files\nodejs\node.exe" services/mantra-bridge/server.mjs

