# City Empire — Android: estado real da PWA e caminho até a Google Play

**Resumo honesto (15/12/2026):** hoje o jogo é uma **PWA instalável** pelo
navegador. **Não existe APK nem AAB gerado, nada foi publicado na Google
Play e nenhuma conta de desenvolvedor foi criada.** Este ambiente de
desenvolvimento **não tem Java nem Android SDK** (verificado nesta frente:
`java`/`javac`/`gradle`/`adb`/`sdkmanager` ausentes, sem pasta `android/`
nem `www/`, pacotes `@capacitor/*` não instalados), então o empacotamento
Android não pode ser compilado aqui. O caminho completo está abaixo; conta,
taxa e aparelho real são do Joao. Complementa `docs/GOOGLE-PLAY.md`
(checklist da loja) sem duplicá-lo.

## PWA instalável — o que foi verificado nos arquivos

| Peça | Estado real | Onde |
|---|---|---|
| Manifest | ✅ `name`/`short_name`, `display: standalone`, `orientation: portrait`, `start_url`/`scope`/`id` = `/`, `lang: pt-BR`, tema `#1971c2`, fundo `#b8ecb0`, categorias games/entertainment, 2 capturas `narrow` 780×1688 | `public/manifest.webmanifest` (servido em `/manifest.webmanifest`; cópia na raiz gerada pelo build) |
| Ícones | ✅ 192×192 e 512×512 (`purpose: any`), 512×512 `maskable`, apple-touch 180×180 — dimensões conferidas nos PNG | `assets/icon-192.png`, `assets/icon-512.png`, `assets/icon-maskable-512.png`, `assets/apple-touch-icon.png` |
| Service worker | ✅ registrado só via HTTP(S) (arquivo `file:` não registra); cache versionado pela versão do jogo, `skipWaiting` + `clients.claim`, caches antigos apagados ao ativar; aviso "nova versão pronta" ao jogador | `public/sw.js` (build gera `sw.js` na raiz), registro em `src/ui/online-ui.js` |
| Offline | ✅ shell do jogo em cache (`/`, `/sobre`, manifest, ícones); navegação network-first com **teto de 3,5s** (1.25: servidor acordando → abre pelo cache e atualiza em background); ícones/capturas stale-while-revalidate; **`/api/*`, `/health` e `/admin` nunca são cacheados** | `public/sw.js` |
| Instalação | ✅ manifest + apple-touch-icon injetados na página; botão de instalar só aparece quando o navegador oferece (`beforeinstallprompt`); no iPhone, "Adicionar à Tela de Início" pelo Safari | `src/ui/online-ui.js`, metas em `src/index.template.html` |
| Viewport/toque | ✅ `width=device-width, initial-scale=1, viewport-fit=cover`, `mobile-web-app-capable`/`apple-mobile-web-app-capable`, theme-color; jogo vertical pensado para toque (arrastar/pinça com limites de câmera) | `src/index.template.html` |

Limites da PWA que continuam verdadeiros: a **primeira** visita sem cache
ainda espera o servidor gratuito acordar (a mitigação encurta, não elimina —
`docs/PONTOS-FRACOS.md`); sem push do sistema operacional (notificações
ficam na caixa dentro do jogo — `docs/RETENCAO.md`); instalação depende do
navegador oferecer o prompt; save local é do navegador/aparelho (a nuvem
opcional resolve a troca de aparelho).

## Viewports e toque testáveis (o que já foi / falta testar)

- ✅ Capturas headless existentes: 390×844 (entrada nova,
  `screenshots/onboarding-*.png`), 360×640 (`screenshots/28-mapa-360x640.png`)
  e tablet 768×1024 (`screenshots/29-mapa-tablet-768x1024.png`), além das
  capturas mobile de cada fase em `screenshots/`.
- ❌ **Aparelho Android real: nunca testado.** É o dado que falta e só o Joao
  pode produzir: instalar a PWA no celular dele, jogar o roteiro de
  `docs/PLAYTEST.md`, fechar/reabrir, testar offline (modo avião depois da
  1ª visita) e, se possível, repetir num aparelho simples/de entrada
  (desempenho e toque em tela pequena são o risco real).
- Checklist rápido no aparelho: ícone na tela inicial com nome certo; abre
  em tela cheia (standalone) sem barra do navegador; toque constrói/coleta
  sem erro de alvo; pinça/arrastar não briga com o scroll da página; voltar
  do Android não perde a cidade; reabrir mostra a cidade salva.

## Caminho Capacitor → AAB (passo a passo, fora deste ambiente)

Pré-requisitos na máquina de build do Joao (ou de quem for compilar):
**Node 24, JDK e Android SDK (Android Studio)** — nenhum deles existe neste
ambiente, por isso nada disto foi executado aqui. A configuração já existe:
`capacitor.config.json` com `appId: com.cityempire.game`,
`appName: City Empire`, `webDir: www`, `androidScheme: https`,
`allowMixedContent: false`. (Atenção: o README antigo citava
`com.cityempire.app` num exemplo de `cap init`; o identificador que vale é o
do `capacitor.config.json` — decidir antes do primeiro envio à loja, porque
`appId` não muda depois de publicado.)

```bash
# na raiz do projeto, na máquina com Node 24 + JDK + Android SDK
npm install @capacitor/core @capacitor/cli @capacitor/android
npm run build
mkdir -p www
cp index.html www/
cp -r assets www/
cp manifest.webmanifest sw.js www/   # PWA dentro do app: revisar se o SW deve ficar
npx cap add android                  # gera a pasta android/ (não existe hoje)
npx cap sync
npx cap open android                 # abre no Android Studio
```

No Android Studio:

1. Conferir `appId`, nome, ícone (usar `store/icone-512.png` /
   `assets/icon-512.png` como base) e versão (`versionCode`/`versionName`
   coerentes com a versão do jogo, ex. 1.25.0-beta → `versionName 1.25.0`).
2. Testar em aparelho real conectado (ou emulador): instalar, jogar offline,
   sincronizar com a conta, fechar/reabrir, atualizar por cima sem perder a
   cidade.
3. Gerar a **chave de assinatura (keystore)** e guardar cópia segura **fora
   do repositório, nunca no Git** — perdida sem o Play App Signing, ela é
   irrecuperável e impede atualizar o app.
4. **Build > Generate Signed App Bundle** → gera o **AAB** para a Play Store
   (APK só para teste local direto no aparelho).
5. Subir no Play Console seguindo a ordem gradual de `docs/GOOGLE-PLAY.md`:
   teste interno → fechado → aberto → produção gradual, com ficha a partir
   de `store/` (descrições PT/EN/ES, categoria/classificação, segurança de
   dados) e privacidade/termos em URL pública (`/privacidade`, `/termos`).

Decisões a tomar no empacotamento (não tomadas aqui): o app carrega o jogo
embutido (`www`) e fala com o backend de produção para o online — a URL da
API dentro do app precisa apontar para o servidor publicado, e o CORS do
servidor (`CORS_ORIGIN`) precisa aceitar a origem do app; push (FCM) e
Billing/AdMob são integrações separadas, não vêm de graça com o Capacitor
(ver `docs/RETENCAO.md` e `docs/MONETIZACAO.md`).

## O que falta — e de quem é

| Falta | Quem resolve | Observação |
|---|---|---|
| Java/Android SDK + compilar AAB | máquina do Joao (ou ambiente futuro com SDK) | impossível neste ambiente; nenhum APK/AAB fingido |
| Conta Google Play de desenvolvedor + taxa única de registro | **Joao** (confirmar valor vigente no console) | identidade e, se vender itens, dados de pagamento/impostos |
| Aparelho(s) Android reais p/ teste | **Joao** | ideal: um simples e um intermediário; roteiro em `docs/PLAYTEST.md` |
| E-mail público de suporte p/ ficha da loja | Joao decide | não inventar endereço |
| Decidir lançar sem compras/anúncios (recomendado) ou com Billing/AdMob | Joao | hoje não há compras/anúncios; ver `docs/MONETIZACAO.md` |
| Regras vigentes do console (testadores/período p/ contas novas, API alvo) | conferir ao criar a conta | mudam com o tempo; não registradas aqui para não inventar |

Enquanto isso, a forma oficial de jogar no Android é a **PWA pelo
navegador** — e é isso que os textos de divulgação dizem
(`docs/LANCAMENTO.md`, `marketing/REDES-SOCIAIS.md`).
