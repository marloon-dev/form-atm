<div align="center">

<img src="public/assets/icon.svg" width="96" alt="Ícone do Form ATM: arcadas dentárias com setas de apertamento">

# Form ATM

**Ficha de avaliação da ATM e hábitos orais para fisioterapeutas**<br>
Avaliação clínica em 7 etapas, mapa da dor anatômico em 2D e 3D, fichas salvas no Google Drive da própria profissional e impressão pronta em A4.

[![Release](https://img.shields.io/github/v/release/marloon-dev/form-atm?label=vers%C3%A3o&color=187c78)](https://github.com/marloon-dev/form-atm/releases/latest)
[![Site](https://img.shields.io/badge/abrir%20no%20navegador-online-187c78?logo=googlechrome&logoColor=white)](https://marloon-dev.github.io/form-atm/)
![Plataformas](https://img.shields.io/badge/plataformas-Web%20%C2%B7%20Android%20%C2%B7%20Mac%20%C2%B7%20Windows%20%C2%B7%20Linux-1b3042)
![Dados](https://img.shields.io/badge/dados-no%20seu%20Google%20Drive-0b5552?logo=googledrive&logoColor=white)

**[Conhecer o Form ATM](https://marloon-dev.github.io/form-atm/lancamento/)** · **[Abrir no navegador](https://marloon-dev.github.io/form-atm/)** · **[Baixar instaladores](https://github.com/marloon-dev/form-atm/releases/latest)** · **[Política de privacidade](https://marloon-dev.github.io/form-atm/privacidade.html)**

<br>

<img src="public/lancamento/img/capa.webp" alt="Form ATM no computador (mapa da dor) e no celular (lista de pacientes)">

</div>

---

## Sumário

- [Por que o Form ATM](#por-que-o-form-atm)
- [Baixar e instalar](#baixar-e-instalar)
- [Funcionalidades](#funcionalidades)
- [Tour pelas telas](#tour-pelas-telas)
- [Privacidade e dados](#privacidade-e-dados)
- [Design do sistema](#design-do-sistema)
- [Arquitetura](#arquitetura)
- [Para desenvolvedores](#para-desenvolvedores)
- [Créditos](#créditos)

---

## Por que o Form ATM

| | |
|---|---|
| 🩺 **Feito para o consultório** | A ficha segue a ordem da avaliação clínica: paciente, sintomas, movimento, palpação, mapa da dor, hábitos e revisão. |
| ☁️ **Sem servidor, sem mensalidade** | O app fala direto com o Google Drive. As fichas são arquivos da profissional, não de uma empresa. |
| 🔒 **Acesso mínimo** | Usa o escopo `drive.file`: o app só enxerga os arquivos que ele mesmo criou, nunca o resto do Drive. |
| 🧠 **Anatomia de verdade** | Marque a dor tocando nos músculos, em ilustrações anatômicas ou numa cabeça 3D que gira 360°. |
| 🖨️ **Pronto para o fichário** | Cada ficha sai em A4, com as ilustrações das regiões marcadas. |
| 📱 **Em qualquer aparelho** | Navegador, celular, tablet e computador, com o mesmo login e as mesmas fichas. |

## Baixar e instalar

| Aparelho | Como instalar | Atualizações |
|---|---|---|
| 🌐 **Navegador** (qualquer aparelho) | Abra **[marloon-dev.github.io/form-atm](https://marloon-dev.github.io/form-atm/)**. No celular: *Adicionar à tela inicial*. | Automáticas, ao abrir |
| 🤖 **Android** | Baixe o `.apk` na [página de releases](https://github.com/marloon-dev/form-atm/releases/latest) e permita *instalar apps desconhecidos*. | O app avisa e baixa a versão nova |
| 🍎 **Mac** (Apple Silicon e Intel) | Baixe o `.dmg`. Na primeira vez: botão direito no app → **Abrir**. | Automáticas, com um clique |
| 🪟 **Windows** | Baixe o `.msi` ou o `-setup.exe`. Se aparecer o aviso do SmartScreen: **Mais informações → Executar assim mesmo**. | Automáticas, com um clique |
| 🐧 **Linux** | `.AppImage` (qualquer distribuição) ou `.deb` (Ubuntu/Debian). | Automáticas no `.AppImage` |
| 📱 **iPhone / iPad** | Pelo Safari: **Compartilhar → Adicionar à Tela de Início**. | Automáticas, ao abrir |

> Ao publicar uma versão nova, quem já tem o app instalado recebe um aviso **“Nova versão disponível”**. As fichas continuam no Google Drive e nada se perde na atualização.

## Funcionalidades

### Conta e fichas
- **Login com Google**, a mesma conta em todos os aparelhos.
- **Nome da profissional** pedido no primeiro acesso e preenchido automaticamente em toda ficha nova; dá para editar em *Conta*.
- **Lista de pacientes** com busca por nome, data da avaliação e da última alteração, impressão direta e atalho para abrir.
- **Salvamento automático no Drive**: cada ficha vira um arquivo na pasta **“Form ATM”**. O indicador mostra *Salvando…*, *Salvo no Google Drive* ou *Sem conexão — salvo neste dispositivo*.
- **Funciona sem internet**: o rascunho fica no aparelho e sobe para o Drive quando a conexão volta.
- **Exportar JSON** da ficha para backup ou para levar a outro sistema.

### A ficha em 7 etapas
| Etapa | O que registra |
|---|---|
| **1. Paciente** | Nome, idade, data da avaliação, profissional responsável e observações. |
| **2. Sintomas** | Cefaleia por lado (temporal, masseter, ATM, outro), padrão de abertura (reto, desvio corrigido ou não corrigido), ruídos articulares (estalido e crepitação na abertura e na lateralidade) e travamento. |
| **3. Movimento** | Abertura sem dor e máxima, lateralidades e protrusão em milímetros, com a dor relatada em cada movimento e lado. |
| **4. Palpação** | Masseter, pterigoideos, 4 pontos da ATM e musculatura acessória (supra-hióideos, ECOM, suboccipitais, trapézio): dor, dor referida e espalhamento por lado, com o atalho *“marcar o resto como Não”*. |
| **5. Mapa da dor** | Marcação anatômica em **ilustrações** (6 vistas) ou **cabeça 3D**. Veja abaixo. |
| **6. Hábitos orais** | Checklist de comportamentos orais (OBC): 2 itens do sono e 19 da vigília, cada um na sua escala de frequência. |
| **7. Revisão** | Resumo de tudo, com o status de cada etapa e atalhos para corrigir o que falta. |

Um **indicador de preenchimento** mostra o progresso da ficha; no celular, as etapas ficam numa barra compacta que abre a lista completa.

### Mapa da dor anatômico
- **Ilustração**: seis vistas renderizadas de um modelo anatômico real (frente, direita, esquerda, trás e duas vistas **profundas** sem a mandíbula, para os pterigoideos e a ATM). Toque no músculo para marcar; um alfinete com o nome aparece sobre ele e as miniaturas mostram quantas marcações cada vista tem.
- **Cabeça 3D**: gire 360°, aproxime, ligue e desligue ossos e músculos e toque para marcar.
- **10 estruturas por lado**: masseter, temporal, pterigoideo medial e lateral, ATM, supra-hióideos, ECOM, suboccipitais, trapézio superior e esplênio da cabeça.
- As duas formas gravam no mesmo lugar, então dá para alternar sem perder nada.

### Impressão em A4
- Ficha completa em A4, pronta para o fichário físico, com a lista de estruturas com dor e as **ilustrações das vistas marcadas**. As vistas profundas entram sozinhas quando há pterigoideo marcado.
- Funciona no navegador, no celular e no computador.

## Tour pelas telas

<table>
<tr><th width="68%">Computador</th><th>Celular</th></tr>
<tr>
<td><img src="public/lancamento/img/desktop-01-login.webp" alt="Tela de login no computador"></td>
<td><img src="public/lancamento/img/mobile-01-login.webp" alt="Tela de login no celular"></td>
</tr>
<tr><td colspan="2"><b>Entrar com Google.</b> Um botão, sem cadastro. As fichas ficam no Drive da própria conta.</td></tr>
<tr>
<td><img src="public/lancamento/img/desktop-02-pacientes.webp" alt="Lista de pacientes no computador"></td>
<td><img src="public/lancamento/img/mobile-02-pacientes.webp" alt="Lista de pacientes no celular"></td>
</tr>
<tr><td colspan="2"><b>Pacientes.</b> Busca por nome, impressão direta e acesso rápido a cada ficha.</td></tr>
<tr>
<td><img src="public/lancamento/img/desktop-03-paciente.webp" alt="Etapa Paciente no computador"></td>
<td><img src="public/lancamento/img/mobile-03-paciente.webp" alt="Etapa Paciente no celular"></td>
</tr>
<tr><td colspan="2"><b>1 · Paciente.</b> Identificação, com a profissional já preenchida.</td></tr>
<tr>
<td><img src="public/lancamento/img/desktop-04-sintomas.webp" alt="Etapa Sintomas no computador"></td>
<td><img src="public/lancamento/img/mobile-04-sintomas.webp" alt="Etapa Sintomas no celular"></td>
</tr>
<tr><td colspan="2"><b>2 · Sintomas.</b> Cartões lado a lado para direito e esquerdo.</td></tr>
<tr>
<td><img src="public/lancamento/img/desktop-05-movimento.webp" alt="Etapa Movimento no computador"></td>
<td><img src="public/lancamento/img/mobile-05-movimento.webp" alt="Etapa Movimento no celular"></td>
</tr>
<tr><td colspan="2"><b>3 · Movimento.</b> Medidas em milímetros, com teclado numérico no celular.</td></tr>
<tr>
<td><img src="public/lancamento/img/desktop-06-palpacao.webp" alt="Etapa Palpação no computador"></td>
<td><img src="public/lancamento/img/mobile-06-palpacao.webp" alt="Etapa Palpação no celular"></td>
</tr>
<tr><td colspan="2"><b>4 · Palpação.</b> Sim/Não por estrutura e lado, com o atalho para marcar o restante como Não.</td></tr>
<tr>
<td><img src="public/lancamento/img/desktop-07-mapa-ilustracao.webp" alt="Mapa da dor em ilustração no computador"></td>
<td><img src="public/lancamento/img/mobile-07-mapa-ilustracao.webp" alt="Mapa da dor em ilustração no celular"></td>
</tr>
<tr><td colspan="2"><b>5 · Mapa da dor (ilustração).</b> Toque no músculo para marcar. As miniaturas trocam a vista e contam as marcações.</td></tr>
<tr>
<td><img src="public/lancamento/img/desktop-08-mapa-3d.webp" alt="Mapa da dor em 3D no computador"></td>
<td><img src="public/lancamento/img/mobile-08-mapa-3d.webp" alt="Mapa da dor em 3D no celular"></td>
</tr>
<tr><td colspan="2"><b>5 · Mapa da dor (3D).</b> Cabeça que gira 360°, com camadas de ossos e músculos.</td></tr>
<tr>
<td><img src="public/lancamento/img/desktop-09-habitos.webp" alt="Etapa Hábitos orais no computador"></td>
<td><img src="public/lancamento/img/mobile-09-habitos.webp" alt="Etapa Hábitos orais no celular"></td>
</tr>
<tr><td colspan="2"><b>6 · Hábitos orais.</b> Escalas de frequência com toque grande, uma pergunta por linha.</td></tr>
<tr>
<td><img src="public/lancamento/img/desktop-10-revisao.webp" alt="Etapa Revisão no computador"></td>
<td><img src="public/lancamento/img/mobile-10-revisao.webp" alt="Etapa Revisão no celular"></td>
</tr>
<tr><td colspan="2"><b>7 · Revisão.</b> Resumo de cada etapa, com status e atalho para editar.</td></tr>
</table>

<sub>Capturas do app em modo demonstração, com pacientes fictícios.</sub>

## Privacidade e dados

- **Sem servidor próprio**: não existe banco de dados do Form ATM. Cada ficha é um arquivo JSON no Google Drive da profissional, na pasta **“Form ATM”**.
- **Escopo mínimo** `drive.file`: o app só acessa o que ele próprio criou. Documentos, fotos e outros arquivos do Drive ficam fora do alcance.
- **LGPD**: ficha de saúde é dado sensível. A profissional é a controladora dos dados dos pacientes dela, e o app não coleta nem transmite nada para terceiros. Detalhes na [política de privacidade](https://marloon-dev.github.io/form-atm/privacidade.html).
- **Login no computador**: o token de acesso fica no cofre de senhas do sistema (Keychain no Mac, Gerenciador de Credenciais no Windows, Secret Service no Linux).
- **Para revogar o acesso**: [myaccount.google.com/permissions](https://myaccount.google.com/permissions). As fichas continuam no Drive.

## Design do sistema

O visual foi pensado para o uso clínico: leitura rápida, toque confortável e nada que distraia da avaliação.

**Paleta**

| Cor | Hex | Uso |
|---|---|---|
| ![](https://img.shields.io/badge/-%20%20%20%20%20-187c78) Teal | `#187C78` | Marca, ações principais, progresso |
| ![](https://img.shields.io/badge/-%20%20%20%20%20-1b3042) Navy | `#1B3042` | Barra lateral, títulos, fundo das vistas anatômicas |
| ![](https://img.shields.io/badge/-%20%20%20%20%20-7458a6) Violeta | `#7458A6` | Lado **esquerdo** (sempre a mesma cor, em toda a ficha) |
| ![](https://img.shields.io/badge/-%20%20%20%20%20-d67862) Coral | `#D67862` | Estruturas marcadas com dor |
| ![](https://img.shields.io/badge/-%20%20%20%20%20-f3f6f8) Névoa | `#F3F6F8` | Fundo da aplicação |

**Princípios**
- **Mobile-first e responsivo**: o mesmo código vira barra lateral no computador e barra de abas inferior no celular (quebra em 900 px). Área de toque de 40 px, que sobe para 44 px em telas de toque.
- **Fluxo guiado**: uma etapa por vez, com progresso visível, botões *Anterior/Continuar* fixos e revisão final com o que falta.
- **Direito e esquerdo sempre consistentes**: cartões pareados com cor e rótulo fixos por lado.
- **Tokens de design**: espaçamento em escala de 4 px (`--s1` a `--s10`), raios de 8 a 20 px, cores e tipografia em variáveis CSS em `src/styles.css`.
- **Acessibilidade**: link *Pular para o conteúdo*, foco visível em todos os controles, avisos em `aria-live`, grupos de rádio rotulados, navegação por teclado no 3D e respeito ao *reduzir movimento* do sistema.
- **Estado sempre visível**: o indicador de sincronização diz se a ficha está salva, salvando ou sem conexão.
- **Marca própria**: arcadas dentárias com setas de apertamento, desenho original redesenhado em vetor nas cores do sistema (`tools/brand.mjs`).

## Arquitetura

```mermaid
flowchart LR
  subgraph App["Form ATM: um só código web (Vite + JS)"]
    UI["Telas e ficha<br>src/app.js"] --> Core["Modelo da ficha<br>src/core.js"]
    UI --> Anat["Mapa da dor<br>ilustrações e three.js"]
    UI --> Print["Impressão A4<br>src/print.js"]
    UI --> Drive["Drive como banco<br>src/drive.js"]
  end
  Drive <-->|"API REST v3<br>escopo drive.file"| GD[("Google Drive<br>da profissional")]
  App --> PWA["Navegador / PWA<br>GitHub Pages"]
  App --> Cap["Android e iOS<br>Capacitor"]
  App --> Tauri["Mac, Windows e Linux<br>Tauri (Rust)"]
```

| Camada | Tecnologia |
|---|---|
| Interface | JavaScript puro + Vite, CSS com tokens, PWA com cache offline (Workbox) |
| 3D e ilustrações | three.js, modelo Z-Anatomy otimizado (glTF + meshopt, ~0,7 MB) |
| Login | Google Identity Services (web), Capacitor Social Login (Android/iOS), OAuth com PKCE em Rust (computador) |
| Apps | Capacitor 9 (Android/iOS) e Tauri 2 (Mac, Windows, Linux) com atualização automática assinada |
| Publicação | GitHub Pages (site) e GitHub Actions (instaladores de todas as plataformas a cada tag) |

## Para desenvolvedores

<details>
<summary><b>Rodar localmente</b></summary>

```bash
npm install
npm run dev          # http://localhost:5747
                     # http://localhost:5747/?demo  → testa sem Google (login e Drive simulados)
npm test
```

Requisitos: Node 24+, Rust (apps de computador), Android Studio com SDK 37 e JDK 21 (Android), Xcode (iOS).

| Caminho | O que é |
|---|---|
| `src/core.js` | Modelo da ficha, escalas, progresso |
| `src/app.js` | Telas: login, perfil, pacientes, ficha em 7 etapas |
| `src/drive.js` | Google Drive como banco: listar, salvar, abrir, excluir fichas (JSON) e perfil |
| `src/print.js` | Ficha completa para impressão A4 |
| `src/update.js` | Aviso e instalação de novas versões |
| `src/auth/` | Login Google por plataforma: `web.js`, `native.js` (Android/iOS), `tauri.js` (computador) |
| `src/anatomy/` | Mapa da dor: modelo 3D, ilustrações 2D e mapas de toque |
| `src/demo.js` | Modo demonstração, só em desenvolvimento (`?demo`) |
| `src-tauri/` | App de computador (Rust): login OAuth com PKCE, token no cofre do sistema, impressão, atualização |
| `android/`, `ios/` | Projetos nativos do Capacitor |
| `tools/` | Geradores: modelo 3D, ilustrações, ícones e capturas do README |
| `public/lancamento/` | Página de lançamento (HTML/CSS/JS puros, sem dependências) e as capturas de tela |
</details>

<details>
<summary><b>Configurar o Google Cloud</b></summary>

Tudo no **mesmo projeto** do Google Cloud, para que uma ficha criada no celular apareça no computador e no navegador.

1. Ative a **Google Drive API**.
2. Em **Google Auth Platform**: público **Externo**, publicado **Em produção**, escopos `openid`, `email`, `profile` e `.../auth/drive.file`, com os links da página inicial e da política de privacidade.
3. Crie um cliente OAuth para cada plataforma:

   | Tipo | Configuração | Onde vai |
   |---|---|---|
   | Aplicativo da Web | Origens: `http://localhost:5747` e `https://marloon-dev.github.io` | `VITE_GOOGLE_WEB_CLIENT_ID` (`.env` e variável do repositório) |
   | App para computador | — | `VITE_GOOGLE_DESKTOP_CLIENT_ID` (variável) e `GOOGLE_DESKTOP_CLIENT_SECRET` (segredo) |
   | Android | Pacote `app.formatm` + SHA-1 da chave de assinatura | Não vai no app |
   | iOS | Bundle ID `app.formatm` | `VITE_GOOGLE_IOS_CLIENT_ID` |

4. `cp .env.example .env`, preencha e rode `npm run configure` (esquema de URL do login no iOS).
</details>

<details>
<summary><b>Publicar uma versão nova</b></summary>

1. Mude a versão em **um lugar só**, o `package.json`. Android e computador leem dali.
2. Faça o commit e crie a tag:
   ```bash
   git tag v1.0.1 && git push origin v1.0.1
   ```
3. O GitHub Actions (`.github/workflows/release.yml`) compila tudo e cria um **release em rascunho** com:
   `.dmg` (Mac universal) · `.msi` e `-setup.exe` (Windows) · `.AppImage` e `.deb` (Linux) · `.apk` e `.aab` (Android) · `.zip` (web) · `latest.json` (atualizações).
4. Confira os arquivos e clique em **Publish release**. A partir daí, os apps instalados recebem o aviso de nova versão.

As chaves de assinatura (Android e atualizações do computador) ficam nos segredos do repositório. Para criá-las do zero, use `scripts/android-keystore.sh` e `scripts/updater-key.sh`; guarde a cópia de `~/Projetos/FormATM-chaves` em lugar seguro, porque sem ela não dá para atualizar os apps já instalados.
</details>

<details>
<summary><b>Regenerar modelo 3D, ilustrações, ícones e capturas</b></summary>

| Comando | Gera |
|---|---|
| `node tools/build-anatomy.mjs <pasta-fbx>` | `src/anatomy/cabeca-pescoco.glb` a partir dos FBX do Z-Anatomy |
| `node tools/render-2d.mjs` | As 6 vistas em `src/anatomy/2d/` (imagem `.webp` + mapa de toque `-id.png`) |
| `node tools/brand.mjs` | Símbolo da marca (`src/ui/brand-glyph.js`) e SVGs em `public/assets/` |
| `node tools/screenshots.mjs` | As capturas e a capa deste README em `public/lancamento/img/` |

Os comandos de ilustração e de capturas precisam do `npm run dev` rodando e do Google Chrome instalado.
</details>

## Créditos

- **Modelo anatômico**: [Z-Anatomy](https://www.z-anatomy.com/) (CC BY-SA 4.0), baseado no BodyParts3D © DBCLS (CC BY 4.0). Detalhes em [`src/anatomy/LICENSE-modelo-3d.md`](src/anatomy/LICENSE-modelo-3d.md).
- **Checklist de comportamentos orais** (OBC): instrumento do protocolo DC/TMD.
- **Ícone e marca**: desenho original do autor, vetorizado nas cores do sistema.

<div align="center"><sub>Feito por <a href="https://github.com/marloon-dev">Marlon Nunes Vieira</a> para fisioterapeutas que cuidam da ATM.</sub></div>
