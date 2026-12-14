# City Empire — Política de Privacidade e LGPD (1.0.0-rc, 13/12/2026)

Coleta mínima, finalidade declarada e controle do jogador. O modo offline
não coleta nada: sem conta, a cidade fica só no aparelho.

## Dados coletados (somente com conta/sincronização)

| Dado | Finalidade | Obrigatório? |
|---|---|---|
| E-mail | Login, vínculo da conta e recuperação por código | Só para conta com e-mail (convidado não informa) |
| Senha (hash scrypt) | Autenticação | Idem |
| Nome de prefeito | Identificação pública no jogo (busca, amigos, rankings) | Sim, editável |
| Cidade sincronizada (save do jogo) | Nuvem, visitas somente leitura, rankings, eventos | Só ao sincronizar |
| Amigos, pedidos, bloqueios, denúncias | Funções sociais e moderação | Só ao usar |
| Tickets e mensagens de suporte/feedback | Atendimento e melhoria do beta | Só ao enviar |
| Preferências de notificação e caixa de avisos | Avisos dentro do jogo | Automático, configurável |
| Registros de sincronização e auditoria | Segurança, anti-fraude e suporte | Automático, sem conteúdo pessoal além de IDs/ações |

Não coletamos: localização, contatos, fotos, documentos, dados de pagamento
(não há compras nesta fase) nem identificadores de publicidade.

## Base e consentimento

Cadastro e vínculo de convidado exigem aceite explícito desta política
(checkbox no jogo). Conta de convidado não pede e-mail e pode ser excluída
a qualquer momento. Perfil público é configurável: com perfil privado, o
jogador sai da busca, das visitas e dos rankings.

## Direitos do jogador (implementados)

- **Acesso/exportação:** painel Online → "Exportar meus dados" (JSON com
  conta, cidade, amigos, tickets e avisos).
- **Correção:** nome de prefeito e privacidade editáveis no painel.
- **Exclusão:** painel Online → "Excluir minha conta" (com senha, ou
  confirmação para convidado) apaga conta, cidade na nuvem, sessões,
  amigos, presentes, tickets e notificações do servidor. A cidade local do
  aparelho não é apagada pelo servidor.
- **Revogação de sessão:** sair invalida o token no servidor.

## Retenção e segurança

- Dados ficam enquanto a conta existir; exclusão remove os registros.
- Senhas com scrypt + salt; tokens de sessão guardados só como hash;
  segredos apenas em variáveis de ambiente; tráfego de produção via HTTPS
  da plataforma (Render/Neon).
- Logs operacionais não registram senhas, tokens nem conteúdo de tickets.
- Backups do banco (Neon) seguem a retenção da plataforma; ao excluir a
  conta, cópias em backup expiram no ciclo normal da plataforma.

## Pendências antes de abertura pública

Revisão jurídica da política, canal de contato do controlador, verificação
de e-mail/SMTP, política para menores de idade e rotina formal de backup/
restauração. Nada disso é fingido nesta fase de beta fechado.


## Compras e anúncios
Nesta versão **não há compras nem anúncios**, e nenhum identificador de
publicidade é coletado. Se compras forem ativadas no futuro, o pagamento será
processado pelo Google Play (não recebemos dados do seu cartão) e esta
política será atualizada antes da ativação, incluindo o registro de transações
necessário para entregar e restaurar itens.

## Backup e recuperação
- Cidade offline: fica no aparelho; sem sincronizar, não há cópia nossa para
  recuperar se o aparelho for perdido ou os dados apagados.
- Cidade sincronizada: fica no banco de dados do servidor (Postgres) com
  histórico de sincronizações; em caso de conflito, você escolhe qual versão
  vale. A recuperação de conta usa senha ou código de recuperação de uso único.
- Exportação dos seus dados e exclusão da conta estão disponíveis no jogo.
