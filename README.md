# Form ATM

Ficha de avaliação da articulação temporomandibular (ATM) e hábitos orais (OBC) para fisioterapeutas.
A profissional entra com a conta Google, as fichas ficam **no Google Drive dela** (pasta “Form ATM”) e
cada ficha pode ser impressa em A4 para o fichário físico.

- **Sem servidor próprio**: o app fala direto com a API do Google Drive.
- **Escopo mínimo** `drive.file`: o app só enxerga os arquivos que ele mesmo criou.
- **Plataformas**: navegador (PWA instalável), Android e iOS (Capacitor), macOS (Tauri) — o mesmo código web.

## Estrutura

| Caminho | O que é |
|---|---|
| `src/core.js` | Modelo da ficha, escalas, progresso |
| `src/app.js` | Telas: login, pacientes, ficha em 7 etapas |
| `src/drive.js` | Google Drive como banco: listar, salvar, abrir, excluir fichas (JSON) |
| `src/print.js` | Ficha completa para impressão A4 |
| `src/auth/` | Login Google por plataforma: `web.js` (navegador), `native.js` (Android/iOS), `tauri.js` (macOS) |
| `src/demo.js` | Modo demonstração — só em desenvolvimento (`?demo`) |
| `src-tauri/` | App do macOS (Rust): login OAuth com PKCE, token no Keychain, impressão |
| `android/`, `ios/` | Projetos nativos gerados pelo Capacitor |

## Rodar

```bash
npm install
npm run dev          # http://localhost:5747  (http://localhost:5747/?demo testa sem Google)
npm test
```

## Configurar o Google Cloud (uma vez)

Tudo no **mesmo projeto** do Google Cloud — assim uma ficha criada no celular aparece no Mac e no navegador.

1. Crie um projeto em <https://console.cloud.google.com> e ative a **Google Drive API**.
2. **Tela de permissão OAuth** (Google Auth Platform → Branding/Audience):
   tipo **Externo**, nome “Form ATM”, logo, e-mail de suporte, links da página inicial e da **política de privacidade**.
   Em *Data access*, adicione os escopos `openid`, `email`, `profile` e `.../auth/drive.file`.
   Enquanto estiver em **Teste**, cadastre em *Test users* as contas que vão testar (até 100).
3. **Credenciais → Criar ID do cliente OAuth**, um para cada plataforma:

   | Tipo | Configuração | Vai em `.env` |
   |---|---|---|
   | Aplicativo da Web | Origens JS: `http://localhost:5747` e o domínio onde o PWA ficar hospedado | `VITE_GOOGLE_WEB_CLIENT_ID` |
   | iOS | Bundle ID `app.formatm` | `VITE_GOOGLE_IOS_CLIENT_ID` |
   | Android | Pacote `app.formatm` + SHA-1 (um cliente para cada chave: debug, release e a da Play) | — (não vai no app) |
   | App para computador | — | `VITE_GOOGLE_DESKTOP_CLIENT_ID` e `..._SECRET` |

4. `cp .env.example .env`, preencha, e rode `npm run configure` (grava o esquema de URL do login no iOS).

> O SHA-1 do Android sai com `cd android && ./gradlew signingReport`. O da Play Store fica em
> Play Console → Integridade do app → Certificado da chave de assinatura.

## Gerar os apps

```bash
npm run mac          # macOS em modo desenvolvimento (Tauri)
npm run mac:build    # gera Form ATM.app e .dmg em src-tauri/target/release/bundle
npm run ios          # compila o web, sincroniza e abre no Xcode
npm run android      # compila o web, sincroniza e abre no Android Studio
npm run build        # PWA em dist/ — hospede em qualquer servidor estático com HTTPS
```

Requisitos: Node 24+, Rust (macOS), Xcode 27 (iOS), Android Studio com SDK 37 e JDK 21 (Android).

## Publicar para vários profissionais

- **Google**: em *Audience*, mude de Teste para **Em produção** e peça a verificação da marca.
  Com `drive.file` (escopo não restrito) não é exigida a auditoria de segurança paga.
- **Apple**: conta Apple Developer (US$ 99/ano) → App Store Connect / TestFlight. Assinatura e
  notarização também para o `.dmg` do macOS fora da Mac App Store.
- **Google Play**: conta de desenvolvedor (US$ 25, uma vez) → registre o SHA-1 da *Play App Signing*.
- **Privacidade (LGPD)**: são dados de saúde (dados sensíveis). Publique uma política de privacidade
  dizendo que as fichas ficam só no Drive da profissional e que o app não coleta nem transmite dados
  para servidores próprios. A profissional é a controladora dos dados dos pacientes dela.

## Mapa da dor em 3D

A etapa 5 tem duas formas de marcar, que gravam no mesmo lugar (`painMap.structures`):
**Ilustração** (padrão; 6 vistas anatômicas — frente, lados, trás e duas profundas sem a mandíbula,
para os pterigoideos e a ATM — sem WebGL) e **Cabeça 3D** (three.js). No 3D a pessoa gira a
cabeça 360°, liga/desliga ossos e músculos e toca nos músculos ou na ATM para marcar dor (lado direito/
esquerdo). As marcações vão para `painMap.structures` e aparecem na revisão e na impressão (lista +
três imagens: frente, lado direito e lado esquerdo).

- O código 3D e o modelo (~0,8 MB) só são baixados quando alguém abre a aba 3D; ficam no cache offline do PWA.
- Modelo: Z-Anatomy (CC BY-SA 4.0), baseado em BodyParts3D © DBCLS (CC BY 4.0). Os créditos aparecem
  no app e na ficha impressa. Detalhes em `src/anatomy/LICENSE-modelo-3d.md`.
- Para regenerar: baixe `SkeletalSystem100.fbx`, `MuscularSystem100.fbx` e `Joints100.fbx` do repositório
  do Z-Anatomy e rode `node tools/build-anatomy.mjs <pasta>`.

- Ilustrações 2D: geradas do mesmo modelo com `node tools/render-2d.mjs` (precisa de `npm run dev` rodando e do
  Google Chrome). Saem em `src/anatomy/2d/` (imagem `.webp` + mapa de toque `-id.png` por vista).

## Ícone e marca

Símbolo: arcadas vistas de frente com setas de apertamento (desenho original do autor do projeto),
redesenhado em vetor nas cores do sistema (contorno teal #187C78, gengiva #8CC8BF, dentes brancos).
`node tools/brand.mjs` regera `src/ui/brand-glyph.js` e os SVGs em `public/assets/`.
