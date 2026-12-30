@echo off
title Relancer Lumen
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0relancer.ps1"
if errorlevel 1 pause
