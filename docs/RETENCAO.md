# City Empire — Retenção: o que existe de verdade e o que o Joao configuraria

**Resumo honesto (15/12/2026, verificado no código):** a retenção **dentro do
jogo** existe e funciona (código de recuperação, caixa de notificações com
preferências, notícias, fidelidade saudável). **E-mail (SMTP), login com
Google (OAuth) e push (FCM) não existem como integração**: o servidor declara
isso em `/api/version` (`googleLogin: false`, `emailRecovery: false`,
`pushNotifications: false`), não há biblioteca de e-mail/Firebase nas
dependências (só `pg`), nenhuma variável dessas integrações está no
`.env.example`/`render.yaml` e a UI diz ao jogador que aguarda configuração,
sem fingir. Este documento é o passo a passo exato do que o Joao
configuraria **se e quando decidir** — nada foi configurado, nenhuma conta
externa foi criada e **nenhum segredo deve ser colado no chat**: senha de app
e chaves vão pelo cofre seguro/painel do provedor, nunca em mensagem, código
ou documento.

## O que já existe (sem configurar nada)

| Recurso | Estado real | Onde |
|---|---|---|
| Código de recuperação de conta | ✅ Gerado no cadastro e na vinculação de convidado, mostrado **uma vez**, guardado só como hash; uso único (rotaciona ao recuperar e emite código novo). É hoje a **única** forma de recuperar a senha | `server/auth.mjs`, rotas de cadastro/recuperação em `server/app.mjs` |
| Caixa de notificações (inbox) | ✅ Notificações por conta (recompensa, notícias, resposta de suporte, cidade recuperada etc.), listar e marcar como lidas | `GET /api/notifications`, `POST /api/notifications/read` |
| Preferências de notificação | ✅ Ligar/desligar por tipo: construção, produção, eventos, recompensas, notícias — valem para a caixa do jogo. A resposta declara `pushAndroid: false` com aviso honesto | `GET/PUT /api/notifications/prefs` |
| Notícias dentro do jogo | ✅ `news`/`update`/`maintenance` publicadas pelo admin | `GET /api/news`, `docs/MANUAL-ADMIN.md` |
| Fidelidade saudável | ✅ Marcos por **tempo de conta** (7/30/90/180/365 dias + aniversários) com títulos/distintivos e cosméticos; sem streak diário, sem punição por ficar longe, sem pagamento | `server/loyalty.mjs`, `GET/PUT /api/me/loyalty`, aba 🎁 Recompensas |
| Métricas de retenção (admin) | ✅ DAU/WAU/MAU e coortes semanais no painel, com "sem dados suficientes" enquanto não houver período/coorte de verdade | `docs/MANUAL-ADMIN.md` |
| Recuperação de cidade pelo suporte | ✅ Revisões do save no servidor; admin restaura revisão anterior e o jogador é avisado na caixa | `docs/RECUPERACAO.md` |

Limite prático de hoje: quem perde a senha **e** o código de recuperação não
recupera a conta por e-mail (não há envio). Por isso o cadastro avisa para
guardar o código — e por isso SMTP é o primeiro item abaixo, se o Joao
quiser reduzir esse risco quando houver jogadores reais.

## 1. E-mail de recuperação (SMTP) — passo a passo do Joao

Pré-requisito de código (trabalho futuro, não feito): hoje **não há** rota de
"esqueci minha senha por e-mail" nem envio de e-mail no servidor. Configurar
SMTP sozinho não liga nada; é preciso implementar o fluxo (token de uso
único com validade, rate limit, modelo de e-mail PT/EN/ES, testes) e só
então virar `emailRecovery` para `true`. Ordem certa:

1. **Joao decide o provedor/remetente:** uma conta de e-mail do projeto (ex.
   Gmail com senha de app, ou provedor transacional). Domínio próprio melhora
   entregabilidade, mas não é obrigatório para começar.
2. **Joao gera a credencial no provedor:** no Gmail, ativar verificação em
   duas etapas e gerar uma **senha de app** específica para o City Empire
   (não é a senha da conta). Em provedor transacional, gerar a chave SMTP.
3. **Joao entrega a credencial pelo cofre seguro** (nunca no chat) para ser
   cadastrada como variável de ambiente no painel do Render — nomes a criar
   na implementação, por exemplo `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`,
   `SMTP_PASSWORD`, `SMTP_FROM`. Valor nenhum entra no repositório,
   `.env.example` só ganha os nomes vazios.
4. **Implementação + teste real:** fluxo de recuperação por e-mail convivendo
   com o código de recuperação atual (que continua valendo), envio testado
   de verdade para uma caixa do Joao, e só então `emailRecovery: true` e
   texto da UI atualizado. Sem teste real, continua declarado como não
   configurado.

## 2. Login com Google (OAuth) — passo a passo do Joao

Pré-requisito de código (não feito): não há rota OAuth, botão funcional nem
variáveis `GOOGLE_*` no servidor; `googleLogin: false` é a verdade atual.
Quando o Joao decidir:

1. **Joao cria/usa um projeto no Google Cloud** (conta dele) e configura a
   tela de consentimento OAuth (nome do app, e-mail de suporte, escopos
   mínimos: só identidade/e-mail — nada além do necessário para login).
2. **Joao cria a credencial "ID do cliente OAuth" (aplicativo da Web)** e
   cadastra as URIs de redirecionamento autorizadas. A URI exata depende da
   rota que a implementação criar; o formato esperado é
   `https://city-empire-6o3n.onrender.com/auth/google/callback` (mais a
   equivalente local para teste, ex. `http://localhost:PORTA/auth/google/callback`).
   Redirect errado = login falha; conferir caractere a caractere no console.
3. **Joao entrega Client ID e Client Secret pelo cofre seguro** para virarem
   variáveis no Render (ex. `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`) —
   secret nunca no chat/código/Git.
4. **Implementação + teste real:** vincular conta Google à conta existente
   **sem apagar progresso** (mesma regra da vinculação de convidado),
   tratar e-mail já cadastrado, e só então `googleLogin: true`. Atenção: no
   app Android futuro (Capacitor), o login Google dentro de WebView tem
   regras próprias — decidir junto com `docs/ANDROID.md`, não presumir que
   o fluxo web serve igual.

## 3. Push Android (FCM) — passo a passo do Joao

Pré-requisito maior: push de verdade exige **app Android** (hoje só PWA —
`docs/ANDROID.md`) + projeto Firebase. Sem AAB instalado no aparelho, não há
para onde enviar push; a caixa de notificações dentro do jogo é o que
existe até lá. Quando houver app:

1. **Joao cria um projeto no Firebase** (conta Google dele), registra o app
   Android com o mesmo `appId` do `capacitor.config.json`
   (`com.cityempire.game`) e baixa o `google-services.json` (arquivo futuro, ainda não existe no projeto) para a pasta
   `android/app/` do projeto Capacitor (arquivo de configuração do app; a
   **chave de servidor/credencial de envio** é segredo e vai pelo cofre).
2. **Implementação no app:** plugin de push do Capacitor, pedido de permissão
   de notificação ao jogador (opt-in claro, respeitando as preferências que
   já existem em `/api/notifications/prefs`), registro do token do aparelho
   no servidor ligado à conta.
3. **Implementação no servidor:** guardar tokens por conta/aparelho, enviar
   via FCM só os tipos que o jogador deixou ligados, remover token inválido,
   nunca push para induzir gasto ou sessão excessiva (mesma regra da
   fidelidade saudável).
4. **Credencial de envio pelo cofre seguro** para variável no Render; teste
   real num aparelho do Joao (app fechado recebendo aviso de evento/recompensa)
   e só então `pushNotifications: true` e o aviso `pushAndroid: false` sai.

Alternativa sem app: Web Push da PWA também exigiria implementação própria
(chaves VAPID, service worker recebendo push, permissão do navegador) — não
existe hoje e não deve ser prometida como se existisse.

## Ordem recomendada (quando houver jogadores reais)

1. **SMTP** primeiro: protege a conta de quem perdeu senha e código — é
   suporte/confiança, não marketing.
2. **Google OAuth** depois, se jogadores pedirem login mais fácil.
3. **FCM** por último, junto do app Android da Google Play.

Até lá, a retenção honesta é a que já funciona: jogo offline completo com
progresso salvo, caixa de avisos, notícias, fidelidade por tempo de conta e
suporte dentro do jogo — sem e-mail, sem push e sem fingir o contrário.
