@echo off
rem Abre o Pena no navegador, a partir desta pasta. Precisa do Node.js (nodejs.org).
rem A porta e sempre 5173: os textos ficam guardados por endereco, e mudar a porta mostraria uma biblioteca vazia.
setlocal
title Pena
cd /d "%~dp0"

if not exist package.json (
  echo Este arquivo precisa ficar na pasta do projeto Pena.
  echo Se voce baixou um ZIP, clique nele com o botao direito, escolha
  echo "Extrair tudo" e abra este arquivo na pasta extraida.
  goto erro
)

rem O Pena ja esta aberto em outra janela: so mostra de novo
curl -s -m 2 http://localhost:5173/ 2>nul | find "<title>Pena" >nul
if not errorlevel 1 (
  start "" http://localhost:5173/
  exit /b 0
)

call npm --version >nul 2>nul
if errorlevel 1 (
  echo Falta instalar o Node.js, um programa gratuito.
  echo A pagina vai abrir: baixe a versao LTS, instale e abra este arquivo de novo.
  start "" https://nodejs.org/pt/download
  goto erro
)

rem Baixa as pecas do app so na primeira vez ou quando elas mudarem
fc /b package-lock.json node_modules\.pena-lock >nul 2>nul
if errorlevel 1 (
  echo Preparando o Pena. Na primeira vez leva alguns minutos e precisa de internet.
  call npm ci --no-audit --no-fund
  if errorlevel 1 goto erro
  copy /y package-lock.json node_modules\.pena-lock >nul
)

echo Montando o Pena...
call npm run build --silent
if errorlevel 1 goto erro

echo.
echo O Pena vai abrir no navegador.
echo Deixe esta janela aberta enquanto escreve. Para encerrar, feche-a.
echo.
call npm run preview --silent -- --port 5173 --strictPort --open
if errorlevel 1 goto erro
exit /b 0

:erro
echo.
echo O Pena nao abriu. Se nao souber resolver, tire uma foto desta janela.
pause
exit /b 1
