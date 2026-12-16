#!/usr/bin/env bash
# Gera a chave de assinatura do app Android e guarda nos segredos do repositório no GitHub.
# Rodar UMA vez: bash scripts/android-keystore.sh
# A cópia local fica em ~/Projetos/FormATM-chaves — guarde-a em lugar seguro.
set -euo pipefail
K="$HOME/Projetos/FormATM-chaves"
if [ -f "$K/formatm-android.p12" ]; then echo "Já existe uma chave em $K. Nada a fazer."; exit 0; fi
mkdir -p "$K"; chmod 700 "$K"; cd "$K"
PASS=$(openssl rand -base64 24 | tr -d '/+=' | cut -c1-28)
openssl req -x509 -newkey rsa:4096 -sha256 -days 10950 -nodes -keyout key.pem -out formatm-android.crt -subj "/CN=Form ATM/O=Form ATM/C=BR" 2>/dev/null
openssl pkcs12 -export -inkey key.pem -in formatm-android.crt -name formatm -out formatm-android.p12 -passout "pass:$PASS"
rm key.pem
printf 'Chave de assinatura do Form ATM para Android\n\nArquivo: formatm-android.p12\nAlias: formatm\nSenha: %s\n\nGuarde uma cópia em lugar seguro. Sem ela não dá para publicar atualizações do app Android.\n' "$PASS" > LEIA-ME.txt
chmod 600 ./*
SHA1=$(openssl x509 -in formatm-android.crt -noout -fingerprint -sha1 | cut -d= -f2)
cd - >/dev/null
base64 -i "$K/formatm-android.p12" | gh secret set ANDROID_KEYSTORE_BASE64 --repo marloon-dev/form-atm
printf '%s' "$PASS" | gh secret set ANDROID_KEYSTORE_PASSWORD --repo marloon-dev/form-atm
gh variable set ANDROID_KEY_ALIAS --body formatm --repo marloon-dev/form-atm
echo
echo "Pronto. Chave salva em $K e nos segredos do GitHub."
echo "Impressão digital SHA-1 (use no cliente Android do Google Cloud):"
echo "$SHA1"
