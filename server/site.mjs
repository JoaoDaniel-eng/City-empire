// City Empire — páginas públicas do site oficial (Fase 7)
// Renderiza docs/PRIVACIDADE.md e docs/TERMOS.md como páginas HTML simples
// (fonte única: os documentos do repositório) e a página de suporte.
// Renderizador Markdown mínimo e seguro: escapa HTML antes de qualquer
// formatação — nenhum conteúdo do documento vira código executável.

export function escapeHtml(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function inlineMd(text) {
  return escapeHtml(text)
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    .replace(/`([^`]+)`/g, '<code>$1</code>');
}

export function markdownToHtml(md) {
  const lines = String(md || '').split(/\r?\n/);
  const out = [];
  let inList = false;
  let inTable = false;
  const closeList = () => { if (inList) { out.push('</ul>'); inList = false; } };
  const closeTable = () => { if (inTable) { out.push('</tbody></table>'); inTable = false; } };
  for (const raw of lines) {
    const line = raw.trimEnd();
    if (/^\s*\|.*\|\s*$/.test(line)) {
      const cells = line.trim().replace(/^\||\|$/g, '').split('|').map((c) => c.trim());
      if (cells.every((c) => /^:?-{2,}:?$/.test(c))) continue; // separador
      closeList();
      if (!inTable) { out.push('<table><tbody>'); inTable = true; }
      out.push(`<tr>${cells.map((c) => `<td>${inlineMd(c)}</td>`).join('')}</tr>`);
      continue;
    }
    closeTable();
    const heading = line.match(/^(#{1,3})\s+(.*)$/);
    if (heading) {
      closeList();
      const level = heading[1].length;
      out.push(`<h${level}>${inlineMd(heading[2])}</h${level}>`);
      continue;
    }
    const item = line.match(/^\s*[-*]\s+(.*)$/);
    if (item) {
      if (!inList) { out.push('<ul>'); inList = true; }
      out.push(`<li>${inlineMd(item[1])}</li>`);
      continue;
    }
    closeList();
    if (!line.trim()) continue;
    out.push(`<p>${inlineMd(line.trim())}</p>`);
  }
  closeList();
  closeTable();
  return out.join('\n');
}

export function publicPageHtml({ title, description, bodyHtml, version }) {
  return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(title)} — City Empire</title>
<meta name="description" content="${escapeHtml(description)}">
<meta name="theme-color" content="#1971c2">
<link rel="icon" type="image/png" href="/assets/icon-192.png">
<meta property="og:type" content="website">
<meta property="og:site_name" content="City Empire">
<meta property="og:title" content="${escapeHtml(title)} — City Empire">
<meta property="og:description" content="${escapeHtml(description)}">
<meta property="og:image" content="/assets/icon-512.png">
<style>
  body { margin:0; font-family:system-ui,-apple-system,"Segoe UI",sans-serif; background:#f4f9f4; color:#1e293b; line-height:1.6; }
  header { background:linear-gradient(135deg,#1e3a5f,#1971c2); color:#fff; padding:14px 0; }
  .wrap { max-width:820px; margin:0 auto; padding:0 18px; }
  header a.logo { color:#fff; font-weight:800; font-size:19px; text-decoration:none; display:inline-flex; gap:10px; align-items:center; }
  header img { width:36px; height:36px; border-radius:8px; }
  header nav { float:right; display:flex; gap:14px; padding-top:8px; flex-wrap:wrap; }
  header nav a { color:#dbeafe; text-decoration:none; font-weight:600; font-size:15px; }
  main { background:#fff; border-radius:18px; box-shadow:0 2px 12px rgba(30,58,95,.08);
    padding:26px 28px; margin:24px auto 10px; }
  h1 { font-size:28px; color:#1e3a5f; margin-top:0; }
  h2 { font-size:20px; color:#1e3a5f; margin-top:26px; }
  h3 { font-size:16px; color:#1e3a5f; }
  table { width:100%; border-collapse:collapse; font-size:14.5px; margin:12px 0; }
  td { border:1px solid #e2e8f0; padding:7px 10px; vertical-align:top; }
  code { background:#f1f5f9; padding:1px 6px; border-radius:6px; }
  .btn { display:inline-block; background:#2f9e44; color:#fff; font-weight:800; padding:12px 24px;
    border-radius:12px; text-decoration:none; }
  footer { color:#64748b; font-size:14px; padding:14px 0 36px; }
  footer a { font-weight:600; text-decoration:none; margin-right:16px; }
</style>
</head>
<body>
<header><div class="wrap">
  <a class="logo" href="/sobre"><img src="/assets/icon-192.png" alt=""> City Empire</a>
  <nav><a href="/">▶️ Jogar</a><a href="/sobre">Sobre</a><a href="/suporte">Suporte</a></nav>
</div></header>
<div class="wrap">
<main>
${bodyHtml}
</main>
<footer>
  <a href="/">Jogar</a><a href="/sobre">Sobre o jogo</a><a href="/privacidade">Privacidade</a><a href="/termos">Termos de uso</a><a href="/suporte">Suporte</a>
  <p>City Empire · versão ${escapeHtml(version)} (beta)</p>
</footer>
</div>
</body>
</html>`;
}

export function supportPageBody() {
  return `<h1>🛟 Suporte do City Empire</h1>
<p>Precisa de ajuda com sua cidade, sua conta ou encontrou um erro? O canal oficial de
suporte é <strong>dentro do próprio jogo</strong>, para a equipe ver sua conta e sua cidade
junto com a mensagem:</p>
<ol>
  <li>Abra o jogo e toque em <strong>🌐 Online</strong>;</li>
  <li>Entre na aba <strong>🛟 Suporte</strong>;</li>
  <li>Escolha o tipo (suporte, feedback ou erro), descreva o problema e envie.</li>
</ol>
<p><a class="btn" href="/">▶️ Abrir o jogo</a></p>
<h2>Respostas rápidas</h2>
<ul>
  <li><strong>Perdi minha cidade?</strong> Se você tinha conta e sincronizou, entre com o
  mesmo e-mail no aparelho novo e baixe a cidade da nuvem (Online → Conta → Baixar da nuvem).
  Cidade só local, sem conta, fica apenas no aparelho.</li>
  <li><strong>Esqueci minha senha.</strong> Use o código de recuperação guardado no cadastro
  (Online → Conta → Recuperar com código). A recuperação por e-mail ainda não está ativa.</li>
  <li><strong>O servidor não responde.</strong> No plano atual o servidor pode demorar alguns
  segundos para acordar após ficar ocioso. O jogo offline continua normalmente; tente
  sincronizar de novo em instantes.</li>
  <li><strong>Quero excluir minha conta e meus dados.</strong> Em Online → Conta → Excluir
  minha conta. Veja também a <a href="/privacidade">política de privacidade</a>.</li>
  <li><strong>Encontrei um jogador abusivo.</strong> Use o botão Denunciar no perfil dele
  (aba Amigos/busca) — a moderação analisa e registra a decisão.</li>
</ul>
<p>Não há e-mail ou telefone de suporte publicados nesta fase beta; qualquer endereço
divulgado fora do jogo e desta página não é oficial. Nunca informe sua senha ou seu código
de recuperação a ninguém — a equipe nunca pede esses dados.</p>`;
}
