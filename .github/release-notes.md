## Form ATM

Ficha de avaliação da ATM e hábitos orais. As fichas ficam no **seu Google Drive**; o app não tem servidor.

### Novidades da 1.0.4
- **Dados pessoais completos:** data de nascimento (a idade é calculada sozinha), sexo, profissão e contato.
- **Contato com código do país:** bandeira e DDI de todos os países, com Portugal (+351) já selecionado.
- **Mapa da dor:** a mandíbula aparece inteira nas vistas profundas, e os nomes das marcações não ficam mais um por cima do outro.
- **Ficha impressa e PDF** sem os campos de assinatura.

A 1.0.3 corrigiu a tela de hábitos orais, que voltava ao topo ao responder.

### Qual baixar
| Aparelho | Arquivo |
|---|---|
| **Navegador (qualquer aparelho)** | Abra https://marloon-dev.github.io/form-atm/ — no celular, use "Adicionar à tela inicial" |
| **Android** | `Form-ATM-…-android.apk` |
| **Mac** (Apple Silicon e Intel) | `.dmg` |
| **Windows** | `.msi` ou `-setup.exe` |
| **Linux** | `.AppImage` (qualquer distribuição) ou `.deb` (Ubuntu/Debian) |
| **iPhone / iPad** | Pelo navegador (Safari → Compartilhar → Adicionar à Tela de Início) |

### Primeira abertura
- **Android:** permita "instalar apps desconhecidos" para o navegador ou gerenciador de arquivos.
- **Mac:** clique com o botão direito no app → **Abrir** → **Abrir** (o app ainda não é assinado pela Apple).
- **Windows:** se aparecer "O Windows protegeu o computador", clique em **Mais informações → Executar assim mesmo**.
- **Linux (.AppImage):** dê permissão de execução (`chmod +x`) e abra.

### Atualizações
Quem já tem o app recebe as próximas versões assim:
- **Computador (Mac, Windows, Linux .AppImage):** o app avisa e se atualiza sozinho ao clicar em "Atualizar agora".
- **Android:** o app avisa e baixa o APK novo, que instala por cima mantendo os dados.
- **Navegador:** atualiza sozinho ao abrir.

### Conferir se o arquivo é original
Os instaladores de Mac e Windows ainda não têm assinatura paga da Apple/Microsoft. Para conferir que o arquivo baixado é exatamente o publicado aqui:
- **Soma SHA-256:** compare com o `SHA256SUMS.txt` deste release (`shasum -a 256 arquivo` no Mac/Linux, `certutil -hashfile arquivo SHA256` no Windows).
- **Atestado de origem:** `gh attestation verify arquivo --repo marloon-dev/form-atm` confirma que ele foi compilado pelo GitHub a partir do código deste repositório.
