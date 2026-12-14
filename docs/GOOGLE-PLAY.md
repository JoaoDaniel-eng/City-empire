# City Empire — Publicação no Google Play: passo a passo (Fase 4)

**Estado real: nada foi publicado, nenhum AAB foi gerado.** Este ambiente não
tem Java/Android SDK, então o empacotamento Android não pode ser compilado
aqui. Abaixo está o caminho completo e o que o Joao precisa providenciar.

## O que já está preparado
- Jogo web completo em arquivo único (`index.html`), pronto para virar o
  conteúdo do app via **Capacitor** (`capacitor.config.json` na raiz).
- Ícone 512×512, gráfico de destaque 1024×500, capturas reais e textos da loja
  em `store/` (PT-BR/EN/ES), categoria e classificação sugeridas.
- Privacidade e termos em `docs/PRIVACIDADE.md` e `docs/TERMOS.md` (precisam
  de URL pública — o deploy resolve isso).
- Backend com contas/sincronização pronto para deploy (Render + Neon).

## Checklist do que o Joao precisa providenciar
- [ ] Criar o repositório privado `city-empire` no GitHub e liberar o App do
      Muse (destrava o deploy online já autorizado).
- [ ] Conta de desenvolvedor Google Play (taxa única de registro — **confirmar
      o valor atual no console**, não registrado aqui para não inventar).
- [ ] Verificação de identidade da conta e dados de pagamento/impostos, se for
      vender itens (Billing).
- [ ] Decidir: lançar sem compras/anúncios primeiro (recomendado) ou já com
      Billing/AdMob (exige os passos de `docs/MONETIZACAO.md`).
- [ ] Aparelho(s) Android reais para teste (ideal: um simples e um intermediário).
- [ ] Playtest próprio do ritmo do jogo antes do lançamento aberto.
- [ ] E-mail de suporte público para a ficha da loja.

## Empacotamento Android (fora deste ambiente)
Pré-requisitos na máquina de build: Node 24, JDK e Android SDK (Android Studio).
```bash
npm install @capacitor/core @capacitor/cli @capacitor/android
npm run build
mkdir -p www && cp index.html www/ && cp -r assets www/
npx cap add android
npx cap sync
# abrir no Android Studio, gerar chave de assinatura (keystore) e
# Build > Generate Signed App Bundle (AAB) para a Play Store.
```
A chave de assinatura (keystore) é **irrecuperável se perdida sem o Play App
Signing** — guardar cópia segura fora do repositório, nunca no Git.

## Lançamento gradual recomendado
1. **Teste interno** — só o Joao e conhecidos; validar instalação, save,
   sincronização e desempenho em aparelhos reais.
2. **Teste fechado** — grupo pequeno; coletar feedback e corrigir.
   (Contas novas podem ter exigências de testadores/período no console —
   confirmar as regras vigentes ao criar a conta.)
3. **Teste aberto** — qualquer pessoa pode entrar; monitorar crashes/ANRs.
4. **Produção gradual** — começar com uma fração dos usuários e ampliar
   conforme estabilidade, nunca 100% de uma vez.

## Requisitos e políticas a verificar no Play Console (antes de enviar)
- Formulário de **segurança de dados** coerente com `store/seguranca-de-dados.md`.
- **Classificação indicativa** pelo questionário oficial (sugestão em `store/`).
- Política de privacidade em URL pública e acessível.
- Público-alvo e conteúdo; se mirar crianças, regras adicionais se aplicam
  (o jogo é pensado para público geral, sem chat aberto).
- Exclusão de conta: o jogo já tem exclusão e exportação de dados na conta;
  a Play também pede um caminho web de solicitação — publicar a página junto
  com o deploy.
- Nível de API alvo e formato AAB conforme exigência vigente do console.
