# City Empire — Respostas sugeridas do formulário de segurança de dados

Coerentes com `docs/PRIVACIDADE.md` e com o que o jogo realmente coleta.
Confirmar no Play Console no momento do envio.

- **Coleta dados?** Sim, apenas se o jogador usar recursos online.
  Offline/sem conta: nenhum dado sai do aparelho.
- **Dados coletados (com conta/sincronização):**
  - E-mail (conta com e-mail) — gerenciamento de conta; opcional (convidado
    não informa); criptografado em trânsito (HTTPS); excluível pelo usuário.
  - Nome de usuário (nome de prefeito) — identificação no jogo; editável.
  - Atividade no app / outro conteúdo gerado pelo usuário: cidade sincronizada
    (save), amigos/bloqueios/denúncias, tickets de suporte — funcionamento do
    app e moderação.
  - IDs de conta gerados pelo servidor para sessão/sincronização.
- **Não coleta:** localização, contatos, fotos, documentos, dados financeiros/
  de pagamento (sem compras nesta versão), identificadores de publicidade.
- **Compartilha com terceiros?** Não para publicidade ou venda de dados.
  Hospedagem (servidor/banco) processa os dados apenas para operar o jogo.
- **Criptografia em trânsito:** sim (HTTPS no deploy).
- **Exclusão de dados:** sim, dentro do jogo (excluir conta) e exportação
  disponível; publicar também o caminho web exigido pela Play.
- **Coleta obrigatória?** Não: o jogo é completo offline sem conta.
