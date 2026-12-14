# City Empire — Bugs e limitações conhecidos (1.1.1-beta)

## Bloqueios de publicação (não são bugs de código)
1. Deploy online não executado: falta o repositório `city-empire` no GitHub
   (criação pela API falhou com 403) e a liberação do App pelo Joao.
2. AAB/APK não gerado: sem Java/Android SDK neste ambiente.
3. Compras/anúncios reais impossíveis sem conta Google Play/Billing/AdMob.
4. Sem teste em aparelhos Android físicos e sem playtest do Joao.

## Limitações conhecidas do jogo
- Textos dinâmicos de relatórios, painel Online, gestores, crises e missões
  diárias/semanais ainda em PT-BR mesmo com idioma EN/ES.
- Sem ruas desenhadas/veículos animados; transporte é sistema econômico.
- Atribuição de gestor cicla opções, sem seletor completo.
- Tesouro acumula muito após completar o catálogo (prestígio é Fase 5).
- Música é uma melodia simples gerada por WebAudio, não trilha produzida.
- Ícone/arte gerados por código: funcionais, mas um ilustrador elevaria o padrão.
- Render gratuito (quando houver deploy) dorme sem uso: primeira requisição
  pode demorar dezenas de segundos; o jogo offline não é afetado.

## Corrigidos na Fase 4
- Modo demo acessível por `?demo=1` → exige também `dev=1`.
- Inflação/orçamento estruturalmente negativo → reajuste medido por simulação.
- Escala de interface estourando a barra inferior em telas estreitas.

## Fluxo de manutenção (Fase 6)

Identificar → registrar → classificar → impacto/prioridade → causa →
correção → testes → regressão → registrar solução → release.
Gravidades: **crítica** (perda de progresso, duplicação, vazamento, jogo
não abre — hotfix imediato), **alta** (sync/login/economia quebrados),
**média** (dado errado em painel/evento), **baixa** (texto/visual/som).
Prioridade máxima: perda de progresso → economia → segurança → acesso.

Modelo de registro:

```text
### [gravidade] Título curto
- Impacto: quem é afetado e como
- Causa: o que aconteceu de verdade
- Correção: o que foi feito
- Testes: cobertura adicionada/verificação
- Versão: em qual release saiu
```

Nenhum bug crítico/alto conhecido aberto em 13/12/2026; os bloqueios
acima são de publicação (repositório/deploy/AAB/playtest), não de código.
- Jogador suspenso não consegue entrar para recorrer dentro do jogo
  (sessões revogadas): o recurso in-game funciona para advertência e
  silêncio; para suspensão, definir canal de recurso antes do lançamento
  público (e-mail de suporte ou tela de recurso sem login completo).
