#!/usr/bin/env bash
# Gera a chave que assina as atualizações automáticas do app de computador (Mac/Windows/Linux),
# guarda a parte secreta nos segredos do GitHub e grava a parte pública no tauri.conf.json.
# Rodar UMA vez: bash scripts/updater-key.sh
set -euo pipefail
cd "$(dirname "$0")/.."
K="$HOME/Projetos/FormATM-chaves"
if [ -f "$K/updater.key" ]; then echo "Já existe uma chave em $K/updater.key. Nada a fazer."; exit 0; fi
mkdir -p "$K"; chmod 700 "$K"
PASS=$(openssl rand -base64 24 | tr -d '/+=' | cut -c1-28)
npx tauri signer generate --ci -p "$PASS" -w "$K/updater.key" >/dev/null
chmod 600 "$K"/updater.key*
printf '\nChave de atualização do app de computador\nArquivo: updater.key (pública: updater.key.pub)\nSenha: %s\nSem ela não dá para publicar atualizações automáticas do app de computador.\n' "$PASS" >> "$K/LEIA-ME.txt"
gh secret set TAURI_SIGNING_PRIVATE_KEY --repo marloon-dev/form-atm < "$K/updater.key"
printf '%s' "$PASS" | gh secret set TAURI_SIGNING_PRIVATE_KEY_PASSWORD --repo marloon-dev/form-atm
node -e '
const fs = require("fs"); const f = "src-tauri/tauri.conf.json";
const c = JSON.parse(fs.readFileSync(f, "utf8"));
c.plugins.updater.pubkey = fs.readFileSync(process.argv[1], "utf8").trim();
fs.writeFileSync(f, JSON.stringify(c, null, 2) + "\n");' "$K/updater.key.pub"
echo "Pronto. Chave salva em $K, nos segredos do GitHub e a parte pública no tauri.conf.json."
