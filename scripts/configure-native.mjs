// Aplica os IDs do Google (.env) nos projetos nativos. Rode após preencher o .env:
//   npm run configure
// iOS: registra o "reversed client ID" como esquema de URL (retorno do login do Google).
import { readFile, writeFile } from 'node:fs/promises';

const env = Object.fromEntries(
  (await readFile(new URL('../.env', import.meta.url), 'utf8').catch(() => ''))
    .split('\n').map((l) => l.trim()).filter((l) => l && !l.startsWith('#') && l.includes('='))
    .map((l) => [l.slice(0, l.indexOf('=')).trim(), l.slice(l.indexOf('=') + 1).trim()]),
);

const iosId = env.VITE_GOOGLE_IOS_CLIENT_ID;
if (!iosId) {
  console.log('VITE_GOOGLE_IOS_CLIENT_ID vazio no .env — iOS não configurado.');
} else {
  const scheme = `com.googleusercontent.apps.${iosId.replace(/\.apps\.googleusercontent\.com$/, '')}`;
  const plistUrl = new URL('../ios/App/App/Info.plist', import.meta.url);
  let plist = await readFile(plistUrl, 'utf8');
  const block = `\t<key>CFBundleURLTypes</key>\n\t<array>\n\t\t<dict>\n\t\t\t<key>CFBundleURLName</key>\n\t\t\t<string>google-sign-in</string>\n\t\t\t<key>CFBundleURLSchemes</key>\n\t\t\t<array>\n\t\t\t\t<string>${scheme}</string>\n\t\t\t</array>\n\t\t</dict>\n\t</array>\n\t<key>GIDClientID</key>\n\t<string>${iosId}</string>\n`;
  plist = plist.replace(/\t<key>CFBundleURLTypes<\/key>\n\t<array>[\s\S]*?\n\t<\/array>\n\t<key>GIDClientID<\/key>\n\t<string>[^<]*<\/string>\n/, '');
  plist = plist.replace(/<\/dict>\s*<\/plist>\s*$/, `${block}</dict>\n</plist>\n`);
  await writeFile(plistUrl, plist);
  console.log(`iOS: esquema de URL ${scheme} registrado no Info.plist.`);
}
console.log('Android: nada a gravar — registre o pacote app.formatm + SHA-1 no Google Cloud (ver README).');
