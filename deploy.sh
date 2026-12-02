#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")"

echo "[1/4] Validando sintaxe JavaScript..."
for f in *.js games/*.js; do
  [ -f "$f" ] && node --check "$f"
done

echo "[2/4] Ajustando permissões locais..."
chmod 644 *.html *.js games/*.js

echo "[3/4] Enviando arquivos para o S21+..."
ssh s21 "mkdir -p ~/lab/web/site/games"
scp index.html projeto.html diario.html jogo.html portal.js projeto.js script.js jogo.js auth-global.js s21:~/lab/web/site/
scp games/*.js s21:~/lab/web/site/games/
ssh s21 "chmod 755 ~/lab/web/site/games && chmod 644 ~/lab/web/site/*.{html,js} ~/lab/web/site/games/*.js"

if [ -n "${1:-}" ]; then
  echo "[4/4] Commitando e enviando para o GitHub..."
  git add .gitignore deploy.sh *.html *.js games/
  git commit -m "$1" || echo "Nada novo para commitar."
  git push
else
  echo "[4/4] Deploy no S21+ concluído (passe uma mensagem entre aspas para também dar git push)."
fi

echo "Tudo pronto e validado!"
