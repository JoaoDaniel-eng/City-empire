// City Empire — interface Online (Fase 3, beta fechado)
// Fala com o backend real via cliente puro (src/core/online.js). Sem servidor,
// mostra indisponibilidade clara; o jogo offline nunca é bloqueado.
import { createOnlineClient, defaultApiUrl, decideSync, summarizeSave,
  CLIENT_VERSION, checkCompatibility, summarizeWorldChanges } from '../core/online.js';
import { visibleOnlineTabs, isOnlineTabVisible } from '../core/onboarding.js';

const onlineClient = createOnlineClient({
  getApiUrl: () => defaultApiUrl(window.location),
  // 1.25: servidor dormindo vira estado amigável, não "quebrado".
  onRetry: () => {
    if (!onlineHealth.ok) onlineHealth = { ok: false, state: 'waking' };
    if ($('sheet-online').classList.contains('open')) onlineRenderStatus();
  },
});
let onlineHealth = { ok: false, state: 'unknown' };
let onlineTab = 'conta';
let onlineConflict = null;
let onlineAutoGuestTried = false;

function onlineEsc(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
function onlineSummaryText(summary, revision) {
  if (!summary) return 'Nenhuma cidade.';
  return `🏙️ <b>${onlineEsc(summary.cityName)}</b>${summary.level ? ` · Nv. ${summary.level}` : ''}` +
    ` · 🪙 ${fmt(summary.coins || 0)} · 💎 ${fmt(summary.gems || 0)}` +
    ` · 🏠 ${summary.buildings ?? '?'} edifícios · 👥 ${fmt(summary.population || 0)}` +
    (revision ? ` · revisão ${revision}` : '');
}
function onlineStatusText() {
  const user = onlineClient.session.user;
  if (onlineHealth.state === 'unconfigured') {
    return '⚪ Servidor não configurado neste aparelho. O jogo offline funciona normalmente; informe a URL do servidor abaixo para usar a nuvem.';
  }
  if (onlineHealth.state === 'waking') {
    return `${t('wakingTitle')} ${t('wakingBody')} ${t('wakingRetry')}`;
  }
  if (!onlineHealth.ok) {
    return '🔴 Servidor indisponível agora. Sua cidade local está segura e o jogo offline continua normalmente.';
  }
  const who = user ? (user.isGuest ? `convidado (${onlineEsc(user.displayName)})` : onlineEsc(user.email || user.displayName)) : 'sem conta';
  let text = `🟢 Servidor online (beta ${onlineEsc(onlineHealth.version || '')}) · ${who} · revisão conhecida: ${onlineClient.session.revision || 0}`;
  // Compatibilidade cliente/servidor (Fase 7): avisa sem bloquear o offline.
  const compatibility = onlineHealth.compatibility
    || checkCompatibility(CLIENT_VERSION, onlineHealth);
  if (compatibility === 'update-required') {
    text += `<br>⚠️ <b>Atualização necessária:</b> esta versão do jogo (${CLIENT_VERSION}) é antiga demais para sincronizar com o servidor. Recarregue a página ou reinstale o app — sua cidade local continua salva neste aparelho.`;
  } else if (compatibility === 'update-available') {
    text += `<br>✨ Há uma versão nova do jogo (${onlineEsc(onlineHealth.latestClientVersion || onlineHealth.version || '')}). Recarregue a página quando quiser atualizar; esta versão continua funcionando.`;
  }
  return text;
}
function onlineRenderStatus() { $('online-status').innerHTML = onlineStatusText(); }

async function onlineRefreshHealth() {
  onlineHealth = await onlineClient.health();
  onlineRenderStatus();
  return onlineHealth;
}

async function onlineSyncNow(forceBaseRevision) {
  if (!onlineClient.session.token) { toast('Entre como convidado ou com sua conta para sincronizar.'); return null; }
  save();
  const saveObj = JSON.parse(serializeState(state, Date.now()));
  const base = forceBaseRevision !== undefined ? forceBaseRevision : (onlineClient.session.revision || 0);
  const result = await onlineClient.push(saveObj, base);
  if (result.ok) {
    toast(`☁️ Cidade sincronizada (revisão ${result.data.revision}).`);
    onlineRenderStatus();
    return result;
  }
  if (result.status === 409 && result.data && result.data.code === 'sync_conflict') {
    await onlineShowConflict(result.data);
    return result;
  }
  toast(result.error || 'Não foi possível sincronizar agora.');
  return result;
}

async function onlineShowConflict(conflictInfo) {
  const pulled = await onlineClient.pull();
  if (!pulled.ok || !pulled.data.hasCity) { toast('Conflito de sincronização, mas não consegui baixar a versão da nuvem.'); return; }
  onlineConflict = { serverSave: pulled.data.save, serverRevision: pulled.data.revision };
  $('conflict-local').innerHTML = `📱 <b>Neste aparelho:</b><br>${onlineSummaryText(summarizeSave(state), onlineClient.session.revision)}`;
  $('conflict-cloud').innerHTML = `☁️ <b>Na nuvem:</b><br>${onlineSummaryText(pulled.data.summary, pulled.data.revision)}`;
  $('modal-conflict').classList.add('open');
}

async function onlineUseCloud() {
  if (!onlineConflict) return;
  const loaded = deserializeState(JSON.stringify(onlineConflict.serverSave), Date.now());
  if (loaded.recovered) { toast('A cidade da nuvem veio incompatível; nada foi alterado.'); return; }
  state = loaded.state;
  const off = applyOffline(state, Date.now());
  onlineClient.setRevision(onlineConflict.serverRevision);
  onlineConflict = null;
  $('modal-conflict').classList.remove('open');
  save(); updateHUD(); centerCamera();
  toast(off.coins > 0 ? `☁️ Cidade da nuvem carregada (+🪙 ${fmt(off.coins)} do tempo fora).` : '☁️ Cidade da nuvem carregada.');
  onlineRender();
}

async function onlineSyncOnOpen() {
  if (!onlineClient.session.token) return;
  const health = await onlineRefreshHealth();
  if (!health.ok) return;
  const me = await onlineClient.me();
  if (!me.ok) { onlineRenderStatus(); return; }
  onlineClient.session.user = me.data.user;
  const pulled = await onlineClient.pull();
  if (!pulled.ok) return;
  const decision = decideSync({
    knownRevision: onlineClient.session.revision || 0,
    serverRevision: pulled.data.revision || 0,
    hasServerCity: !!pulled.data.hasCity,
  });
  if (decision === 'conflict') {
    toast('⚠️ Conflito entre aparelhos: a nuvem tem outra versão da cidade. Nada foi perdido — abra Online e escolha qual vale.');
    onlineConflict = { serverSave: pulled.data.save, serverRevision: pulled.data.revision };
    return;
  }
  await onlineSyncNow();
}

function onlineTabsHtml() {
  const tabs = [['conta', '👤 Conta'], ['recompensas', '🎁 Recompensas'],
    ['sociedade', '🌐 Sociedade'],
    ['geopolitica', '🧭 Geopolítica'], ['espaco', '🚀 Coop. espacial'],
    ['cosmos', '🌌 Coop. cósmica'], ['civilizacoes', '🏳️ Civilizações'],
    ['ecossistemas', '🌿 Ecossistemas'], ['desenvolvimento', '👥 Desenvolvimento'],
    ['futuro', '🚀 Futuro'], ['universo', '🌌 Universo'], ['expansao', '🗺️ Expansão'],
    ['posplanetaria', '🌌 Pós-planetária'],
    ['megaconstrucoes', '🏗️ Megaconstruções'],
    ['fenomenos', '🔭 Fenômenos'],
    ['governanca', '🏛️ Governança'], ['regioes', '🕸️ Regiões & redes'],
    ['tempo', '🌠 Tempo universal'], ['autonomia', '🤖 Autonomia'],
    ['universal', '🌌 Universal'],
    ['eventos', '🎉 Eventos'], ['rankings', '🏆 Rankings'],
    ['amigos', '👥 Amigos'], ['aliancas', '🛡️ Alianças'], ['mercado', '🏪 Mercado'],
    ['mensagens', '✉️ Mensagens'], ['ligas', '🏅 Ligas'],
    ['noticias', '📰 Notícias'], ['suporte', '🛟 Suporte'], ['avisos', '🔔 Avisos']];
  const visible = visibleOnlineTabs(state, tabs, computeStats(state, Date.now()));
  return `<div class="online-tabs">${visible.map(([id, label]) =>
    `<button data-online-tab="${id}" class="${onlineTab === id ? 'active' : ''}">${label}</button>`).join('')}</div>`;
}

function onlineUnavailableHtml() {
  if (onlineHealth.state === 'waking') {
    return `<div class="online-card"><h3>${t('wakingTitle')}</h3>
    <p>${t('wakingBody')}</p>
    <p class="online-note">${t('wakingRetry')}</p></div>`;
  }
  return `<div class="online-card"><h3>Servidor indisponível</h3>
    <p>Esta área precisa do backend do City Empire rodando. Nada aqui é simulado:
    sem servidor, contas, nuvem, eventos online, amigos e rankings ficam indisponíveis —
    e o jogo offline continua completo.</p>
    <label class="field-label" for="online-api-url">URL do servidor (ex.: https://seu-servico.onrender.com)</label>
    <input class="online-input" id="online-api-url" placeholder="https://…" value="${onlineEsc(onlineClient.session.apiUrl || '')}">
    <div class="online-row"><button class="act-btn primary" id="online-save-url">Salvar e testar conexão</button></div>
    <p class="online-note" id="online-url-msg"></p></div>`;
}

function onlineBindUrlForm() {
  const btn = $('online-save-url');
  if (!btn) return;
  btn.onclick = async () => {
    onlineClient.setApiUrl($('online-api-url').value);
    const health = await onlineRefreshHealth();
    $('online-url-msg').textContent = health.ok ? 'Conectado! ✅' : 'Ainda não consegui conectar nesse endereço.';
    if (health.ok) onlineRender();
  };
}

async function onlineRender() {
  if (!isOnlineTabVisible(state, onlineTab, computeStats(state, Date.now()))) {
    onlineTab = 'conta'; // aba avançada ainda bloqueada p/ jogador novo
  }
  onlineRenderStatus();
  const body = $('online-body');
  if (!onlineHealth.ok) {
    body.innerHTML = onlineUnavailableHtml();
    onlineBindUrlForm();
    return;
  }
  // Modo convidado automático: abrir o painel sem conta cria o convidado,
  // sem obrigar cadastro. Vincular a um e-mail depois preserva o progresso.
  if (!onlineClient.session.token && !onlineAutoGuestTried) {
    onlineAutoGuestTried = true;
    const guest = await onlineClient.guest();
    if (guest.ok) toast('👋 Você entrou como convidado. Vincule um e-mail quando quiser.');
    onlineRenderStatus();
  }
  body.innerHTML = onlineTabsHtml() + '<div id="online-tab-body"><p class="online-note">Carregando…</p></div>';
  body.querySelectorAll('[data-online-tab]').forEach((btn) => {
    btn.onclick = () => { onlineTab = btn.dataset.onlineTab; onlineRender(); };
  });
  const renderers = {
    conta: onlineRenderAccount, recompensas: onlineRenderRewards,
    sociedade: onlineRenderSociety,
    geopolitica: onlineRenderGeopolitics, espaco: onlineRenderSpaceCoop,
    cosmos: onlineRenderCosmosCoop, civilizacoes: onlineRenderCivilizations,
    ecossistemas: onlineRenderEcosystems, desenvolvimento: onlineRenderHuman17,
    futuro: onlineRenderFuture18, universo: onlineRenderUniverse19,
    expansao: onlineRenderExpansion20, posplanetaria: onlineRenderPost21,
    megaconstrucoes: onlineRenderMega22,
    fenomenos: onlineRenderPhen23,
    governanca: onlineRenderGov24, regioes: onlineRenderReg25,
    tempo: onlineRenderDeep26, autonomia: onlineRenderAuto27,
    universal: onlineRenderUni28,
    eventos: onlineRenderEvents, rankings: onlineRenderRankings,
    amigos: onlineRenderFriends, aliancas: onlineRenderAlliances, mercado: onlineRenderMarket,
    mensagens: onlineRenderMessages, ligas: onlineRenderLeagues,
    noticias: onlineRenderNews, suporte: onlineRenderSupport,
    avisos: onlineRenderNotifications,
  };
  await (renderers[onlineTab] || onlineRenderAccount)();
}

function onlineTabBody(html) { const el = $('online-tab-body'); if (el) el.innerHTML = html; return el; }
function onlineErrorHtml(result) {
  return `<div class="online-card"><p class="online-error">${onlineEsc(result.error || 'Algo deu errado.')}</p></div>`;
}

async function onlineRenderAccount() {
  const user = onlineClient.session.user;
  const localSummary = summarizeSave(state);
  let html = `<div class="online-card"><h3>☁️ Sincronização</h3>
    <p>${onlineSummaryText(localSummary, onlineClient.session.revision)}</p>
    <div class="online-row">
      <button class="act-btn primary" id="online-sync-now">☁️ Sincronizar agora</button>
      <button class="act-btn" id="online-pull">⬇️ Baixar da nuvem</button>
    </div>
    <p class="online-note">Sincroniza sozinho ao abrir e ao fechar quando você está conectado.
    Se a nuvem tiver uma versão diferente, você escolhe qual vale — nada é sobrescrito em silêncio.</p></div>`;

  if (!user) {
    html += `<div class="online-card"><h3>Entrar</h3>
      <div class="online-row"><button class="act-btn primary" id="online-guest">👋 Continuar como convidado</button></div>
      <label class="field-label">E-mail</label><input class="online-input" id="online-email" type="email" autocomplete="email">
      <label class="field-label">Senha</label><input class="online-input" id="online-password" type="password" autocomplete="current-password">
      <label class="field-label">Nome de prefeito (cadastro)</label><input class="online-input" id="online-name" autocomplete="nickname">
      <label class="online-check"><input type="checkbox" id="online-consent"> Aceito a política de privacidade (coleta mínima: e-mail, nome e sua cidade)</label>
      <div class="online-row">
        <button class="act-btn primary" id="online-login">Entrar</button>
        <button class="act-btn" id="online-register">Criar conta</button>
      </div>
      <div class="online-row"><button class="act-btn" disabled title="Falta configurar o OAuth do Google no servidor">Entrar com Google (em breve)</button></div>
      <p class="online-note">Login com Google ainda não está configurado no servidor — por isso o botão está
      desabilitado em vez de fingir funcionar. Recuperação por e-mail também aguarda SMTP;
      no cadastro você recebe um <b>código de recuperação</b> para guardar.</p>
      <h3 style="margin-top:14px">Recuperar com código</h3>
      <label class="field-label">Código de recuperação</label><input class="online-input" id="online-recovery-code">
      <label class="field-label">Nova senha</label><input class="online-input" id="online-new-password" type="password">
      <div class="online-row"><button class="act-btn" id="online-recover">Recuperar conta</button></div>
      <p id="online-account-msg"></p></div>`;
    onlineTabBody(html);
    onlineBindSyncButtons();
    $('online-guest').onclick = async () => {
      const r = await onlineClient.guest($('online-name').value || undefined);
      toast(r.ok ? '👋 Convidado conectado.' : r.error);
      onlineRender();
    };
    $('online-login').onclick = async () => {
      const r = await onlineClient.login({ email: $('online-email').value, password: $('online-password').value });
      if (!r.ok) { $('online-account-msg').innerHTML = `<span class="online-error">${onlineEsc(r.error)}</span>`; return; }
      toast('✅ Login feito.'); await onlineSyncOnOpen(); onlineRender();
    };
    $('online-register').onclick = async () => {
      const r = await onlineClient.register({ email: $('online-email').value, password: $('online-password').value,
        displayName: $('online-name').value, consent: $('online-consent').checked });
      if (!r.ok) { $('online-account-msg').innerHTML = `<span class="online-error">${onlineEsc(r.error)}</span>`; return; }
      $('online-account-msg').innerHTML = `<span class="online-ok">Conta criada! Guarde seu código de recuperação: <b>${onlineEsc(r.data.recoveryCode)}</b></span>`;
      await onlineSyncNow();
    };
    $('online-recover').onclick = async () => {
      const r = await onlineClient.recover({ email: $('online-email').value,
        recoveryCode: $('online-recovery-code').value, newPassword: $('online-new-password').value });
      if (!r.ok) { $('online-account-msg').innerHTML = `<span class="online-error">${onlineEsc(r.error)}</span>`; return; }
      $('online-account-msg').innerHTML = `<span class="online-ok">Senha alterada. Novo código: <b>${onlineEsc(r.data.recoveryCode)}</b></span>`;
    };
    return;
  }

  html += `<div class="online-card"><h3>👤 ${onlineEsc(user.displayName)}${user.loyaltyBadge ? ` ${onlineEsc(user.loyaltyBadge)}` : ''}</h3>
    ${user.loyaltyTitle ? `<p>🎖️ Título de veterano: <b>${onlineEsc(user.loyaltyTitle)}</b> · veja seus marcos em 🎁 Recompensas</p>` : ''}
    <p>${user.isGuest ? 'Conta de convidado — vincule um e-mail para não perder o acesso.' : onlineEsc(user.email || '')}</p>
    <label class="field-label">Nome de prefeito</label>
    <input class="online-input" id="online-display-name" value="${onlineEsc(user.displayName)}">
    <label class="online-check"><input type="checkbox" id="online-public" ${user.publicProfile ? 'checked' : ''}>
      Perfil e cidade públicos (busca, visitas e rankings)</label>
    <div class="online-row"><button class="act-btn" id="online-save-profile">Salvar perfil</button></div>
    ${user.isGuest ? `
    <h3 style="margin-top:14px">Vincular e-mail (preserva o progresso)</h3>
    <label class="field-label">E-mail</label><input class="online-input" id="online-link-email" type="email">
    <label class="field-label">Senha</label><input class="online-input" id="online-link-password" type="password">
    <label class="online-check"><input type="checkbox" id="online-link-consent"> Aceito a política de privacidade</label>
    <div class="online-row"><button class="act-btn primary" id="online-link">Vincular conta</button></div>` : ''}
    <p id="online-account-msg"></p>
    <div class="online-row">
      <button class="act-btn" id="online-export">⬇️ Exportar meus dados</button>
      <button class="act-btn" id="online-logout">Sair</button>
    </div>
    <h3 style="margin-top:14px">Excluir conta</h3>
    <p class="online-note">Apaga conta, cidade na nuvem e dados pessoais do servidor. A cidade deste aparelho continua.</p>
    ${user.isGuest
      ? '<label class="field-label">Digite EXCLUIR para confirmar</label><input class="online-input" id="online-delete-confirm">'
      : '<label class="field-label">Sua senha</label><input class="online-input" id="online-delete-password" type="password">'}
    <div class="online-row"><button class="act-btn danger" id="online-delete">🗑️ Excluir minha conta</button></div>
    </div>
    <div class="online-card"><h3>Servidor</h3>
    <label class="field-label">URL da API</label>
    <input class="online-input" id="online-api-url" value="${onlineEsc(onlineClient.session.apiUrl || onlineClient.apiUrl)}">
    <div class="online-row"><button class="act-btn" id="online-save-url">Salvar e testar</button></div>
    <p class="online-note" id="online-url-msg"></p></div>`;
  onlineTabBody(html);
  onlineBindSyncButtons();
  onlineBindUrlForm();
  $('online-save-profile').onclick = async () => {
    const r = await onlineClient.updateProfile({ displayName: $('online-display-name').value,
      publicProfile: $('online-public').checked });
    if (r.ok) { onlineClient.session.user = r.data.user; toast('Perfil salvo.'); } else toast(r.error);
    onlineRenderStatus();
  };
  const linkBtn = $('online-link');
  if (linkBtn) linkBtn.onclick = async () => {
    const r = await onlineClient.link({ email: $('online-link-email').value,
      password: $('online-link-password').value, consent: $('online-link-consent').checked });
    if (!r.ok) { $('online-account-msg').innerHTML = `<span class="online-error">${onlineEsc(r.error)}</span>`; return; }
    $('online-account-msg').innerHTML = `<span class="online-ok">Conta vinculada, progresso preservado! Código de recuperação: <b>${onlineEsc(r.data.recoveryCode)}</b></span>`;
    onlineRenderStatus();
  };
  $('online-logout').onclick = async () => { await onlineClient.logout(); toast('Você saiu. A cidade local continua aqui.'); onlineRender(); };
  $('online-export').onclick = async () => {
    const r = await onlineClient.exportData();
    if (!r.ok) { toast(r.error); return; }
    const blob = new Blob([JSON.stringify(r.data, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'city-empire-meus-dados.json';
    a.click();
    URL.revokeObjectURL(a.href);
  };
  $('online-delete').onclick = async () => {
    const payload = user.isGuest
      ? { confirm: $('online-delete-confirm').value }
      : { password: $('online-delete-password').value };
    const r = await onlineClient.deleteAccount(payload);
    if (!r.ok) { $('online-account-msg').innerHTML = `<span class="online-error">${onlineEsc(r.error)}</span>`; return; }
    onlineClient.clearSession();
    toast('Conta excluída do servidor. Sua cidade local continua neste aparelho.');
    onlineRender();
  };
}

function onlineBindSyncButtons() {
  const syncBtn = $('online-sync-now');
  if (syncBtn) syncBtn.onclick = async () => { await onlineSyncNow(); onlineRender(); };
  const pullBtn = $('online-pull');
  if (pullBtn) pullBtn.onclick = async () => {
    const pulled = await onlineClient.pull();
    if (!pulled.ok) { toast(pulled.error); return; }
    if (!pulled.data.hasCity) { toast('Ainda não há cidade na nuvem. Sincronize para enviar a sua.'); return; }
    onlineConflict = { serverSave: pulled.data.save, serverRevision: pulled.data.revision };
    $('conflict-local').innerHTML = `📱 <b>Neste aparelho:</b><br>${onlineSummaryText(summarizeSave(state), onlineClient.session.revision)}`;
    $('conflict-cloud').innerHTML = `☁️ <b>Na nuvem:</b><br>${onlineSummaryText(pulled.data.summary, pulled.data.revision)}`;
    $('modal-conflict').classList.add('open');
  };
}

async function onlineRenderEvents() {
  const r = await onlineClient.events();
  if (!r.ok) { onlineTabBody(onlineErrorHtml(r)); return; }
  const cards = r.data.events.map((e) => {
    const mine = e.mine;
    return `<div class="online-card"><h3>🎉 ${onlineEsc(e.title)}</h3>
      <p>${onlineEsc(e.description)}</p>
      <p>Objetivo: <b>${fmt(e.target)}</b> (${onlineEsc(e.metric)}) · Recompensa: 🪙 ${fmt(e.reward.coins)} · 💎 ${e.reward.gems} · 🎟️ ${e.reward.tokens}</p>
      <p class="online-note">${e.status === 'active' ? `Termina em ${new Date(e.endsAt).toLocaleString('pt-BR')} (relógio do servidor)`
        : e.status === 'upcoming' ? `Começa em ${new Date(e.startsAt).toLocaleString('pt-BR')}` : 'Encerrado'}</p>
      ${mine ? `<p>Seu progresso: <b>${fmt(mine.progress)} / ${fmt(mine.target)}</b>${mine.claimed ? ' · ✅ recompensa resgatada' : ''}</p>` : ''}
      <div class="online-row">
        ${e.status === 'active' && !mine ? `<button class="act-btn primary" data-join-event="${e.id}">Participar</button>` : ''}
        ${mine && mine.done && !mine.claimed ? `<button class="act-btn primary" data-claim-event="${e.id}">Resgatar recompensa</button>` : ''}
        <button class="act-btn" data-event-ranking="${e.id}">Ranking do evento</button>
      </div><div id="event-ranking-${e.id}"></div></div>`;
  }).join('');
  onlineTabBody(cards || '<div class="online-card"><p>Nenhum evento no calendário agora.</p></div>');
  document.querySelectorAll('[data-join-event]').forEach((btn) => {
    btn.onclick = async () => {
      const res = await onlineClient.joinEvent(btn.dataset.joinEvent);
      toast(res.ok ? 'Você entrou no evento! Sincronize para atualizar o progresso.' : res.error);
      onlineRender();
    };
  });
  document.querySelectorAll('[data-claim-event]').forEach((btn) => {
    btn.onclick = async () => {
      const res = await onlineClient.claimEvent(btn.dataset.claimEvent);
      if (res.ok) {
        toast('🎁 Recompensa creditada na nuvem. Baixando sua cidade atualizada…');
        const pulled = await onlineClient.pull();
        if (pulled.ok && pulled.data.hasCity) {
          onlineConflict = { serverSave: pulled.data.save, serverRevision: pulled.data.revision };
          await onlineUseCloud();
        }
      } else toast(res.error);
      onlineRender();
    };
  });
  document.querySelectorAll('[data-event-ranking]').forEach((btn) => {
    btn.onclick = async () => {
      const res = await onlineClient.eventRanking(btn.dataset.eventRanking);
      const box = $(`event-ranking-${btn.dataset.eventRanking}`);
      if (!res.ok) { box.innerHTML = `<p class="online-error">${onlineEsc(res.error)}</p>`; return; }
      box.innerHTML = res.data.ranking.length
        ? `<ul>${res.data.ranking.map((row, i) => `<li>${i + 1}. ${onlineEsc(row.displayName)} — ${fmt(row.progress)}</li>`).join('')}</ul>`
        : '<p class="online-note">Ninguém participando ainda.</p>';
    };
  });
}

async function onlineRenderRankings() {
  const kinds = [['level', 'Nível'], ['population', 'População'], ['development', 'Desenvolvimento'],
    ['economy', 'Economia'], ['achievements', 'Conquistas']];
  onlineTabBody(`<div class="online-card"><h3>🏆 Rankings</h3>
    <p class="online-note">Calculados pelo servidor a partir das cidades sincronizadas e validadas. Perfis privados não aparecem.</p>
    <div class="online-row">${kinds.map(([k, label]) => `<button class="act-btn" data-ranking="${k}">${label}</button>`).join('')}</div>
    <div id="ranking-body" style="margin-top:10px"></div></div>`);
  const show = async (kind) => {
    const r = await onlineClient.ranking(kind);
    const box = $('ranking-body');
    if (!r.ok) { box.innerHTML = `<p class="online-error">${onlineEsc(r.error)}</p>`; return; }
    box.innerHTML = r.data.ranking.length
      ? `<ul>${r.data.ranking.map((row, i) => `<li>${i + 1}. <b>${onlineEsc(row.cityName)}</b> (${onlineEsc(row.displayName)}${row.loyaltyBadge ? ` ${onlineEsc(row.loyaltyBadge)}` : ''}) — ${fmt(row.value)}</li>`).join('')}</ul>`
      : '<p class="online-note">Nenhuma cidade sincronizada ainda.</p>';
  };
  document.querySelectorAll('[data-ranking]').forEach((btn) => { btn.onclick = () => show(btn.dataset.ranking); });
  show('level');
}

async function onlineRenderFriends() {
  const [friendsRes, giftsRes] = await Promise.all([onlineClient.friends(), onlineClient.gifts()]);
  if (!friendsRes.ok) { onlineTabBody(onlineErrorHtml(friendsRes)); return; }
  const f = friendsRes.data;
  const personLine = (p, actions) => `<li><b>${onlineEsc(p.displayName)}</b>${p.cityName ? ` · 🏙️ ${onlineEsc(p.cityName)} Nv. ${p.level}` : ''}
    <div class="online-row">${actions}</div></li>`;
  let html = `<div class="online-card"><h3>🔎 Buscar prefeito</h3>
    <input class="online-input" id="online-search" placeholder="Nome do prefeito ou da cidade">
    <div class="online-row"><button class="act-btn primary" id="online-search-btn">Buscar</button></div>
    <div id="online-search-results"></div></div>`;
  if (f.incoming.length) {
    html += `<div class="online-card"><h3>Pedidos recebidos</h3><ul>${f.incoming.map((p) =>
      personLine(p, `<button class="act-btn primary" data-accept="${p.id}">Aceitar</button>
        <button class="act-btn" data-decline="${p.id}">Recusar</button>`)).join('')}</ul></div>`;
  }
  html += `<div class="online-card"><h3>👥 Amigos (${f.friends.length})</h3>
    ${f.friends.length ? `<ul>${f.friends.map((p) => personLine(p,
      `<button class="act-btn" data-visit="${p.userId}">👀 Visitar cidade</button>
       <button class="act-btn" data-gift="${p.userId}">🎁 Presentear (🪙 100)</button>
       <button class="act-btn" data-block="${p.userId}">Bloquear</button>
       <button class="act-btn" data-report="${p.userId}">Denunciar</button>`)).join('')}</ul>`
      : '<p>Você ainda não tem amigos. Busque um prefeito acima!</p>'}
    <div id="online-visit"></div></div>`;
  if (giftsRes.ok && giftsRes.data.gifts.length) {
    html += `<div class="online-card"><h3>🎁 Presentes recebidos</h3><ul>${giftsRes.data.gifts.map((g) =>
      `<li>${onlineEsc(g.fromName)} te enviou 🪙 ${g.coins} ${g.claimedAt ? '· ✅ resgatado'
        : `<div class="online-row"><button class="act-btn primary" data-claim-gift="${g.id}">Resgatar</button></div>`}</li>`).join('')}</ul></div>`;
  }
  onlineTabBody(html);
  $('online-search-btn').onclick = async () => {
    const r = await onlineClient.searchPlayers($('online-search').value);
    const box = $('online-search-results');
    if (!r.ok) { box.innerHTML = `<p class="online-error">${onlineEsc(r.error)}</p>`; return; }
    box.innerHTML = r.data.players.length ? `<ul>${r.data.players.map((p) =>
      `<li><b>${onlineEsc(p.displayName)}</b>${p.cityName ? ` · 🏙️ ${onlineEsc(p.cityName)} Nv. ${p.level} · 👥 ${fmt(p.population || 0)}` : ''}
       <div class="online-row">
         <button class="act-btn primary" data-add-friend="${p.userId}">Adicionar amigo</button>
         <button class="act-btn" data-visit="${p.userId}">👀 Visitar</button>
       </div></li>`).join('')}</ul>` : '<p class="online-note">Nenhum prefeito encontrado.</p>';
    onlineBindSocialButtons();
  };
  onlineBindSocialButtons();
}

function onlineBindSocialButtons() {
  document.querySelectorAll('[data-accept]').forEach((b) => { b.onclick = async () => { await onlineClient.friendRespond(b.dataset.accept, true); onlineRender(); }; });
  document.querySelectorAll('[data-decline]').forEach((b) => { b.onclick = async () => { await onlineClient.friendRespond(b.dataset.decline, false); onlineRender(); }; });
  document.querySelectorAll('[data-add-friend]').forEach((b) => {
    b.onclick = async () => { const r = await onlineClient.friendRequest(Number(b.dataset.addFriend)); toast(r.ok ? 'Pedido enviado!' : r.error); };
  });
  document.querySelectorAll('[data-gift]').forEach((b) => {
    b.onclick = async () => { const r = await onlineClient.sendGift(Number(b.dataset.gift)); toast(r.ok ? '🎁 Presente enviado!' : r.error); };
  });
  document.querySelectorAll('[data-block]').forEach((b) => {
    b.onclick = async () => { if (confirm('Bloquear este jogador? Vocês deixam de se ver e a amizade é desfeita.')) { await onlineClient.blockPlayer(b.dataset.block); onlineRender(); } };
  });
  document.querySelectorAll('[data-report]').forEach((b) => {
    b.onclick = async () => {
      const reason = prompt('Motivo da denúncia:');
      if (!reason) return;
      const r = await onlineClient.reportPlayer(b.dataset.report, reason);
      toast(r.ok ? 'Denúncia registrada para análise.' : r.error);
    };
  });
  document.querySelectorAll('[data-claim-gift]').forEach((b) => {
    b.onclick = async () => {
      const r = await onlineClient.claimGift(b.dataset.claimGift);
      if (!r.ok) { toast(r.error); return; }
      toast('🎁 Presente creditado na nuvem. Baixando sua cidade…');
      const pulled = await onlineClient.pull();
      if (pulled.ok && pulled.data.hasCity) {
        onlineConflict = { serverSave: pulled.data.save, serverRevision: pulled.data.revision };
        await onlineUseCloud();
      }
      onlineRender();
    };
  });
  document.querySelectorAll('[data-visit]').forEach((b) => {
    b.onclick = async () => {
      const r = await onlineClient.visitCity(b.dataset.visit);
      const box = $('online-visit') || $('online-search-results');
      if (!r.ok) { toast(r.error); return; }
      const city = r.data.city;
      const counts = {};
      for (const building of city.buildings) counts[building.type] = (counts[building.type] || 0) + 1;
      const top = Object.entries(counts).sort((a, z) => z[1] - a[1]).slice(0, 8)
        .map(([type, n]) => `${onlineEsc((BUILDINGS[type] && BUILDINGS[type].name) || type)} ×${n}`).join(' · ');
      box.innerHTML = `<div class="online-card"><h3>👀 ${onlineEsc(r.data.player.cityName)} (somente leitura)</h3>
        <p>Prefeito: ${onlineEsc(r.data.player.displayName)} · Nv. ${r.data.player.level} · 👥 ${fmt(r.data.player.population || 0)}</p>
        <p>${city.buildings.length} edifícios em território ${city.gridSize}×${city.gridSize}</p>
        <p class="online-note">${top}</p>
        <p class="online-note">Visitar nunca altera a cidade do outro jogador.</p></div>`;
    };
  });
}

async function onlineRenderNews() {
  const r = await onlineClient.news();
  if (!r.ok) { onlineTabBody(onlineErrorHtml(r)); return; }
  const icons = { news: '📰', maintenance: '🛠️', update: '✨' };
  onlineTabBody(r.data.news.length ? r.data.news.map((n) =>
    `<div class="online-card"><h3>${icons[n.kind] || '📰'} ${onlineEsc(n.title)}</h3>
     <p>${onlineEsc(n.body)}</p>
     <p class="online-note">${new Date(n.publishedAt).toLocaleString('pt-BR')}</p></div>`).join('')
    : '<div class="online-card"><p>Nenhuma notícia ainda.</p></div>');
}

async function onlineRenderSupport() {
  const r = await onlineClient.tickets();
  if (!r.ok) { onlineTabBody(onlineErrorHtml(r)); return; }
  let html = `<div class="online-card"><h3>🛟 Suporte e feedback do beta</h3>
    <label class="field-label">Tipo</label>
    <select class="online-input" id="ticket-kind">
      <option value="support">Suporte</option><option value="feedback">Feedback do beta</option>
      <option value="bug">Reportar erro</option></select>
    <label class="field-label">Assunto</label><input class="online-input" id="ticket-subject">
    <label class="field-label">Mensagem</label><textarea class="online-input" id="ticket-body" rows="4"></textarea>
    <div class="online-row"><button class="act-btn primary" id="ticket-create">Enviar</button></div>
    <p id="ticket-msg"></p></div>`;
  html += `<div class="online-card"><h3>⭐ Pesquisa de satisfação</h3>
    <p class="online-note">Como está sua experiência com o City Empire? Sua nota ajuda a priorizar melhorias.</p>
    <div class="online-row" id="satisfaction-stars">${[1,2,3,4,5].map((n) =>
      `<button class="act-btn" data-satisfaction="${n}">${'⭐'.repeat(n)}</button>`).join('')}</div>
    <label class="field-label">Comentário (opcional)</label>
    <input class="online-input" id="satisfaction-comment" maxlength="500">
    <p class="online-note" id="satisfaction-msg"></p></div>`;
  html += `<div class="online-card"><h3>Meus tickets</h3>${r.data.tickets.length
    ? `<ul>${r.data.tickets.map((t) => `<li><b>${onlineEsc(t.subject)}</b> · ${onlineEsc(t.kind)} · ${onlineEsc(t.status)}
        <div class="online-row"><button class="act-btn" data-open-ticket="${t.id}">Abrir</button></div></li>`).join('')}</ul>`
    : '<p>Nenhum ticket ainda.</p>'}<div id="ticket-detail"></div></div>`;
  onlineTabBody(html);
  document.querySelectorAll('[data-satisfaction]').forEach((btn) => {
    btn.onclick = async () => {
      const res = await onlineClient.sendSatisfaction({
        score: Number(btn.dataset.satisfaction),
        comment: $('satisfaction-comment').value });
      $('satisfaction-msg').textContent = res.ok
        ? 'Obrigado pela avaliação! ⭐' : res.error;
    };
  });
  $('ticket-create').onclick = async () => {
    const res = await onlineClient.createTicket({ kind: $('ticket-kind').value,
      subject: $('ticket-subject').value, body: $('ticket-body').value });
    if (!res.ok) { $('ticket-msg').innerHTML = `<span class="online-error">${onlineEsc(res.error)}</span>`; return; }
    toast('Ticket enviado. Obrigado pelo feedback!'); onlineRender();
  };
  document.querySelectorAll('[data-open-ticket]').forEach((btn) => {
    btn.onclick = async () => {
      const res = await onlineClient.ticket(btn.dataset.openTicket);
      const box = $('ticket-detail');
      if (!res.ok) { box.innerHTML = `<p class="online-error">${onlineEsc(res.error)}</p>`; return; }
      box.innerHTML = `<h3>${onlineEsc(res.data.ticket.subject)}</h3>` +
        res.data.messages.map((m) => `<p><b>${onlineEsc(m.author)}${m.authorRole === 'admin' ? ' (equipe)' : ''}:</b> ${onlineEsc(m.body)}</p>`).join('') +
        `<textarea class="online-input" id="ticket-reply" rows="3" placeholder="Responder…"></textarea>
         <div class="online-row"><button class="act-btn primary" id="ticket-reply-btn">Responder</button></div>`;
      $('ticket-reply-btn').onclick = async () => {
        await onlineClient.replyTicket(btn.dataset.openTicket, $('ticket-reply').value);
        btn.click();
      };
    };
  });
}

async function onlineRenderNotifications() {
  const [notifRes, prefsRes] = await Promise.all([onlineClient.notifications(), onlineClient.notifPrefs()]);
  if (!notifRes.ok) { onlineTabBody(onlineErrorHtml(notifRes)); return; }
  const prefs = prefsRes.ok ? prefsRes.data.prefs : {};
  const prefLine = (key, label) => `<label class="online-check">
    <input type="checkbox" data-notif-pref="${key}" ${prefs[key] ? 'checked' : ''}> ${label}</label>`;
  let html = `<div class="online-card"><h3>🔔 Preferências</h3>
    ${prefLine('construction', 'Construções concluídas')}
    ${prefLine('production', 'Produção disponível')}
    ${prefLine('events', 'Eventos')}
    ${prefLine('rewards', 'Recompensas e presentes')}
    ${prefLine('news', 'Notícias e avisos')}
    <p class="online-note">${onlineEsc(prefsRes.ok ? prefsRes.data.pushNotice : '')}</p></div>`;
  html += `<div class="online-card"><h3>Caixa de avisos</h3>${notifRes.data.notifications.length
    ? `<ul>${notifRes.data.notifications.map((n) => `<li>${n.readAt ? '' : '🆕 '}<b>${onlineEsc(n.title)}</b><br>${onlineEsc(n.body)}
        <br><span class="online-note">${new Date(n.createdAt).toLocaleString('pt-BR')}</span></li>`).join('')}</ul>
       <div class="online-row"><button class="act-btn" id="notif-read">Marcar tudo como lido</button></div>`
    : '<p>Nenhum aviso ainda.</p>'}</div>`;
  onlineTabBody(html);
  document.querySelectorAll('[data-notif-pref]').forEach((box) => {
    box.onchange = async () => {
      const next = {};
      document.querySelectorAll('[data-notif-pref]').forEach((b) => { next[b.dataset.notifPref] = b.checked; });
      await onlineClient.saveNotifPrefs(next);
      toast('Preferências salvas.');
    };
  });
  const readBtn = $('notif-read');
  if (readBtn) readBtn.onclick = async () => { await onlineClient.markNotificationsRead(); onlineRender(); };
}

async function onlineOpenPanel() {
  openSheet('sheet-online');
  // Feedback imediato enquanto o servidor (gratuito) acorda.
  onlineHealth = { ok: false, state: 'waking' };
  onlineRenderStatus();
  $('online-body').innerHTML = onlineUnavailableHtml();
  await onlineRefreshHealth();
  await onlineRender();
}

// ---------- Ligação com a interface existente ----------
$('btn-online').onclick = () => { sfx.pop(); onlineOpenPanel(); };
const cityOnlineBtn = $('city-online');
if (cityOnlineBtn) cityOnlineBtn.onclick = () => { sfx.pop(); onlineOpenPanel(); };
const titleOnlineBtn = $('btn-title-online');
if (titleOnlineBtn) titleOnlineBtn.onclick = () => { sfx.pop(); onlineOpenPanel(); };
$('conflict-use-cloud').onclick = () => onlineUseCloud();
$('conflict-keep-local').onclick = async () => {
  if (!onlineConflict) return;
  const base = onlineConflict.serverRevision;
  onlineConflict = null;
  $('modal-conflict').classList.remove('open');
  await onlineSyncNow(base);
  onlineRender();
};
$('conflict-later').onclick = () => $('modal-conflict').classList.remove('open');

// ---------- Fase 10: mundo vivo (ponte p/ o Painel Global em app.js) ----------
// O estado global é do servidor. Aqui só buscamos, guardamos o espelho
// local rotulado com a idade e reconciliamos ao reconectar: se a revisão
// avançou desde o espelho, um resumo aparece uma vez por sessão e o
// servidor é avisado (worldSeen) quando há conta. Sem servidor, nada é
// inventado: devolvemos o espelho (se houver) marcado como espelho.
let liveWorldReconciled = false;
let liveWorldInFlight = null;

function liveWorldSessionInfo() {
  return {
    hasToken: !!onlineClient.session.token,
    apiUrl: onlineClient.apiUrl || '',
  };
}
function liveWorldMirror() { return onlineClient.loadWorldMirror(); }

async function liveWorldLoad(params = {}) {
  const filtered = !!(params.category || params.region);
  if (!filtered && liveWorldInFlight) return liveWorldInFlight;
  const run = (async () => {
    const prevMirror = onlineClient.loadWorldMirror();
    const result = await onlineClient.world({
      sinceRevision: params.sinceRevision !== undefined
        ? params.sinceRevision : (prevMirror ? prevMirror.revision : undefined),
      category: params.category || undefined,
      region: params.region || undefined,
      historyLimit: params.historyLimit,
    });
    const payload = result && result.data;
    if (!result.ok || !payload || typeof payload !== 'object' || payload.ok === false) {
      return {
        ok: false,
        offline: !!(result && result.offline),
        error: (payload && payload.error) || (result && result.error)
          || 'Servidor do mundo vivo indisponível agora.',
        data: prevMirror ? prevMirror.data : null,
        fromMirror: !!prevMirror,
        mirror: prevMirror,
        changes: [],
      };
    }
    let changes = prevMirror ? summarizeWorldChanges(prevMirror.data, payload) : [];
    if (prevMirror && !changes.length && Array.isArray(payload.changesSince)) {
      changes = payload.changesSince.slice(0, 3)
        .map((entry) => entry && (entry.title || entry.body)).filter(Boolean);
    }
    // Espelho só de busca sem filtro, para não guardar histórico filtrado
    // como se fosse o mundo inteiro.
    const mirror = filtered ? prevMirror : onlineClient.saveWorldMirror(payload);
    const revision = Number(payload.revision) || 0;
    if (!liveWorldReconciled) {
      liveWorldReconciled = true;
      if (prevMirror && revision > prevMirror.revision && changes.length) {
        toast(`🌍 O mundo mudou enquanto você estava fora: ${changes.join(' ')}`, 7000);
      }
    }
    const lastSeen = payload.player ? Number(payload.player.lastRevision) : NaN;
    if (onlineClient.session.token && revision > 0
      && (!Number.isFinite(lastSeen) || lastSeen < revision)) {
      onlineClient.worldSeen(revision).catch(() => { /* tenta na próxima */ });
    }
    return { ok: true, data: payload, fromMirror: false, mirror, changes, error: null };
  })();
  if (!filtered) {
    liveWorldInFlight = run;
    run.finally(() => { if (liveWorldInFlight === run) liveWorldInFlight = null; });
  }
  return run;
}

// Depois de trade/contribuição/resgate/preparo, o efeito cai no save
// sincronizado do servidor: baixamos e adotamos a cidade da nuvem para o
// jogador ver o resultado e um push futuro não desfazer a ação.
async function liveWorldAdoptCloud() {
  try {
    const pulled = await onlineClient.pull();
    if (!pulled.ok || !pulled.data.hasCity) return false;
    const loaded = deserializeState(JSON.stringify(pulled.data.save), Date.now());
    if (loaded.recovered) return false;
    state = loaded.state;
    applyOffline(state, Date.now());
    onlineClient.setRevision(pulled.data.revision);
    save(); updateHUD();
    return true;
  } catch {
    return false;
  }
}

// Ação do mundo vivo com conta: sincroniza antes (a ação usa o save
// sincronizado), executa uma vez e adota o resultado da nuvem.
async function liveWorldAct(action) {
  if (!onlineClient.session.token) {
    return { ok: false, error: 'Esta ação exige conta e cidade sincronizada. Abra o painel 🌐 Online, entre (pode ser como convidado) e volte aqui.' };
  }
  const sync = await onlineSyncNow();
  if (!sync || !sync.ok) {
    return { ok: false, error: sync && sync.status === 409
      ? 'Há um conflito de sincronização entre aparelhos. Resolva no painel 🌐 Online antes de agir no mundo vivo.'
      : `Não consegui sincronizar sua cidade antes da ação${sync && sync.error ? `: ${sync.error}` : '.'}` };
  }
  const result = await action(onlineClient);
  if (!result.ok) return result;
  const adopted = await liveWorldAdoptCloud();
  return { ...result, adopted };
}

// Sincronização automática: ao abrir (se logado) e ao fechar/ocultar.
if (!new URLSearchParams(location.search).has('demo')) {
  onlineSyncOnOpen().catch(() => { /* offline: jogo local segue normal */ })
    .then(() => liveWorldLoad())
    .catch(() => { /* offline: espelho/mundo local seguem normais */ });
  const onlinePushOnClose = () => {
    if (!onlineClient.session.token || !onlineHealth.ok) return;
    save();
    const saveObj = JSON.parse(serializeState(state, Date.now()));
    onlineClient.push(saveObj, onlineClient.session.revision || 0, { keepalive: true }).catch(() => {});
  };
  document.addEventListener('visibilitychange', () => { if (document.hidden) onlinePushOnClose(); });
  window.addEventListener('beforeunload', onlinePushOnClose);
}

// ---------- Fase 5.2: alianças, marketplace, mensagens, ligas, comunidade ----------
async function onlineRenderAlliances() {
  const r = await onlineClient.alliances();
  if (!r.ok) { onlineTabBody(onlineErrorHtml(r)); return; }
  const mine = r.data.mine;
  const myInvites = (r.data.requests || []).filter((q) => q.kind === 'invite');
  const pendingForMine = (r.data.requests || []).filter((q) => q.kind === 'request');
  let html = '';
  if (mine) {
    const role = mine.myRole;
    html += `<div class="online-card"><h3>${onlineEsc(mine.symbol)} ${onlineEsc(mine.name)} · Nv. ${mine.level}</h3>
      <p>${onlineEsc(mine.description || '')}<br>Seu papel: <b>${onlineEsc(role)}</b> · membros ${mine.memberCount} · pontos ${fmt(mine.score)}</p>
      <div class="section-title">Membros</div><ul>${mine.members.map((m) => `<li><b>${onlineEsc(m.displayName)}</b> · ${onlineEsc(m.role)}${m.cityName ? ` · 🏙️ ${onlineEsc(m.cityName)}` : ''}
        ${role !== 'member' && m.userId !== onlineClient.session.user.id ? `<div class="online-row">
          <button class="act-btn" data-alliance-promote="${m.userId}">Promover</button>
          <button class="act-btn" data-alliance-demote="${m.userId}">Rebaixar</button>
          <button class="act-btn" data-alliance-kick="${m.userId}">Expulsar</button>
          ${role === 'leader' ? `<button class="act-btn" data-alliance-transfer="${m.userId}">Transferir liderança</button>` : ''}
        </div>` : ''}</li>`).join('')}</ul>
      ${pendingForMine.length ? `<div class="section-title">Pedidos de entrada</div><ul>${pendingForMine.map((q) => `<li>${onlineEsc(q.userName)}
        <div class="online-row"><button class="act-btn primary" data-alliance-accept="${q.id}">Aceitar</button>
        <button class="act-btn" data-alliance-decline="${q.id}">Recusar</button></div></li>`).join('')}</ul>` : ''}
      ${mine.mission ? `<div class="section-title">🎯 Missão coletiva</div>
      <p>Coletar moedas em conjunto: <b>${fmt(mine.mission.progress)}/${fmt(mine.mission.target)}</b> ${mine.mission.claimed ? '· ✅ recompensa resgatada' : mine.mission.done ? '· pronta!' : ''}<br>
      Recompensa: 🪙 ${fmt(mine.mission.rewardCoinsEach)} para cada membro.</p>
      <div class="online-row"><button class="act-btn primary" id="alliance-mission-claim" ${mine.mission.done && !mine.mission.claimed && role !== 'member' ? '' : 'disabled'}>Resgatar recompensa da missão</button></div>` : ''}
      <label class="field-label">Convidar jogador (ID — veja em Amigos/busca)</label>
      <input class="online-input" id="alliance-invite-id" type="number" placeholder="ID do jogador">
      <div class="online-row"><button class="act-btn" id="alliance-invite">Convidar</button>
      <button class="act-btn" id="alliance-leave">Sair da aliança</button></div>
      <div class="section-title">🤝 Diplomacia</div>
      <label class="field-label">ID da outra aliança</label><input class="online-input" id="diplomacy-target" type="number">
      <label class="field-label">Relação</label><select class="online-input" id="diplomacy-relation">
        <option value="aliada|comercial">Aliada + tratado comercial (taxa do marketplace pela metade)</option>
        <option value="aliada|">Aliada</option><option value="neutra|">Neutra</option>
        <option value="rival|">Rival (sem destruição de progresso)</option></select>
      <div class="online-row"><button class="act-btn" id="diplomacy-set">Definir relação</button></div>
      <div id="diplomacy-list"></div></div>`;
  } else {
    html += `<div class="online-card"><h3>🛡️ Criar aliança</h3>
      <label class="field-label">Nome</label><input class="online-input" id="alliance-name" maxlength="40">
      <label class="field-label">Símbolo</label><input class="online-input" id="alliance-symbol" maxlength="4" value="🛡️">
      <label class="field-label">Descrição</label><input class="online-input" id="alliance-desc" maxlength="200">
      <div class="online-row"><button class="act-btn primary" id="alliance-create">Criar aliança</button></div></div>`;
    if (myInvites.length) {
      html += `<div class="online-card"><h3>✉️ Convites recebidos</h3><ul>${myInvites.map((q) =>
        `<li><b>${onlineEsc(q.allianceName)}</b><div class="online-row">
        <button class="act-btn primary" data-alliance-accept="${q.id}">Aceitar</button>
        <button class="act-btn" data-alliance-decline="${q.id}">Recusar</button></div></li>`).join('')}</ul></div>`;
    }
  }
  html += `<div class="online-card"><h3>🏆 Ranking de alianças</h3>
    ${r.data.alliances.length ? `<ul>${r.data.alliances.map((a, i) => `<li>${i + 1}. ${onlineEsc(a.symbol)} <b>${onlineEsc(a.name)}</b> · Nv. ${a.level} · ${a.memberCount} membros · ${fmt(a.score)} pts
      ${mine ? '' : `<div class="online-row"><button class="act-btn primary" data-alliance-join="${a.id}">Solicitar entrada</button></div>`}</li>`).join('')}</ul>`
    : '<p>Nenhuma aliança ainda. Crie a primeira!</p>'}</div>`;
  onlineTabBody(html);
  const bind = (selector, fn) => document.querySelectorAll(selector).forEach((b) => { b.onclick = () => fn(b); });
  const act = async (promise, okMsg) => {
    const res = await promise;
    toast(res.ok ? okMsg : res.error);
    if (res.ok) onlineRender();
  };
  const create = $('alliance-create');
  if (create) create.onclick = () => act(onlineClient.createAlliance({
    name: $('alliance-name').value, symbol: $('alliance-symbol').value, description: $('alliance-desc').value,
  }), 'Aliança criada! 🛡️');
  bind('[data-alliance-join]', (b) => act(onlineClient.allianceAction(b.dataset.allianceJoin, 'request'), 'Pedido enviado!'));
  bind('[data-alliance-accept]', (b) => act(onlineClient.api(`/api/alliances/requests/${b.dataset.allianceAccept}/accept`, { method: 'POST', body: {} }), 'Aceito!'));
  bind('[data-alliance-decline]', (b) => act(onlineClient.api(`/api/alliances/requests/${b.dataset.allianceDecline}/decline`, { method: 'POST', body: {} }), 'Recusado.'));
  if (!mine) return;
  bind('[data-alliance-promote]', (b) => act(onlineClient.allianceAction(mine.id, `members/${b.dataset.alliancePromote}/promote`), 'Promovido!'));
  bind('[data-alliance-demote]', (b) => act(onlineClient.allianceAction(mine.id, `members/${b.dataset.allianceDemote}/demote`), 'Rebaixado.'));
  bind('[data-alliance-kick]', (b) => { if (confirm('Expulsar este membro?')) act(onlineClient.allianceAction(mine.id, `members/${b.dataset.allianceKick}/kick`), 'Membro expulso.'); });
  bind('[data-alliance-transfer]', (b) => { if (confirm('Transferir a liderança? Você vira oficial.')) act(onlineClient.allianceAction(mine.id, `members/${b.dataset.allianceTransfer}/transfer`), 'Liderança transferida.'); });
  $('alliance-invite').onclick = () => act(onlineClient.allianceAction(mine.id, 'invite', { userId: Number($('alliance-invite-id').value) }), 'Convite enviado!');
  $('alliance-leave').onclick = () => { if (confirm('Sair da aliança?')) act(onlineClient.allianceAction(mine.id, 'leave'), 'Você saiu da aliança.'); };
  const claim = $('alliance-mission-claim');
  if (claim) claim.onclick = () => act(onlineClient.allianceAction(mine.id, 'mission/claim',
    { idempotencyKey: `alliance-mission-${mine.id}` }), 'Recompensa creditada na nuvem! Baixe a cidade para ver.');
  $('diplomacy-set').onclick = () => {
    const [relation, treaty] = $('diplomacy-relation').value.split('|');
    act(onlineClient.allianceAction(mine.id, 'diplomacy', {
      otherAllianceId: Number($('diplomacy-target').value), relation, treaty: treaty || undefined,
    }), 'Relação diplomática definida.');
  };
  const dip = await onlineClient.diplomacy();
  const box = $('diplomacy-list');
  if (box && dip.ok) {
    box.innerHTML = dip.data.relations.length
      ? `<ul>${dip.data.relations.map((x) => `<li><b>${onlineEsc(x.otherName)}</b> · ${onlineEsc(x.relation)}${x.treaty ? ' · tratado comercial' : ''}</li>`).join('')}</ul>`
      : '<p class="online-note">Nenhuma relação diplomática ainda.</p>';
  }
}

async function onlineRenderMarket() {
  const r = await onlineClient.marketplace();
  if (!r.ok) { onlineTabBody(onlineErrorHtml(r)); return; }
  const names = { raw: '🪵 Matéria-prima', goods: '📦 Produtos' };
  onlineTabBody(`<div class="online-card"><h3>🏪 Marketplace entre jogadores</h3>
    <p class="online-note">Negocia o estoque da sua cidade <b>sincronizada e validada</b> no servidor.
    Taxa comercial de ${Math.round(r.data.taxRate * 100)}% (metade com tratado comercial). Ao publicar, o recurso sai do estoque (reserva);
    cancelar devolve. Depois de comprar/vender, baixe a cidade da nuvem para ver o saldo.</p>
    <label class="field-label">Recurso</label><select class="online-input" id="market-resource">
      <option value="goods">📦 Produtos</option><option value="raw">🪵 Matéria-prima</option></select>
    <label class="field-label">Quantidade</label><input class="online-input" id="market-qty" type="number" value="50">
    <label class="field-label">Preço total (moedas)</label><input class="online-input" id="market-price" type="number" value="300">
    <div class="online-row"><button class="act-btn primary" id="market-create">Publicar oferta</button></div></div>
    <div class="online-card"><h3>Ofertas abertas</h3>
    ${r.data.offers.length ? `<ul>${r.data.offers.map((o) => `<li>${names[o.resource]} ×${fmt(o.quantity)} por <b>🪙 ${fmt(o.price)}</b> · ${onlineEsc(o.sellerName)}
      <div class="online-row">${o.sellerId === onlineClient.session.user.id
        ? `<button class="act-btn" data-market-cancel="${o.id}">Cancelar oferta</button>`
        : `<button class="act-btn primary" data-market-buy="${o.id}">Comprar</button>`}</div></li>`).join('')}</ul>`
    : '<p>Nenhuma oferta aberta agora.</p>'}</div>
    <div class="online-card"><h3>🧾 Seu histórico</h3>
    ${r.data.history.length ? `<ul>${r.data.history.map((h) => `<li>${names[h.resource]} ×${fmt(h.quantity)} · 🪙 ${fmt(h.price)} · taxa 🪙 ${fmt(h.tax)} · ${h.buyerId === onlineClient.session.user.id ? 'compra' : 'venda'}</li>`).join('')}</ul>`
    : '<p>Nenhuma negociação ainda.</p>'}</div>`);
  $('market-create').onclick = async () => {
    await onlineSyncNow();
    const res = await onlineClient.createOffer({
      resource: $('market-resource').value, quantity: Number($('market-qty').value), price: Number($('market-price').value),
    });
    toast(res.ok ? 'Oferta publicada! 🏪' : res.error);
    if (res.ok) onlineRender();
  };
  document.querySelectorAll('[data-market-buy]').forEach((b) => {
    b.onclick = async () => {
      if (!confirm('Comprar esta oferta? O valor sai do tesouro sincronizado.')) return;
      const res = await onlineClient.buyOffer(b.dataset.marketBuy);
      toast(res.ok ? 'Compra concluída! Baixe a cidade da nuvem. 🎉' : res.error);
      if (res.ok) onlineRender();
    };
  });
  document.querySelectorAll('[data-market-cancel]').forEach((b) => {
    b.onclick = async () => {
      const res = await onlineClient.cancelOffer(b.dataset.marketCancel);
      toast(res.ok ? 'Oferta cancelada e estoque devolvido.' : res.error);
      if (res.ok) onlineRender();
    };
  });
}

async function onlineRenderMessages() {
  const friends = await onlineClient.friends();
  if (!friends.ok) { onlineTabBody(onlineErrorHtml(friends)); return; }
  const friendList = friends.data.friends;
  onlineTabBody(`<div class="online-card"><h3>✉️ Mensagens entre amigos</h3>
    <label class="field-label">Amigo</label><select class="online-input" id="message-to">
      ${friendList.map((f) => `<option value="${f.userId}">${onlineEsc(f.displayName)}</option>`).join('')}</select>
    <div class="online-row"><button class="act-btn" id="message-load" ${friendList.length ? '' : 'disabled'}>Ver conversa</button></div>
    <div id="message-thread"><p class="online-note">${friendList.length ? 'Escolha um amigo e toque em Ver conversa.' : 'Adicione amigos na aba Amigos para conversar.'}</p></div>
    <label class="field-label">Mensagem</label><input class="online-input" id="message-body" maxlength="500" placeholder="Olá, prefeito!">
    <div class="online-row"><button class="act-btn primary" id="message-send" ${friendList.length ? '' : 'disabled'}>Enviar</button></div></div>`);
  const loadThread = async () => {
    const otherId = Number($('message-to').value);
    const res = await onlineClient.messages(otherId);
    const box = $('message-thread');
    if (!res.ok) { box.innerHTML = `<p class="online-error">${onlineEsc(res.error)}</p>`; return; }
    box.innerHTML = res.data.messages.length
      ? `<ul>${res.data.messages.map((m) => `<li>${m.senderId === onlineClient.session.user.id ? '<b>Você</b>' : '<b>Amigo</b>'}: ${onlineEsc(m.body)}</li>`).join('')}</ul>`
      : '<p class="online-note">Nenhuma mensagem nesta conversa ainda.</p>';
  };
  const load = $('message-load');
  if (load) load.onclick = loadThread;
  const send = $('message-send');
  if (send) send.onclick = async () => {
    const res = await onlineClient.sendMessage(Number($('message-to').value), $('message-body').value);
    toast(res.ok ? 'Mensagem enviada! ✉️' : res.error);
    if (res.ok) { $('message-body').value = ''; loadThread(); }
  };
  if (friendList.length) loadThread();
}

async function onlineRenderLeagues() {
  const r = await onlineClient.leagues();
  if (!r.ok) { onlineTabBody(onlineErrorHtml(r)); return; }
  const s = r.data.season;
  onlineTabBody(`<div class="online-card"><h3>🏅 Ligas por temporada</h3>
    ${s ? `<p><b>${onlineEsc(s.name)}</b> · termina em ${new Date(s.endsAt).toLocaleDateString('pt-BR')}${s.closed ? ' · encerrada' : ''}</p>
    ${r.data.mine ? `<p>Sua divisão: <b>${r.data.mine.division}</b> · pontos na temporada: <b>${fmt(r.data.mine.score)}</b></p>`
      : '<div class="online-row"><button class="act-btn primary" id="league-join">Entrar na liga</button></div>'}
    ${r.data.entries.length ? `<ul>${r.data.entries.map((e, i) => `<li>${i + 1}. <b>${onlineEsc(e.displayName)}</b> · divisão ${e.division} · ${fmt(e.score)} pts</li>`).join('')}</ul>` : '<p>Ninguém na liga ainda.</p>'}`
    : '<p>Nenhuma temporada ativa.</p>'}
    ${s && s.closed && r.data.mine && !r.data.mine.rewardClaimedAt
      ? '<div class="online-row"><button class="act-btn primary" id="league-claim">Resgatar recompensa da temporada</button></div>' : ''}
    <p class="online-note">Pontos vêm do progresso validado no servidor. Ao encerrar a temporada, os melhores sobem de divisão e os últimos descem — sem destruir cidades nem roubar progresso.</p></div>
    <div class="online-card"><h3>💡 Central comunitária</h3>
    <label class="field-label">Título da sugestão</label><input class="online-input" id="suggestion-title" maxlength="80">
    <label class="field-label">Categoria</label>
    <select class="online-input" id="suggestion-category">
      <option value="gameplay">Jogabilidade</option><option value="economia">Economia</option>
      <option value="interface">Interface</option><option value="conteudo">Conteúdo novo</option>
      <option value="social">Social</option><option value="bug">Erro</option>
      <option value="outra">Outra</option></select>
    <label class="field-label">Detalhes</label><input class="online-input" id="suggestion-body" maxlength="500">
    <div class="online-row"><button class="act-btn primary" id="suggestion-create">Enviar sugestão</button></div>
    <div id="suggestion-list"><p class="online-note">Carregando sugestões…</p></div></div>`);
  const join = $('league-join');
  if (join) join.onclick = async () => {
    const res = await onlineClient.joinLeague();
    toast(res.ok ? 'Você entrou na liga! 🏅' : res.error);
    if (res.ok) onlineRender();
  };
  const leagueClaim = $('league-claim');
  if (leagueClaim) leagueClaim.onclick = async () => {
    const res = await onlineClient.claimLeague();
    toast(res.ok ? `Recompensa de 🪙 ${fmt(res.data.rewardCoins)} creditada na nuvem!` : res.error);
    if (res.ok) onlineRender();
  };
  $('suggestion-create').onclick = async () => {
    const res = await onlineClient.createSuggestion({ title: $('suggestion-title').value, body: $('suggestion-body').value, category: $('suggestion-category').value });
    toast(res.ok ? 'Sugestão enviada! 💡' : res.error);
    if (res.ok) onlineRender();
  };
  const sug = await onlineClient.suggestions();
  const box = $('suggestion-list');
  if (box) {
    box.innerHTML = sug.ok && sug.data.suggestions.length
      ? `<ul>${sug.data.suggestions.map((x) => `<li><b>${onlineEsc(x.title)}</b> · ${onlineEsc(x.authorName)} · 👍 ${x.votes} · ${onlineEsc(x.category || 'outra')} · ${onlineEsc(x.triage || 'nova')}<br>${onlineEsc(x.body)}
        <div class="online-row"><button class="act-btn" data-suggestion-vote="${x.id}">Votar</button>
        <button class="act-btn" data-suggestion-report="${x.id}">Denunciar</button></div></li>`).join('')}</ul>`
      : '<p>Nenhuma sugestão ainda. Seja o primeiro!</p>';
    box.querySelectorAll('[data-suggestion-vote]').forEach((b) => {
      b.onclick = async () => { const res = await onlineClient.voteSuggestion(b.dataset.suggestionVote); toast(res.ok ? 'Voto registrado!' : res.error); if (res.ok) onlineRender(); };
    });
    box.querySelectorAll('[data-suggestion-report]').forEach((b) => {
      b.onclick = async () => {
        const reason = prompt('Motivo da denúncia:');
        if (!reason) return;
        const res = await onlineClient.api(`/api/community/suggestions/${b.dataset.suggestionReport}/report`, { method: 'POST', body: { reason } });
        toast(res.ok ? 'Denúncia registrada para moderação.' : res.error);
      };
    });
  }
}

// ---------- Fase 7: recompensas (códigos promocionais + fidelidade) ----------
async function onlineRenderRewards() {
  const [loyaltyRes, promosRes] = await Promise.all([
    onlineClient.loyalty(), onlineClient.myPromos()]);
  let html = `<div class="online-card"><h3>🎟️ Código promocional</h3>
    <p class="online-note">Tem um código de evento ou divulgação? Resgate aqui: a recompensa
    é creditada pelo servidor na sua cidade da nuvem, uma única vez por conta.</p>
    <label class="field-label" for="promo-code">Código</label>
    <input class="online-input" id="promo-code" placeholder="Ex.: CE-ABC123"
      autocomplete="off" autocapitalize="characters" maxlength="32">
    <div class="online-row"><button class="act-btn primary" id="promo-redeem">Resgatar código</button></div>
    <p id="promo-msg"></p>`;
  if (promosRes.ok && promosRes.data.redemptions.length) {
    html += `<div class="section-title">Seus resgates</div><ul>${promosRes.data.redemptions.map((r) =>
      `<li><b>${onlineEsc(r.code)}</b> · 🪙 ${fmt(r.coins)} · 💎 ${fmt(r.gems)} ·
       ${r.status === 'applied' ? '✅ creditado' : '⏳ aguardando sincronização'}</li>`).join('')}</ul>`;
  }
  html += '</div>';

  if (loyaltyRes.ok) {
    const loyalty = loyaltyRes.data.loyalty;
    // Guarda os cosméticos desbloqueados p/ liberar os temas no Império.
    try {
      localStorage.setItem('cityEmpireCosmetics',
        JSON.stringify(loyalty.cosmetics.map((c) => c.id)));
    } catch { /* armazenamento indisponível: temas seguem com 🔒 na UI */ }
    html += `<div class="online-card"><h3>🎖️ Fidelidade saudável</h3>
      <p>Sua conta tem <b>${fmt(loyalty.ageDays)} dia(s)</b>.
      ${loyalty.equippedTitle
        ? `Título atual: <b>${onlineEsc(loyalty.equippedBadge || '')} ${onlineEsc(loyalty.equippedTitle)}</b>.`
        : 'Seu primeiro título chega aos 7 dias de conta.'}
      ${loyalty.isAnniversary ? '<br>🎂 <b>Hoje é aniversário da sua conta!</b> Obrigado por construir com a gente.' : ''}</p>
      <p class="online-note">${onlineEsc(loyalty.note)}</p>`;
    if (loyalty.achieved.length) {
      html += `<div class="section-title">Marcos conquistados</div><ul>${loyalty.achieved.map((m) =>
        `<li>${onlineEsc(m.badge)} <b>${onlineEsc(m.name)}</b> (${m.days} dias) — título
         “${onlineEsc(m.title)}” · conquistado em ${new Date(m.achievedAt).toLocaleDateString('pt-BR')}
         ${m.cosmetic ? `<br>🎨 Cosmético exclusivo: <b>${onlineEsc(m.cosmetic.name)}</b>` : ''}
         <div class="online-row">
           <button class="act-btn" data-equip-title="${onlineEsc(m.key)}">Usar este título</button>
           ${m.cosmetic ? `<button class="act-btn" data-equip-cosmetic="${onlineEsc(m.cosmetic.id)}">Usar tema na cidade</button>` : ''}
         </div></li>`).join('')}</ul>`;
    }
    if (loyalty.next) {
      html += `<p>Próximo marco: ${onlineEsc(loyalty.next.badge)} <b>${onlineEsc(loyalty.next.name)}</b>
        (${loyalty.next.days} dias de conta) — faltam <b>${fmt(loyalty.next.daysRemaining)} dia(s)</b>,
        sem pressa e sem precisar jogar todo dia.</p>`;
    }
    html += '</div>';
  } else {
    html += onlineErrorHtml(loyaltyRes);
  }
  onlineTabBody(html);

  $('promo-redeem').onclick = async () => {
    const code = $('promo-code').value.trim();
    const msg = $('promo-msg');
    if (!code) { msg.innerHTML = '<span class="online-error">Digite o código.</span>'; return; }
    // Sincroniza antes p/ a recompensa cair sobre a cidade atual e o
    // download seguinte não apagar progresso local não sincronizado.
    const syncRes = await onlineSyncNow();
    if (syncRes && !syncRes.ok && syncRes.status === 409) {
      msg.innerHTML = '<span class="online-error">Resolva primeiro o conflito de sincronização (escolha qual cidade vale) e depois resgate.</span>';
      return;
    }
    const r = await onlineClient.redeemPromo(code);
    if (!r.ok) {
      msg.innerHTML = `<span class="online-error">${onlineEsc(r.error)}</span>`;
      return;
    }
    if (r.data.status === 'applied') {
      toast(`🎁 Código resgatado: +🪙 ${fmt(r.data.reward.coins)} · +💎 ${fmt(r.data.reward.gems)}`);
      const pulled = await onlineClient.pull();
      if (pulled.ok && pulled.data.hasCity) {
        onlineConflict = { serverSave: pulled.data.save, serverRevision: pulled.data.revision };
        await onlineUseCloud();
      }
    } else {
      toast('🎁 Código guardado: a recompensa entra na próxima sincronização.');
    }
    onlineRender();
  };
  document.querySelectorAll('[data-equip-title]').forEach((btn) => {
    btn.onclick = async () => {
      const r = await onlineClient.equipLoyalty({ titleKey: btn.dataset.equipTitle });
      toast(r.ok ? '🎖️ Título atualizado!' : r.error);
      if (r.ok) onlineRender();
    };
  });
  document.querySelectorAll('[data-equip-cosmetic]').forEach((btn) => {
    btn.onclick = async () => {
      const themeId = btn.dataset.equipCosmetic;
      const r = await onlineClient.equipLoyalty({ cosmetic: themeId });
      if (!r.ok) { toast(r.error); return; }
      const applied = setCityTheme(state, themeId);
      if (applied.ok) { save(); toast('🎨 Tema exclusivo aplicado à sua cidade!'); }
      onlineRender();
    };
  });
}

// ---------- Fase 11: sociedade global ----------
async function onlineRenderSociety() {
  const [ov, orgs, market, contracts, projects, treaties, competitions,
    globalEvents, channels, mentors, influence] = await Promise.all([
    onlineClient.societyOverview(), onlineClient.societyOrgs(),
    onlineClient.societyMarket(), onlineClient.societyContracts(),
    onlineClient.societyProjects(), onlineClient.societyTreaties(),
    onlineClient.societyCompetitions(), onlineClient.societyGlobalEvents(),
    onlineClient.societyChannels(), onlineClient.societyMentors(),
    onlineClient.societyInfluence(),
  ]);
  if (!ov.ok) { onlineTabBody(onlineErrorHtml(ov)); return; }
  const d = ov.data;
  const p = d.profile;
  const esc = onlineEsc;
  const act = async (promise, okMsg) => {
    const res = await promise;
    toast(res.ok ? okMsg : res.error);
    if (res.ok) onlineRender();
    return res;
  };
  const resourceOptions = Object.values(market.data.commodities || {})
    .map((c) => `<option value="${c.id}">${c.emoji} ${esc(c.name)} `
      + `(ref. 🪙 ${d.referencePrices[c.id]?.price ?? '?'})</option>`).join('');
  let html = `<div class="online-card"><h3>🌐 Sociedade global</h3>
    <p><span style="font-size:1.4em">${esc(p.avatarEmoji)}</span>
    <b>${esc(p.displayName)}</b> · ${esc(p.title || '')}
    ${p.reputation ? `· reputação <b>${p.reputation.score}</b> (${esc(p.reputation.label)})` : ''}</p>
    <p class="online-note">${esc(d.honestyNote)}<br>${esc(d.limits.note)}
    Limite por transação: 🪙 ${fmt(d.limits.singleCap)} · diário: 🪙 ${fmt(d.limits.dailyCap)}.</p>
    <div class="section-title">🎓 Tutorial multiplayer</div>
    <ul>${(p.tutorial || []).map((s) => `<li>${s.done ? '✅' : '⬜'} ${esc(s.label)}</li>`).join('')}</ul>
    <div class="section-title">👤 Perfil global</div>
    <label class="field-label">Nome de exibição</label>
    <input class="online-input" id="soc-name" maxlength="32" value="${esc(p.displayName)}">
    <label class="field-label">Título</label>
    <input class="online-input" id="soc-title" maxlength="40" value="${esc(p.title || '')}">
    <label class="field-label">Bio</label>
    <input class="online-input" id="soc-bio" maxlength="300" value="${esc(p.bio || '')}">
    <label class="field-label">País/região (opcional)</label>
    <input class="online-input" id="soc-region" maxlength="60" value="${esc(p.region || '')}">
    <label class="field-label">Especialização</label>
    <input class="online-input" id="soc-spec" maxlength="60" value="${esc(p.specialization || '')}">
    <label class="field-label">Quem vê sua bio</label>
    <select class="online-input" id="soc-privacy-bio">
      ${['publico', 'amigos', 'privado'].map((v) =>
        `<option value="${v}" ${p.privacy?.bio === v ? 'selected' : ''}>${v}</option>`).join('')}
    </select>
    <label class="field-label">Quem vê suas estatísticas</label>
    <select class="online-input" id="soc-privacy-stats">
      ${['publico', 'amigos', 'privado'].map((v) =>
        `<option value="${v}" ${p.privacy?.stats === v ? 'selected' : ''}>${v}</option>`).join('')}
    </select>
    <label class="field-label"><input type="checkbox" id="soc-mentor" ${p.mentorOptIn ? 'checked' : ''}>
      Quero ser mentor (reputação ≥ 60, até 3 mentorados)</label>
    <div class="online-row"><button class="act-btn primary" id="soc-profile-save">Salvar perfil</button></div></div>`;

  // Organizações + governança
  const myOrgs = d.myOrganizations || [];
  html += `<div class="online-card"><h3>🏛️ Organizações internacionais</h3>
    <p class="online-note">Você pode participar de várias. ${esc(d.recommendationNote)}</p>
    ${myOrgs.length ? `<div class="section-title">Minhas organizações</div><ul>
      ${myOrgs.map((o) => `<li>${esc(o.symbol)} <b>${esc(o.name)}</b> · ${esc(o.typeLabel)}
        · ${esc(o.myRole)} · ${o.memberCount} membros
        <div class="online-row">
        <button class="act-btn" data-soc-org-proposals="${o.id}">Propostas e votações</button>
        <button class="act-btn" data-soc-org-leave="${o.id}">Sair</button></div>
        <div id="soc-proposals-${o.id}"></div></li>`).join('')}</ul>` : ''}
    ${d.pending.orgInvites.length ? `<div class="section-title">✉️ Convites</div><ul>
      ${d.pending.orgInvites.map((i) => `<li><b>${esc(i.orgName)}</b>
        <div class="online-row">
        <button class="act-btn primary" data-soc-org-invite-accept="${i.id}">Aceitar</button>
        <button class="act-btn" data-soc-org-invite-decline="${i.id}">Recusar</button>
        </div></li>`).join('')}</ul>` : ''}
    <div class="section-title">Criar organização</div>
    <label class="field-label">Nome</label><input class="online-input" id="soc-org-name" maxlength="40">
    <label class="field-label">Tipo</label><select class="online-input" id="soc-org-type">
      ${Object.entries(orgs.data.types || {}).map(([k, v]) =>
        `<option value="${k}">${esc(v)}</option>`).join('')}</select>
    <label class="field-label">Entrada</label><select class="online-input" id="soc-org-vis">
      <option value="request">Por pedido</option><option value="open">Aberta</option>
      <option value="invite">Só convite</option></select>
    <label class="field-label">Objetivos</label><input class="online-input" id="soc-org-obj" maxlength="300">
    <label class="field-label">Regulamento</label><input class="online-input" id="soc-org-rules" maxlength="500">
    <div class="online-row"><button class="act-btn primary" id="soc-org-create">Criar organização</button></div>
    <div class="section-title">Organizações existentes</div>
    ${(orgs.data.organizations || []).length ? `<ul>${orgs.data.organizations.map((o) =>
      `<li>${esc(o.symbol)} <b>${esc(o.name)}</b> · ${esc(o.typeLabel)} · ${o.memberCount} membros
      ${o.myRole ? `· você é ${esc(o.myRole)}`
        : `<div class="online-row"><button class="act-btn" data-soc-org-join="${o.id}">Entrar / pedir entrada</button></div>`}
      </li>`).join('')}</ul>` : '<p>Nenhuma organização ainda. Crie a primeira!</p>'}
    ${myOrgs.length ? `<div class="section-title">🗳️ Nova proposta (na sua primeira organização)</div>
    <label class="field-label">Tipo</label><select class="online-input" id="soc-prop-kind">
      <option value="prioridade">Prioridade</option><option value="projeto">Aprovar projeto</option>
      <option value="regra">Regra</option><option value="responsabilidade">Responsabilidade</option></select>
    <label class="field-label">Título</label><input class="online-input" id="soc-prop-title" maxlength="120">
    <div class="online-row"><button class="act-btn" id="soc-prop-create">Criar proposta</button></div>
    <p class="online-note">Votação registra a decisão; nunca transfere recursos automaticamente.</p>` : ''}
    </div>`;

  // Marketplace internacional
  const m = market.data;
  html += `<div class="online-card"><h3>🌍 Marketplace internacional</h3>
    <p class="online-note">${esc(m.note || '')} Taxa ${Math.round((m.taxRate || 0) * 100)}%
    (metade com tratado comercial). Sincronize a cidade antes de negociar.</p>
    <label class="field-label">Lado</label><select class="online-input" id="soc-mkt-side">
      <option value="sell">Vender (reserva estoque)</option>
      <option value="buy">Comprar (reserva moedas)</option></select>
    <label class="field-label">Recurso</label>
    <select class="online-input" id="soc-mkt-resource">${resourceOptions}</select>
    <label class="field-label">Quantidade</label>
    <input class="online-input" id="soc-mkt-qty" type="number" value="20">
    <label class="field-label">Preço por unidade (moedas)</label>
    <input class="online-input" id="soc-mkt-price" type="number" step="0.01" value="4">
    <div class="online-row"><button class="act-btn primary" id="soc-mkt-create">Publicar ordem</button></div>
    <div class="section-title">Ordens abertas</div>
    ${(m.orders || []).length ? `<ul>${m.orders.map((o) => `<li>${esc(o.emoji)} <b>${esc(o.resourceName)}</b>
      ${o.side === 'sell' ? 'venda' : 'compra'} ×${fmt(o.remainingQty)} a 🪙 ${o.unitPrice}/un.
      (ref. ${o.referencePrice}) · ${esc(o.ownerName)}
      <div class="online-row">${o.mine
        ? `<button class="act-btn" data-soc-order-cancel="${o.id}">Cancelar (devolve escrow)</button>`
        : `<button class="act-btn primary" data-soc-order-accept="${o.id}">Aceitar</button>
           <button class="act-btn" data-soc-order-counter="${o.id}">Contraoferta</button>`}
      </div></li>`).join('')}</ul>` : '<p>Nenhuma ordem aberta agora.</p>'}
    ${(m.counteroffers || []).length ? `<div class="section-title">Contraofertas</div><ul>
      ${m.counteroffers.map((c) => `<li>Ordem #${c.orderId} · 🪙 ${c.unitPrice}/un. ×${c.qty}
      ${c.orderOwnerId === onlineClient.session.user.id
        ? `<div class="online-row"><button class="act-btn primary" data-soc-counter-accept="${c.id}">Aceitar</button>
           <button class="act-btn" data-soc-counter-decline="${c.id}">Recusar</button></div>`
        : '· aguardando o dono da ordem'}</li>`).join('')}</ul>` : ''}
    <div class="section-title">🧾 Seu histórico (avaliar / disputar)</div>
    ${(m.history || []).length ? `<ul>${m.history.slice(0, 10).map((h) => `<li>
      ${esc(h.resource)} ×${fmt(h.qty)} · 🪙 ${fmt(h.total)} · taxa 🪙 ${fmt(h.tax)} · ${esc(h.status)}
      <div class="online-row">
      <button class="act-btn" data-soc-tx-rate="${h.id}">Avaliar 5★</button>
      <button class="act-btn" data-soc-tx-dispute="${h.id}">Abrir disputa</button></div></li>`).join('')}</ul>`
    : '<p>Nenhuma negociação internacional ainda.</p>'}</div>`;

  // Contratos, investimentos e diplomacia
  const ct = contracts.data;
  html += `<div class="online-card"><h3>📜 Contratos e investimentos</h3>
    <label class="field-label">ID do outro jogador (veja em Amigos/busca)</label>
    <input class="online-input" id="soc-contract-target" type="number">
    <label class="field-label">Recurso que você quer comprar</label>
    <select class="online-input" id="soc-contract-resource">${resourceOptions}</select>
    <label class="field-label">Quantidade</label>
    <input class="online-input" id="soc-contract-qty" type="number" value="50">
    <label class="field-label">Preço total (moedas, escrow ao aceitar)</label>
    <input class="online-input" id="soc-contract-price" type="number" value="200">
    <label class="field-label">Etapas de entrega</label>
    <input class="online-input" id="soc-contract-stages" type="number" value="2">
    <div class="online-row"><button class="act-btn primary" id="soc-contract-create">Propor contrato</button></div>
    ${(ct.contracts || []).length ? `<ul>${ct.contracts.map((c) => `<li>
      #${c.id} ${esc(c.resourceName)} ×${fmt(c.qty)} · 🪙 ${fmt(c.totalPrice)} ·
      entregue ${fmt(c.deliveredQty)}/${fmt(c.qty)} · <b>${esc(c.status)}</b> · você é ${esc(c.role || '')}
      <div class="online-row">
      ${c.status === 'proposed' && c.role === 'vendedor'
        ? `<button class="act-btn primary" data-soc-contract-accept="${c.id}">Aceitar (escrow do comprador)</button>` : ''}
      ${c.status === 'active' && c.role === 'vendedor'
        ? `<button class="act-btn primary" data-soc-contract-deliver="${c.id}">Entregar etapa</button>` : ''}
      ${c.status === 'active'
        ? `<button class="act-btn" data-soc-contract-break="${c.id}">Quebrar (multa)</button>` : ''}
      </div></li>`).join('')}</ul>` : '<p>Nenhum contrato ainda.</p>'}
    <div class="section-title">💹 Investir em outro império (sem garantia)</div>
    <label class="field-label">ID do império</label>
    <input class="online-input" id="soc-inv-target" type="number">
    <label class="field-label">Valor (moedas)</label>
    <input class="online-input" id="soc-inv-amount" type="number" value="1000">
    <div class="online-row"><button class="act-btn" id="soc-inv-create">Propor investimento</button></div>
    ${(ct.investments || []).length ? `<ul>${ct.investments.map((i) => `<li>
      #${i.id} 🪙 ${fmt(i.amount)} · ${i.termDays} dias · <b>${esc(i.status)}</b> · você é ${esc(i.role || '')}
      ${i.payout !== null && i.payout !== undefined ? `· pago 🪙 ${fmt(i.payout)}` : ''}
      <div class="online-row">
      ${i.status === 'proposed' && i.role === 'investido'
        ? `<button class="act-btn primary" data-soc-inv-accept="${i.id}">Aceitar investimento</button>` : ''}
      ${i.status === 'active'
        ? `<button class="act-btn" data-soc-inv-settle="${i.id}">Liquidar</button>` : ''}
      </div></li>`).join('')}</ul>` : ''}
    </div>`;

  const tr = treaties.data;
  html += `<div class="online-card"><h3>🤝 Diplomacia entre jogadores</h3>
    <label class="field-label">ID do outro jogador</label>
    <input class="online-input" id="soc-treaty-target" type="number">
    <label class="field-label">Tipo</label><select class="online-input" id="soc-treaty-type">
      ${Object.entries(tr.types || {}).map(([k, v]) =>
        `<option value="${k}">${esc(v)}</option>`).join('')}</select>
    <label class="field-label">Duração (dias)</label>
    <input class="online-input" id="soc-treaty-days" type="number" value="30">
    <div class="online-row"><button class="act-btn primary" id="soc-treaty-create">Propor tratado</button></div>
    ${(tr.treaties || []).length ? `<ul>${tr.treaties.map((t) => `<li>
      ${esc(t.typeLabel)} · ${t.durationDays} dias · <b>${esc(t.status)}</b><br>
      <span class="online-note">${esc(t.effectNote)}</span>
      <div class="online-row">
      ${t.status === 'proposed' && t.counterpartyId === onlineClient.session.user.id
        ? `<button class="act-btn primary" data-soc-treaty-accept="${t.id}">Aceitar</button>
           <button class="act-btn" data-soc-treaty-decline="${t.id}">Recusar</button>` : ''}
      ${t.status === 'active'
        ? `<button class="act-btn" data-soc-treaty-end="${t.id}">Encerrar</button>` : ''}
      </div></li>`).join('')}</ul>` : '<p>Nenhum tratado ainda.</p>'}
    <div class="section-title">🏆 Influência diplomática</div>
    <p class="online-note">${esc(influence.data.formula || '')}</p>
    ${(influence.data.ranking || []).length
      ? `<ul>${influence.data.ranking.slice(0, 10).map((r, i) =>
        `<li>${i + 1}. <b>${esc(r.displayName)}</b> · influência ${r.influence}
         · tratados ${r.treaties} · reputação ${r.reputation}</li>`).join('')}</ul>`
      : '<p>Sem jogadores no ranking ainda.</p>'}</div>`;

  // Projetos, eventos globais, competições
  html += `<div class="online-card"><h3>🏗️ Projetos internacionais coletivos</h3>
    ${(projects.data.projects || []).length ? `<ul>${projects.data.projects.map((pr) => `<li>
      <b>${esc(pr.title)}</b> · ${esc(pr.kindLabel)} · ${pr.progressPct}% (etapa ${pr.stage}/${pr.stages})<br>
      🪙 ${fmt(pr.raisedCoins)}/${fmt(pr.goalCoins)}${pr.goalQty ? ` · recurso ${fmt(pr.raisedQty)}/${fmt(pr.goalQty)}` : ''}
      ${pr.rewardTitle ? `· título: ${esc(pr.rewardTitle)}` : ''}<br>
      <span class="online-note">${esc(pr.refundNote)}</span>
      <div class="online-row"><button class="act-btn primary" data-soc-project-contribute="${pr.id}">Contribuir 🪙 100</button></div>
      </li>`).join('')}</ul>` : '<p>Nenhum projeto aberto.</p>'}
    <div class="section-title">Criar projeto</div>
    <label class="field-label">Título</label><input class="online-input" id="soc-proj-title" maxlength="80">
    <label class="field-label">Meta (moedas)</label><input class="online-input" id="soc-proj-goal" type="number" value="5000">
    <div class="online-row"><button class="act-btn" id="soc-proj-create">Criar projeto</button></div></div>`;

  html += `<div class="online-card"><h3>🌍 Eventos globais compartilhados</h3>
    ${(globalEvents.data.events || []).filter((e) => e.status === 'open').map((e) => `
      <p><b>${esc(e.title)}</b> · ${esc(e.kindLabel)} · ${e.progressPct}%<br>
      ${esc(e.description)}<br>🪙 ${fmt(e.raisedCoins)}/${fmt(e.goalCoins)} ·
      ${e.contributors}/${e.goalContributors} contribuintes<br>
      <span class="online-note">${esc(e.note)}</span></p>
      <div class="online-row"><button class="act-btn primary" data-soc-global-contribute="${e.id}">Contribuir 🪙 100 (opcional)</button></div>`).join('')
      || '<p>Nenhum evento global aberto.</p>'}</div>`;

  const comp = competitions.data;
  html += `<div class="online-card"><h3>🏆 Competições internacionais</h3>
    <p class="online-note">${esc(comp.normalization || '')}</p>
    ${(comp.competitions || []).map((c) => `<p><b>${esc(c.categoryLabel)}</b> ·
      ${esc(c.status)} · termina ${new Date(c.endsAt).toLocaleDateString('pt-BR')}
      ${c.mine ? `· seus pontos normalizados: <b>${c.mine.score}</b>` : ''}
      <div class="online-row">
      ${c.status === 'open' && !c.mine
        ? `<button class="act-btn primary" data-soc-comp-join="${c.id}">Participar</button>` : ''}
      ${c.status !== 'open' && c.mine && !c.mine.claimedAt
        ? `<button class="act-btn primary" data-soc-comp-claim="${c.id}">Resgatar título</button>` : ''}
      </div>
      ${c.entries.length ? `<ul>${c.entries.slice(0, 5).map((e, i) =>
        `<li>${i + 1}. ${esc(e.displayName)} · ${e.score} pts</li>`).join('')}</ul>` : ''}
      </p>`).join('')}</div>`;

  // Canais + mentoria
  html += `<div class="online-card"><h3>💬 Canais e mentoria</h3>
    ${(channels.data.channels || []).length ? `<ul>${channels.data.channels.map((c) => `<li>
      ${c.kind === 'org' ? '🏛️' : '👥'} <b>${esc(c.name)}</b> · ${c.memberCount} membros
      <div class="online-row"><button class="act-btn" data-soc-channel-open="${c.id}">Abrir conversa</button></div>
      <div id="soc-channel-${c.id}"></div></li>`).join('')}</ul>`
    : '<p>Nenhum canal ainda — entre numa organização ou crie um grupo.</p>'}
    <label class="field-label">Novo grupo</label>
    <input class="online-input" id="soc-group-name" maxlength="60">
    <div class="online-row"><button class="act-btn" id="soc-group-create">Criar grupo</button></div>
    <div class="section-title">🎓 Mentores disponíveis</div>
    <p class="online-note">${esc(mentors.data.note || '')}</p>
    ${(mentors.data.mentors || []).length ? `<ul>${mentors.data.mentors.map((mt) => `<li>
      <b>${esc(mt.displayName)}</b> · reputação ${mt.reputation} · ${mt.activeMentees}/3 mentorados
      ${mt.available ? `<div class="online-row"><button class="act-btn" data-soc-mentor-ask="${mt.userId}">Pedir mentoria</button></div>` : '· indisponível'}
      </li>`).join('')}</ul>` : '<p>Nenhum mentor disponível agora.</p>'}
    ${(mentors.data.mine || []).length ? `<ul>${mentors.data.mine.map((mm) => `<li>
      Mentoria #${mm.id} · ${esc(mm.status)}
      ${mm.status === 'requested' && mm.mentorId === onlineClient.session.user.id
        ? `<div class="online-row"><button class="act-btn primary" data-soc-mentor-accept="${mm.id}">Aceitar</button></div>` : ''}
      </li>`).join('')}</ul>` : ''}
    </div>`;

  onlineTabBody(html);
  const bind = (selector, fn) => document.querySelectorAll(selector)
    .forEach((b) => { b.onclick = () => fn(b); });
  const post = (path, payload, msg) => act(onlineClient.societyAct(path, payload), msg);

  $('soc-profile-save').onclick = () => act(onlineClient.societyUpdateProfile({
    displayName: $('soc-name').value, title: $('soc-title').value,
    bio: $('soc-bio').value, region: $('soc-region').value,
    specialization: $('soc-spec').value, mentorOptIn: $('soc-mentor').checked,
    privacy: { bio: $('soc-privacy-bio').value, stats: $('soc-privacy-stats').value },
  }), 'Perfil salvo! 👤');
  $('soc-org-create').onclick = () => post('/api/society/orgs', {
    name: $('soc-org-name').value, type: $('soc-org-type').value,
    visibility: $('soc-org-vis').value, objectives: $('soc-org-obj').value,
    rules: $('soc-org-rules').value,
  }, 'Organização criada! 🏛️');
  bind('[data-soc-org-join]', (b) => post(`/api/society/orgs/${b.dataset.socOrgJoin}/request`, {}, 'Pedido enviado!'));
  bind('[data-soc-org-leave]', (b) => { if (confirm('Sair desta organização?')) post(`/api/society/orgs/${b.dataset.socOrgLeave}/leave`, {}, 'Você saiu.'); });
  bind('[data-soc-org-invite-accept]', (b) => post(`/api/society/orgs/requests/${b.dataset.socOrgInviteAccept}/accept`, {}, 'Bem-vindo à organização!'));
  bind('[data-soc-org-invite-decline]', (b) => post(`/api/society/orgs/requests/${b.dataset.socOrgInviteDecline}/decline`, {}, 'Convite recusado.'));
  bind('[data-soc-org-proposals]', async (b) => {
    const orgId = b.dataset.socOrgProposals;
    const r = await onlineClient.api(`/api/society/orgs/${orgId}/proposals`);
    const box = $(`soc-proposals-${orgId}`);
    if (!box) return;
    if (!r.ok) { box.innerHTML = `<p class="online-error">${esc(r.error)}</p>`; return; }
    box.innerHTML = r.data.proposals.length
      ? `<ul>${r.data.proposals.map((pr) => `<li><b>${esc(pr.title)}</b> · ${esc(pr.kind)}
        · ${esc(pr.status)} · votos ${esc(JSON.stringify(pr.tally))}
        ${pr.result ? `<br><span class="online-note">${esc(pr.result.outcome)}</span>` : ''}
        ${pr.status === 'open' ? `<div class="online-row">
          <button class="act-btn" data-soc-vote-sim="${pr.id}">Votar sim</button>
          <button class="act-btn" data-soc-vote-nao="${pr.id}">Votar não</button>
          <button class="act-btn" data-soc-proposal-close="${pr.id}">Encerrar</button></div>` : ''}
        </li>`).join('')}</ul>`
      : '<p class="online-note">Nenhuma proposta ainda.</p>';
    box.querySelectorAll('[data-soc-vote-sim]').forEach((x) => {
      x.onclick = () => post(`/api/society/proposals/${x.dataset.socVoteSim}/vote`, { vote: 'sim' }, 'Voto registrado!');
    });
    box.querySelectorAll('[data-soc-vote-nao]').forEach((x) => {
      x.onclick = () => post(`/api/society/proposals/${x.dataset.socVoteNao}/vote`, { vote: 'nao' }, 'Voto registrado!');
    });
    box.querySelectorAll('[data-soc-proposal-close]').forEach((x) => {
      x.onclick = () => post(`/api/society/proposals/${x.dataset.socProposalClose}/close`, {}, 'Votação encerrada.');
    });
  });
  const propCreate = $('soc-prop-create');
  if (propCreate && myOrgs.length) {
    propCreate.onclick = () => post(`/api/society/orgs/${myOrgs[0].id}/proposals`, {
      kind: $('soc-prop-kind').value, title: $('soc-prop-title').value,
      quorumPct: 50, days: 3,
      payload: $('soc-prop-kind').value === 'projeto'
        ? { projectTitle: $('soc-prop-title').value, goalCoins: 5000, days: 30 } : {},
    }, 'Proposta criada! 🗳️');
  }
  $('soc-mkt-create').onclick = async () => {
    await onlineSyncNow();
    post('/api/society/market/orders', {
      side: $('soc-mkt-side').value, resource: $('soc-mkt-resource').value,
      qty: Number($('soc-mkt-qty').value), unitPrice: Number($('soc-mkt-price').value),
    }, 'Ordem publicada! 🌍');
  };
  bind('[data-soc-order-accept]', async (b) => {
    await onlineSyncNow();
    post(`/api/society/market/orders/${b.dataset.socOrderAccept}/accept`, {}, 'Negociação concluída! Baixe a cidade da nuvem.');
  });
  bind('[data-soc-order-cancel]', (b) => post(`/api/society/market/orders/${b.dataset.socOrderCancel}/cancel`, {}, 'Ordem cancelada, escrow devolvido.'));
  bind('[data-soc-order-counter]', (b) => {
    const price = Number(prompt('Preço por unidade da contraoferta (moedas):'));
    if (!(price > 0)) return;
    post(`/api/society/market/orders/${b.dataset.socOrderCounter}/counter`,
      { unitPrice: price }, 'Contraoferta enviada!');
  });
  bind('[data-soc-counter-accept]', async (b) => {
    await onlineSyncNow();
    post(`/api/society/market/counteroffers/${b.dataset.socCounterAccept}/accept`, {}, 'Contraoferta aceita e executada!');
  });
  bind('[data-soc-counter-decline]', (b) => post(`/api/society/market/counteroffers/${b.dataset.socCounterDecline}/decline`, {}, 'Contraoferta recusada.'));
  bind('[data-soc-tx-rate]', (b) => post(`/api/society/market/tx/${b.dataset.socTxRate}/rate`,
    { stars: 5, comment: 'Boa negociação' }, 'Avaliação registrada! ⭐'));
  bind('[data-soc-tx-dispute]', (b) => {
    const reason = prompt('Motivo da disputa (a moderação analisa as evidências):');
    if (!reason) return;
    post(`/api/society/market/tx/${b.dataset.socTxDispute}/dispute`, { reason }, 'Disputa aberta para moderação.');
  });
  $('soc-contract-create').onclick = () => post('/api/society/contracts', {
    counterpartyId: Number($('soc-contract-target').value),
    resource: $('soc-contract-resource').value,
    qty: Number($('soc-contract-qty').value),
    totalPrice: Number($('soc-contract-price').value),
    stages: Number($('soc-contract-stages').value), penaltyPct: 10, deadlineDays: 7,
  }, 'Contrato proposto! 📜');
  bind('[data-soc-contract-accept]', async (b) => {
    await onlineSyncNow();
    post(`/api/society/contracts/${b.dataset.socContractAccept}/accept`, {}, 'Contrato ativo com escrow!');
  });
  bind('[data-soc-contract-deliver]', async (b) => {
    await onlineSyncNow();
    post(`/api/society/contracts/${b.dataset.socContractDeliver}/deliver`, {}, 'Etapa entregue!');
  });
  bind('[data-soc-contract-break]', (b) => {
    if (confirm('Quebrar o contrato? Há multa pré-acordada e perda de reputação.')) {
      post(`/api/society/contracts/${b.dataset.socContractBreak}/break`, {}, 'Contrato quebrado.');
    }
  });
  $('soc-inv-create').onclick = () => post('/api/society/investments', {
    investeeId: Number($('soc-inv-target').value),
    amount: Number($('soc-inv-amount').value), termDays: 7,
  }, 'Investimento proposto (sem garantia).');
  bind('[data-soc-inv-accept]', async (b) => {
    await onlineSyncNow();
    post(`/api/society/investments/${b.dataset.socInvAccept}/accept`, {}, 'Investimento recebido!');
  });
  bind('[data-soc-inv-settle]', (b) => post(`/api/society/investments/${b.dataset.socInvSettle}/settle`, {}, 'Investimento liquidado.'));
  $('soc-treaty-create').onclick = () => post('/api/society/treaties', {
    counterpartyId: Number($('soc-treaty-target').value),
    type: $('soc-treaty-type').value,
    durationDays: Number($('soc-treaty-days').value),
  }, 'Tratado proposto! 🤝');
  bind('[data-soc-treaty-accept]', (b) => post(`/api/society/treaties/${b.dataset.socTreatyAccept}/accept`, {}, 'Tratado vigente!'));
  bind('[data-soc-treaty-decline]', (b) => post(`/api/society/treaties/${b.dataset.socTreatyDecline}/decline`, {}, 'Tratado recusado.'));
  bind('[data-soc-treaty-end]', (b) => post(`/api/society/treaties/${b.dataset.socTreatyEnd}/end`, {}, 'Tratado encerrado.'));
  bind('[data-soc-project-contribute]', async (b) => {
    await onlineSyncNow();
    post(`/api/society/projects/${b.dataset.socProjectContribute}/contribute`,
      { coins: 100 }, 'Contribuição registrada! 🏗️');
  });
  $('soc-proj-create').onclick = () => post('/api/society/projects', {
    kind: 'infraestrutura', title: $('soc-proj-title').value,
    goalCoins: Number($('soc-proj-goal').value), days: 30,
  }, 'Projeto criado!');
  bind('[data-soc-global-contribute]', async (b) => {
    await onlineSyncNow();
    post(`/api/society/global-events/${b.dataset.socGlobalContribute}/contribute`,
      { coins: 100 }, 'Contribuição ao evento global registrada! 🌍');
  });
  bind('[data-soc-comp-join]', async (b) => {
    await onlineSyncNow();
    post(`/api/society/competitions/${b.dataset.socCompJoin}/join`, {}, 'Você entrou na competição! 🏆');
  });
  bind('[data-soc-comp-claim]', (b) => post(`/api/society/competitions/${b.dataset.socCompClaim}/claim`, {}, 'Título resgatado!'));
  $('soc-group-create').onclick = () => post('/api/society/channels',
    { name: $('soc-group-name').value }, 'Grupo criado! 💬');
  bind('[data-soc-channel-open]', async (b) => {
    const channelId = b.dataset.socChannelOpen;
    const r = await onlineClient.api(`/api/society/channels/${channelId}/messages`);
    const box = $(`soc-channel-${channelId}`);
    if (!box) return;
    if (!r.ok) { box.innerHTML = `<p class="online-error">${esc(r.error)}</p>`; return; }
    box.innerHTML = `${r.data.messages.length
      ? `<ul>${r.data.messages.map((mm) => `<li>${mm.kind === 'announcement' ? '📣 ' : ''}<b>${esc(mm.senderName || 'Jogador')}</b>: ${esc(mm.body)}</li>`).join('')}</ul>`
      : '<p class="online-note">Nenhuma mensagem ainda.</p>'}
      <input class="online-input" id="soc-channel-input-${channelId}" maxlength="500" placeholder="Mensagem">
      <div class="online-row"><button class="act-btn primary" id="soc-channel-send-${channelId}">Enviar</button></div>`;
    $(`soc-channel-send-${channelId}`).onclick = () => post(
      `/api/society/channels/${channelId}/messages`,
      { body: $(`soc-channel-input-${channelId}`).value }, 'Mensagem enviada!');
  });
  bind('[data-soc-mentor-ask]', (b) => post('/api/society/mentorships',
    { mentorId: Number(b.dataset.socMentorAsk) }, 'Pedido de mentoria enviado! 🎓'));
  bind('[data-soc-mentor-accept]', (b) => post(`/api/society/mentorships/${b.dataset.socMentorAccept}/accept`, {}, 'Mentoria ativa!'));
}

// ---------- Fase 12: geopolítica ----------
// Conflitos são abstratos (embargos, sanções, pressão): sem combate e
// ninguém perde a cidade. Civilizações simuladas são rotuladas como
// simuladas. O servidor decide tudo; aqui só lemos o overview e pedimos
// ações, escapando todo texto vindo do servidor.
function geoNum(v, fallback = 0) {
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
}
function geoPct(v) {
  const n = geoNum(v);
  return `${Number.isInteger(n) ? n : n.toFixed(1)}%`;
}
function geoDate(v) {
  if (v === null || v === undefined || v === '') return '';
  let ms = typeof v === 'number' ? v : Date.parse(v);
  if (!Number.isFinite(ms)) return String(v);
  if (ms > 0 && ms < 1e12) ms *= 1000; // segundos -> ms
  return new Date(ms).toLocaleString('pt-BR');
}
function geoText(v) {
  if (v === null || v === undefined) return '';
  if (typeof v === 'object') {
    return String(v.outcome || v.label || v.title || v.name || v.status
      || JSON.stringify(v));
  }
  return String(v);
}
function geoIsOpen(status) {
  const s = String(status || '').toLowerCase();
  return !['closed', 'encerrado', 'encerrada', 'resolved', 'resolvido',
    'resolvida', 'rejected', 'recusado', 'recusada', 'cancelled', 'canceled',
    'cancelado', 'cancelada', 'expired', 'expirado', 'expirada', 'ended',
    'finished', 'concluido', 'concluída', 'concluida', 'withdrawn', 'left',
    'saiu', 'aceito', 'accepted'].includes(s);
}
function geoIsMine(type, id, myId) {
  if (id === null || id === undefined || myId === null || myId === undefined) return false;
  const t = String(type || '').toLowerCase();
  if (t.includes('civ') || t.includes('simul')) return false;
  return String(id) === String(myId);
}
const GEO_PALETTE = ['#2f9e6e', '#3a7bd5', '#e08a2e', '#9b59c9', '#d9536a',
  '#2aa7a0', '#7a9e2f', '#c96a2e', '#5b6ee1', '#b03a7a', '#4d908e', '#8a6d3b'];
function geoColor(key) {
  const s = String(key ?? 'sem-dono');
  let h = 0;
  for (let i = 0; i < s.length; i++) h = ((h * 31) + s.charCodeAt(i)) >>> 0;
  return GEO_PALETTE[h % GEO_PALETTE.length];
}
// Lista genérica p/ inteligência (alertas/previsões/rotas podem vir como
// texto ou objeto): mostra os campos conhecidos, sempre escapados.
function geoGenericItems(items) {
  const arr = Array.isArray(items) ? items : [];
  if (!arr.length) return '<p class="online-note">Nada por aqui agora.</p>';
  return `<ul>${arr.map((item) => {
    if (!item || typeof item !== 'object') return `<li>${onlineEsc(geoText(item))}</li>`;
    const title = item.title || item.name || item.label || item.route || '';
    const detail = item.detail || item.description || item.note || item.status || '';
    const extra = item.uncertainty || item.confidence || '';
    return `<li>${title ? `<b>${onlineEsc(title)}</b>` : ''}`
      + `${detail ? `${title ? ' — ' : ''}${onlineEsc(detail)}` : ''}`
      + `${extra ? `<br><span class="online-note">Incerteza: ${onlineEsc(extra)}</span>` : ''}</li>`;
  }).join('')}</ul>`;
}

async function onlineRenderGeopolitics() {
  const esc = onlineEsc;
  let r;
  try {
    r = await onlineClient.geoOverview();
  } catch {
    r = { ok: false, offline: true, status: 0, error: 'Servidor indisponível.' };
  }
  if (!r.ok || !r.data || !r.data.me) {
    // Offline, sem login ou servidor antigo (sem a Fase 12): mensagem
    // clara, sem quebrar as outras abas nem inventar dados.
    let msg;
    if (r.offline || r.status === 0) {
      msg = '🔴 Servidor indisponível agora. A geopolítica precisa do servidor; '
        + 'o jogo offline e as outras áreas continuam normalmente.';
    } else if (r.status === 401 || r.status === 403) {
      msg = '🔑 Você precisa estar conectado (pode ser como convidado) para ver '
        + 'a geopolítica. Abra a aba 👤 Conta, entre e volte aqui.';
    } else if (r.status === 404) {
      msg = '🧭 Este servidor ainda não tem a geopolítica (Fase 12). '
        + 'Nada foi inventado aqui: quando o servidor atualizar, esta aba passa a funcionar.';
    } else {
      msg = `🧭 Não consegui carregar a geopolítica: ${r.error || 'erro desconhecido'}. `
        + 'As outras abas continuam funcionando.';
    }
    onlineTabBody(`<div class="online-card"><h3>🧭 Geopolítica</h3>
      <p>${esc(msg)}</p>
      <div class="online-row">
        <button class="act-btn primary" id="geo-retry">Tentar de novo</button>
        <button class="act-btn" id="geo-go-account">👤 Ir para a conta</button>
      </div></div>`);
    $('geo-retry').onclick = () => onlineRender();
    $('geo-go-account').onclick = () => { onlineTab = 'conta'; onlineRender(); };
    return;
  }

  try {
    const d = r.data;
    const me = d.me || {};
    const arr = (v) => (Array.isArray(v) ? v : []);
    const territories = arr(d.territories);
    const disputes = arr(d.disputes);
    const conflicts = arr(d.conflicts);
    const pacts = arr(d.pacts);
    const resolutions = arr(d.assembly && d.assembly.resolutions);
    const crises = arr(d.crises);
    const techRace = arr(d.techRace);
    const ranking = arr(d.influenceRanking);
    const history = arr(d.history);
    const appeals = arr(d.appeals);
    const intel = (d.intelligence && typeof d.intelligence === 'object') ? d.intelligence : {};
    const limits = (d.limits && typeof d.limits === 'object') ? d.limits : {};
    const myId = onlineClient.session.user ? onlineClient.session.user.id : null;
    const simLabel = (simulated) => (simulated ? ' 🤖 (civilização simulada)' : '');
    // Tipo "jogador"/"civilização" na língua do servidor: reaproveita o
    // `type` que ele mesmo devolveu no ranking/corrida tecnológica.
    const playerType = (ranking.find((x) => x && !x.simulated)
      || techRace.find((x) => x && !x.simulated) || {}).type || 'player';
    const civByKey = new Map();
    for (const entry of [...ranking, ...techRace]) {
      if (entry && entry.simulated && entry.id !== undefined) {
        civByKey.set(String(entry.id), entry);
      }
    }
    const civs = [...civByKey.values()];
    const civOptions = `<option value="">— escolher civilização simulada 🤖 —</option>`
      + civs.map((c, i) => `<option value="${i}">${esc(c.name)} 🤖 (simulada)</option>`).join('');

    // Cabeçalho honesto + resumo do meu império primeiro.
    const influence = (me.influence && typeof me.influence === 'object') ? me.influence : {};
    const factors = influence.factors;
    const factorItems = Array.isArray(factors)
      ? factors.map((f) => (f && typeof f === 'object'
        ? `${esc(f.label || f.name || f.factor || '')}: <b>${esc(geoText(f.value ?? f.points ?? f.score ?? ''))}</b>`
        : esc(geoText(f))))
      : (factors && typeof factors === 'object'
        ? Object.entries(factors).map(([k, v]) => `${esc(k)}: <b>${esc(geoText(v))}</b>`)
        : []);
    const policies = Array.isArray(d.policies)
      ? d.policies.map((p) => [p.id ?? p.value, p.label ?? p.name ?? p.id])
      : Object.entries(d.policies || {});
    const cooldownMs = me.policyCooldownUntil
      ? (typeof me.policyCooldownUntil === 'number'
        ? (me.policyCooldownUntil < 1e12 ? me.policyCooldownUntil * 1000 : me.policyCooldownUntil)
        : Date.parse(me.policyCooldownUntil))
      : 0;
    const onCooldown = Number.isFinite(cooldownMs) && cooldownMs > Date.now();
    const formula = (d.influenceFormula && typeof d.influenceFormula === 'object')
      ? d.influenceFormula : {};
    const weights = formula.weights && typeof formula.weights === 'object'
      ? Object.entries(formula.weights).map(([k, v]) => `${esc(k)} ×${esc(geoText(v))}`).join(' · ')
      : '';

    let html = `<div class="online-card"><h3>🧭 Geopolítica</h3>
      <p>Conflitos aqui são <b>abstratos</b> (embargos, sanções, pressão diplomática):
      <b>sem combate</b> e <b>ninguém perde a cidade</b>. Civilizações marcadas com 🤖
      são <b>simuladas pelo servidor</b> — não são jogadores de verdade.</p>
      ${d.honestyNote ? `<p class="online-note">${esc(d.honestyNote)}</p>` : ''}
      </div>`;

    html += `<div class="online-card"><h3>👑 Meu império</h3>
      <p>🌐 Influência: <b>${fmt(geoNum(influence.score))}</b>
      ${factorItems.length ? `<br><span class="online-note">Fatores: ${factorItems.join(' · ')}</span>` : ''}
      <br>🛡️ Proteção: <b>${geoPct(me.protectionPct)}</b> · preparo: <b>${esc(geoText(me.preparedness ?? '—'))}</b>
      <br>📉 Impacto de exportação sofrido: <b>${geoPct(me.exportImpactPct)}</b>
      <br>🛡️ Defesa Nv. ${esc(geoText(me.defenseLevel ?? 0))} · 🚓 Segurança Nv. ${esc(geoText(me.securityLevel ?? 0))}
      · 🔬 Tecnologia Nv. ${esc(geoText(me.techLevel ?? 0))} (${fmt(geoNum(me.techPoints))} pts · ${fmt(geoNum(me.patents))} patentes)</p>
      ${me.excessDefenseNote ? `<p class="online-note">⚠️ ${esc(me.excessDefenseNote)}</p>` : ''}
      <div class="section-title">🧭 Política externa</div>
      <p class="online-note">Atual: <b>${esc(me.policyLabel || me.foreignPolicy || '—')}</b>
      ${onCooldown ? `· troca liberada em ${esc(geoDate(me.policyCooldownUntil))}` : ''}</p>
      <label class="field-label" for="geo-policy">Nova política</label>
      <select class="online-input" id="geo-policy">
        ${policies.map(([id, label]) =>
          `<option value="${esc(id)}" ${String(id) === String(me.foreignPolicy) ? 'selected' : ''}>${esc(label)}</option>`).join('')}
      </select>
      <div class="online-row"><button class="act-btn primary" id="geo-policy-apply" ${onCooldown ? 'disabled' : ''}>
        ${onCooldown ? '⏳ Em cooldown' : 'Aplicar política'}</button></div>
      <label class="online-check"><input type="checkbox" id="geo-influence-optin" ${me.influenceOptIn ? 'checked' : ''}>
        Aparecer no ranking de influência</label>
      <div class="section-title">💰 Investir (moedas da cidade sincronizada)</div>
      <p class="online-note">🛡️ <b>Defesa</b> aumenta a proteção contra pressão externa, mas
      <b>defesa excessiva afeta a qualidade de vida</b> da população.
      🚓 <b>Segurança</b> reduz riscos internos. 🔬 <b>Tecnologia</b> gera pontos e
      patentes para a corrida tecnológica. Sua cidade é sincronizada antes de investir.</p>
      <label class="field-label" for="geo-invest-coins">Valor (moedas)</label>
      <input class="online-input" id="geo-invest-coins" type="number" min="1" value="1000">
      <div class="online-row">
        <button class="act-btn" data-geo-invest="defesa">🛡️ Defesa</button>
        <button class="act-btn" data-geo-invest="seguranca">🚓 Segurança</button>
        <button class="act-btn" data-geo-invest="tecnologia">🔬 Tecnologia</button>
      </div>
      <div class="section-title">🏆 Ranking de influência</div>
      ${formula.note ? `<p class="online-note">${esc(formula.note)}</p>` : ''}
      ${weights ? `<p class="online-note">Pesos da fórmula: ${weights}</p>` : ''}
      ${ranking.length ? `<ul>${ranking.slice(0, 15).map((row, i) =>
        `<li>${i + 1}. <b>${esc(row.name)}</b>${simLabel(row.simulated)} · influência ${fmt(geoNum(row.score))}</li>`).join('')}</ul>`
        : '<p>Ninguém no ranking ainda (o ranking é opt-in).</p>'}
      </div>`;

    // Mapa político estilizado (SVG responsivo) + territórios.
    const geoPretty = (v) => String(v || '').replace(/[_-]+/g, ' ')
      .replace(/^./, (c) => c.toUpperCase());
    const topClaim = (t) => arr(t.claims).slice()
      .sort((a, b) => geoNum(b.sharePct) - geoNum(a.sharePct))[0] || null;
    const xs = territories.map((t) => geoNum(t.x));
    const ys = territories.map((t) => geoNum(t.y));
    const normalize = (values, size) => {
      const min = Math.min(...values); const max = Math.max(...values);
      const direct = min >= 0 && max <= 100;
      return (v) => {
        const base = direct ? geoNum(v) / 100
          : (max > min ? (geoNum(v) - min) / (max - min) : 0.5);
        return 6 + base * (size - 12);
      };
    };
    let mapHtml = '<p class="online-note">Nenhum território no mapa ainda.</p>';
    let legendHtml = '';
    if (territories.length) {
      const px = normalize(xs, 100);
      const py = normalize(ys, 62);
      const legend = new Map();
      const circles = territories.map((t) => {
        const top = topClaim(t);
        const color = top ? geoColor(`${top.claimantType}:${top.claimantId}`) : '#b8c6d4';
        const owner = top ? (top.claimantName || 'Sem nome') : 'Sem detentor';
        if (!legend.has(owner)) legend.set(owner, color);
        const mine = geoNum(t.mySharePct) > 0;
        return `<g><title>${esc(t.name)} — maior detentor: ${esc(owner)}`
          + `${top ? ` (${geoPct(top.sharePct)})` : ''}${mine ? ` · sua parte ${geoPct(t.mySharePct)}` : ''}</title>`
          + `<circle cx="${px(t.x).toFixed(1)}" cy="${py(t.y).toFixed(1)}" r="4.6" fill="${color}"`
          + ` stroke="${mine ? '#ffb03a' : '#ffffff'}" stroke-width="${mine ? 1.6 : 0.8}"/>`
          + `<text x="${px(t.x).toFixed(1)}" y="${(py(t.y) + 8.4).toFixed(1)}" text-anchor="middle"`
          + ` font-size="2.9" fill="#345">${esc(String(t.name || '').slice(0, 18))}</text></g>`;
      }).join('');
      mapHtml = `<svg viewBox="0 0 100 62" role="img" aria-label="Mapa político estilizado"
        style="width:100%;height:auto;display:block;background:#eaf3fb;border-radius:12px">${circles}</svg>`;
      legendHtml = `<p class="online-note">Cor = maior detentor · contorno laranja = você tem parte · `
        + `${[...legend.entries()].map(([name, color]) =>
          `<span style="color:${color}">●</span> ${esc(name)}`).join(' · ')}</p>`;
    }
    html += `<div class="online-card"><h3>🗺️ Mapa político</h3>
      ${mapHtml}${legendHtml}
      ${territories.length ? `<ul>${territories.map((t, i) => `<li>
        <b>${esc(t.name)}</b>${t.region ? ` · ${esc(t.region)}` : ''}
        ${t.geography ? `<br><span class="online-note">${esc(t.geography)}</span>` : ''}
        <br>${t.resource ? `⛏️ ${esc(geoPretty(t.resource))}` : ''}${t.route ? ` · 🛣️ ${esc(geoPretty(t.route))}` : ''}
        ${t.bloc ? ` · 🤝 bloco ${esc(geoPretty(t.bloc))}` : ''}
        ${typeof t.center === 'string' && t.center ? ` · 📍 ${esc(t.center)}` : ''}
        <br>Sua parte: <b>${geoPct(t.mySharePct)}</b>
        ${arr(t.claims).length ? `<br><span class="online-note">Detentores: ${arr(t.claims)
          .map((c) => `${esc(c.claimantName)} ${geoPct(c.sharePct)}`).join(' · ')}</span>`
          : '<br><span class="online-note">Sem detentores ainda.</span>'}
        <label class="field-label" for="geo-claim-share-${i}">Reivindicar parte (%)</label>
        <input class="online-input" id="geo-claim-share-${i}" type="number" min="1" max="100" value="10">
        <div class="online-row"><button class="act-btn" data-geo-claim="${i}">🧭 Reivindicar</button></div>
        </li>`).join('')}</ul>` : ''}
      </div>`;

    // Disputas territoriais.
    html += `<div class="online-card"><h3>⚖️ Disputas territoriais</h3>
      ${disputes.length ? `<ul>${disputes.map((disp, i) => {
        const iAmClaimant = geoIsMine(disp.claimantType, disp.claimantId, myId);
        const iAmRespondent = geoIsMine(disp.respondentType, disp.respondentId, myId);
        const party = iAmClaimant || iAmRespondent;
        const open = geoIsOpen(disp.status);
        return `<li><b>${esc(disp.territoryName || 'Território')}</b> · ${esc(disp.kind || 'disputa')}
          · <b>${esc(disp.status || '')}</b><br>
          ${esc(disp.claimantName || '—')} × ${esc(disp.respondentName || '—')}
          ${disp.proposedShare !== undefined && disp.proposedShare !== null
            ? ` · proposta ${geoPct(disp.proposedShare)}` : ''}
          ${disp.resolution ? `<br><span class="online-note">Resolução: ${esc(geoText(disp.resolution))}</span>` : ''}
          ${open ? `<label class="field-label" for="geo-dispute-share-${i}">Parte (%) p/ negociar</label>
          <input class="online-input" id="geo-dispute-share-${i}" type="number" min="1" max="100" value="50">
          <div class="online-row">
            ${party ? `<button class="act-btn" data-geo-dispute="negociar:${i}">🤝 Negociar</button>` : ''}
            ${iAmRespondent ? `<button class="act-btn primary" data-geo-dispute="aceitar:${i}">✅ Aceitar</button>
            <button class="act-btn" data-geo-dispute="recusar:${i}">❌ Recusar</button>` : ''}
            ${party ? `<button class="act-btn" data-geo-dispute="compartilhar:${i}">🧩 Compartilhar</button>` : ''}
            ${!party ? `<button class="act-btn" data-geo-dispute="mediar:${i}">🕊️ Mediar</button>
            <button class="act-btn" data-geo-dispute="arbitrar:${i}">⚖️ Arbitrar</button>` : ''}
          </div>` : ''}
          </li>`;
      }).join('')}</ul>` : '<p>Nenhuma disputa aberta. Reivindicar um território disputado pode abrir uma.</p>'}
      </div>`;

    // Conflitos abstratos.
    html += `<div class="online-card"><h3>💢 Conflitos (abstratos)</h3>
      <p class="online-note">Embargos, sanções e pressão — sem combate, sem destruir cidades.
      Limites do servidor: até <b>${esc(geoText(limits.maxActiveConflicts ?? '—'))}</b> conflitos ativos,
      impacto coordenado com teto de <b>${geoPct(limits.coordinatedImpactCapPct)}</b> e
      cooldown de <b>${esc(geoText(limits.conflictCooldownDays ?? '—'))} dia(s)</b> entre conflitos.</p>
      ${conflicts.length ? `<ul>${conflicts.map((c, i) => {
        const party = geoIsMine(null, c.initiatorId, myId)
          || geoIsMine(c.targetType, c.targetId, myId);
        const open = geoIsOpen(c.status);
        return `<li><b>${esc(c.kindLabel || 'Conflito')}</b> · intensidade ${esc(geoText(c.intensity ?? '—'))}
          · <b>${esc(c.status || '')}</b><br>
          ${esc(c.initiatorName || '—')} → ${esc(c.targetName || '—')}
          ${c.reason ? `<br><span class="online-note">Motivo: ${esc(c.reason)}</span>` : ''}
          <br>Impacto de exportação: <b>${geoPct(c.exportImpactPct)}</b>
          ${c.endsAt ? ` · termina em ${esc(geoDate(c.endsAt))}` : ''}
          ${open ? `<div class="online-row">
            ${party ? `<button class="act-btn primary" data-geo-conflict="cessar:${i}">🕊️ Cessar</button>
            <button class="act-btn" data-geo-conflict="negociar:${i}">🤝 Negociar</button>` : ''}
            ${!party ? `<button class="act-btn" data-geo-conflict="mediar:${i}">🕊️ Mediar</button>` : ''}
          </div>` : ''}
          </li>`;
      }).join('')}</ul>` : '<p>Nenhum conflito registrado.</p>'}
      <div class="section-title">Iniciar conflito abstrato</div>
      <label class="field-label" for="geo-conflict-civ">Alvo: civilização simulada</label>
      <select class="online-input" id="geo-conflict-civ">${civOptions}</select>
      <label class="field-label" for="geo-conflict-player">…ou ID do jogador alvo (veja em Amigos/busca)</label>
      <input class="online-input" id="geo-conflict-player" type="number" placeholder="ID do jogador">
      <label class="field-label" for="geo-conflict-kind">Tipo</label>
      <select class="online-input" id="geo-conflict-kind">
        <option value="tensao">🧭 Tensão diplomática</option>
        <option value="embargo">🚫 Embargo comercial</option>
        <option value="sancao">📉 Sanção econômica</option>
        <option value="bloqueio">🛣️ Bloqueio de rotas (gestão)</option>
        <option value="pressao">📣 Pressão internacional</option>
      </select>
      <label class="field-label" for="geo-conflict-intensity">Intensidade</label>
      <select class="online-input" id="geo-conflict-intensity">
        <option value="1">1 — leve</option><option value="2">2 — média</option>
        <option value="3">3 — forte</option>
      </select>
      <label class="field-label" for="geo-conflict-reason">Motivo (público)</label>
      <input class="online-input" id="geo-conflict-reason" maxlength="200">
      <div class="online-row"><button class="act-btn danger" id="geo-conflict-create">Iniciar conflito</button></div>
      </div>`;

    // Pactos.
    html += `<div class="online-card"><h3>🤝 Pactos</h3>
      ${pacts.length ? `<ul>${pacts.map((p, i) => {
        const iAmProposer = geoIsMine(null, p.proposerId, myId);
        const iAmCounterparty = geoIsMine(p.counterpartyType, p.counterpartyId, myId);
        const open = geoIsOpen(p.status);
        return `<li><b>${esc(p.kindLabel || 'Pacto')}</b> · <b>${esc(p.status || '')}</b>
          · ${esc(geoText(p.durationDays ?? '—'))} dias<br>
          Com: <b>${esc(p.counterpartyName || '—')}</b>${iAmProposer ? ' (proposto por você)' : ''}
          ${p.endsAt ? ` · termina em ${esc(geoDate(p.endsAt))}` : ''}
          ${open ? `<div class="online-row">
            ${iAmCounterparty ? `<button class="act-btn primary" data-geo-pact="aceitar:${i}">✅ Aceitar</button>
            <button class="act-btn" data-geo-pact="recusar:${i}">❌ Recusar</button>` : ''}
            ${iAmProposer || iAmCounterparty
              ? `<button class="act-btn" data-geo-pact="sair:${i}">🚪 Sair do pacto</button>` : ''}
          </div>` : ''}
          </li>`;
      }).join('')}</ul>` : '<p>Nenhum pacto ainda.</p>'}
      <div class="section-title">Propor pacto</div>
      <label class="field-label" for="geo-pact-civ">Contraparte: civilização simulada</label>
      <select class="online-input" id="geo-pact-civ">${civOptions}</select>
      <label class="field-label" for="geo-pact-player">…ou ID do jogador (veja em Amigos/busca)</label>
      <input class="online-input" id="geo-pact-player" type="number" placeholder="ID do jogador">
      <label class="field-label" for="geo-pact-kind">Tipo</label>
      <select class="online-input" id="geo-pact-kind">
        <option value="defesa">🛡️ Defesa (proteção)</option>
        <option value="comercio">🏪 Comércio</option>
        <option value="ciencia">🔬 Ciência</option>
        <option value="infraestrutura">🏗️ Infraestrutura</option>
        <option value="ajuda">❤️ Ajuda mútua</option>
        <option value="mediacao">🕊️ Mediação</option>
      </select>
      <label class="field-label" for="geo-pact-days">Duração (dias)</label>
      <input class="online-input" id="geo-pact-days" type="number" min="1" value="30">
      <div class="online-row"><button class="act-btn primary" id="geo-pact-create">Propor pacto</button></div>
      </div>`;

    // Assembleia global.
    const stability = d.assembly ? d.assembly.stabilityIndex : null;
    html += `<div class="online-card"><h3>🏛️ Assembleia global</h3>
      <p>Índice de estabilidade global: <b>${stability === null || stability === undefined
        ? '—' : esc(geoText(stability))}</b></p>
      ${resolutions.length ? `<ul>${resolutions.map((res, i) => {
        const open = geoIsOpen(res.status);
        return `<li><b>${esc(res.title || 'Resolução')}</b> · ${esc(res.kind || '')}
          · <b>${esc(res.status || '')}</b><br>
          <span class="online-note">por ${esc(res.authorName || '—')}
          ${res.endsAt ? ` · votação até ${esc(geoDate(res.endsAt))}` : ''}
          · quórum ${geoPct(res.quorumPct)}</span>
          ${res.body ? `<br>${esc(res.body)}` : ''}
          <br>✅ Peso sim: <b>${fmt(geoNum(res.yesWeight))}</b> · ❌ peso não: <b>${fmt(geoNum(res.noWeight))}</b>
          ${res.myVote ? ` · seu voto: <b>${esc(geoText(res.myVote))}</b>` : ''}
          ${res.result ? `<br><span class="online-note">Resultado: ${esc(geoText(res.result))}</span>` : ''}
          ${open ? `<div class="online-row">
            <button class="act-btn primary" data-geo-vote="sim:${i}">✅ Votar sim</button>
            <button class="act-btn" data-geo-vote="nao:${i}">❌ Votar não</button>
            <button class="act-btn" data-geo-resolution-close="${i}">Encerrar votação</button>
          </div>` : ''}
          </li>`;
      }).join('')}</ul>` : '<p>Nenhuma resolução na assembleia ainda.</p>'}
      <div class="section-title">Nova proposta</div>
      <label class="field-label" for="geo-resolution-kind">Tipo</label>
      <select class="online-input" id="geo-resolution-kind">
        <option value="paz">🕊️ Paz e mediação</option>
        <option value="comercio">🏪 Comércio justo</option>
        <option value="ciencia">🔬 Ciência aberta</option>
        <option value="ambiente">🌿 Meio ambiente</option>
        <option value="ajuda">❤️ Ajuda humanitária</option>
        <option value="infraestrutura">🏗️ Infraestrutura global</option>
        <option value="direitos">⚖️ Direitos e qualidade de vida</option>
      </select>
      <label class="field-label" for="geo-resolution-title">Título</label>
      <input class="online-input" id="geo-resolution-title" maxlength="120">
      <label class="field-label" for="geo-resolution-body">Texto da proposta</label>
      <textarea class="online-input" id="geo-resolution-body" rows="3" maxlength="1000"></textarea>
      <div class="online-row"><button class="act-btn primary" id="geo-resolution-create">Enviar proposta</button></div>
      </div>`;

    // Crises e ajuda humanitária.
    html += `<div class="online-card"><h3>🚨 Crises e ajuda</h3>
      ${crises.length ? `<ul>${crises.map((c, i) => {
        const goal = geoNum(c.goalCoins);
        const raised = geoNum(c.raisedCoins);
        const pct = goal > 0 ? Math.min(100, Math.round((raised / goal) * 100)) : 0;
        const open = geoIsOpen(c.status);
        return `<li><b>${esc(c.title || 'Crise')}</b> · ${esc(c.kindLabel || '')}
          · <b>${esc(c.status || '')}</b><br>
          <span class="online-note">${c.region ? `${esc(c.region)} · ` : ''}gravidade ${esc(geoText(c.severity ?? '—'))}
          ${c.endsAt ? ` · até ${esc(geoDate(c.endsAt))}` : ''}</span>
          <br>🪙 ${fmt(raised)} / ${fmt(goal)} (${pct}%)
          <div style="background:#e3edf5;border-radius:8px;height:10px;margin:4px 0">
            <div style="background:#2f9e6e;border-radius:8px;height:10px;width:${pct}%"></div></div>
          ${open ? `<label class="field-label" for="geo-crisis-coins-${i}">Contribuir (moedas)</label>
          <input class="online-input" id="geo-crisis-coins-${i}" type="number" min="1" value="500">
          <div class="online-row"><button class="act-btn primary" data-geo-crisis-aid="${i}">❤️ Enviar ajuda</button></div>` : ''}
          </li>`;
      }).join('')}</ul>` : '<p>Nenhuma crise aberta agora. 🙏</p>'}
      </div>`;

    // Corrida tecnológica.
    html += `<div class="online-card"><h3>🔬 Corrida tecnológica</h3>
      ${techRace.length ? `<ul>${techRace.slice(0, 15).map((row, i) =>
        `<li>${i + 1}. <b>${esc(row.name)}</b>${simLabel(row.simulated)}
        · Nv. ${esc(geoText(row.techLevel ?? 0))} · ${fmt(geoNum(row.techPoints))} pts
        · 🏅 ${fmt(geoNum(row.patents))} patentes</li>`).join('')}</ul>`
        : '<p>Ninguém na corrida ainda — invista em tecnologia acima!</p>'}
      </div>`;

    // Inteligência estratégica (com incerteza rotulada).
    const risks = arr(intel.risks);
    html += `<div class="online-card"><h3>🕵️ Inteligência estratégica</h3>
      <p class="online-note">Leituras do servidor com <b>incerteza</b>: previsão não é garantia.</p>
      <div class="section-title">⚠️ Riscos</div>
      ${risks.length ? `<ul>${risks.map((risk) => `<li>
        <b>${esc(risk.title || 'Risco')}</b> · nível ${esc(geoText(risk.level ?? '—'))}
        ${risk.detail ? `<br>${esc(risk.detail)}` : ''}
        ${risk.uncertainty ? `<br><span class="online-note">Incerteza: ${esc(geoText(risk.uncertainty))}</span>` : ''}
        </li>`).join('')}</ul>` : '<p class="online-note">Nenhum risco destacado.</p>'}
      <div class="section-title">🔔 Alertas</div>${geoGenericItems(intel.alerts)}
      <div class="section-title">🔮 Previsões</div>${geoGenericItems(intel.forecasts)}
      <div class="section-title">🛣️ Rotas</div>${geoGenericItems(intel.routes)}
      </div>`;

    // Histórico diplomático + apelações.
    html += `<div class="online-card"><h3>📜 Histórico diplomático</h3>
      ${history.length ? `<ul>${history.slice(0, 20).map((h) => `<li>
        <b>${esc(h.title || 'Evento')}</b>${h.category ? ` · ${esc(h.category)}` : ''}
        ${h.createdAt ? `<br><span class="online-note">${esc(geoDate(h.createdAt))}</span>` : ''}
        ${h.detail ? `<br>${esc(h.detail)}` : ''}</li>`).join('')}</ul>`
        : '<p>Nenhum registro diplomático ainda.</p>'}
      <div class="section-title">⚖️ Apelações</div>
      ${appeals.length ? `<ul>${appeals.map((a) => `<li>
        <b>${esc(a.kind || 'Apelação')}</b> #${esc(geoText(a.entityId ?? '—'))}
        · <b>${esc(a.status || '')}</b>
        ${a.reason ? `<br>${esc(a.reason)}` : ''}
        ${a.resolution ? `<br><span class="online-note">Decisão: ${esc(geoText(a.resolution))}</span>` : ''}
        </li>`).join('')}</ul>` : '<p>Nenhuma apelação sua.</p>'}
      <label class="field-label" for="geo-appeal-kind">Tipo</label>
      <select class="online-input" id="geo-appeal-kind">
        <option value="conflito">💢 Conflito</option><option value="disputa">⚖️ Disputa</option>
        <option value="pacto">🤝 Pacto</option><option value="resolucao">🏛️ Resolução</option>
        <option value="outro">Outro</option>
      </select>
      <label class="field-label" for="geo-appeal-entity">ID do item (conflito/disputa/pacto/resolução)</label>
      <input class="online-input" id="geo-appeal-entity" type="number">
      <label class="field-label" for="geo-appeal-reason">Motivo da apelação</label>
      <textarea class="online-input" id="geo-appeal-reason" rows="3" maxlength="500"></textarea>
      <div class="online-row"><button class="act-btn" id="geo-appeal-create">Enviar apelação</button></div>
      </div>`;

    onlineTabBody(html);

    // ----- Ações -----
    const bind = (selector, fn) => document.querySelectorAll(selector)
      .forEach((b) => { b.onclick = () => fn(b); });
    const geoPost = async (path, payload, okMsg, opts = {}) => {
      if (opts.sync) {
        const sync = await onlineSyncNow();
        if (!sync || !sync.ok) {
          toast('Não consegui sincronizar sua cidade antes da ação — nada foi cobrado.');
          return null;
        }
      }
      const res = await onlineClient.geoAct(path, payload, opts.method || 'POST');
      toast(res.ok ? okMsg : (res.error || 'A ação foi recusada pelo servidor.'));
      if (res.ok) {
        if (opts.adopt) await liveWorldAdoptCloud();
        onlineRender();
      }
      return res;
    };
    const readCoins = (id) => {
      const value = Math.floor(Number($(id).value));
      if (!(value > 0)) { toast('Informe um valor de moedas maior que zero.'); return null; }
      return value;
    };
    const readShare = (id) => {
      const value = Number($(id).value);
      if (!(value >= 1 && value <= 100)) { toast('A parte deve ficar entre 1% e 100%.'); return null; }
      return value;
    };
    const readTarget = (civSelectId, playerInputId) => {
      const playerId = Number($(playerInputId).value);
      if (playerId > 0) return { type: playerType, id: playerId };
      const civIndex = $(civSelectId).value;
      if (civIndex !== '' && civs[Number(civIndex)]) {
        const civ = civs[Number(civIndex)];
        return { type: civ.type || 'civilization', id: civ.id };
      }
      toast('Escolha uma civilização simulada ou informe o ID do jogador.');
      return null;
    };

    $('geo-policy-apply').onclick = () => geoPost('/api/geopolitics/policy',
      { policy: $('geo-policy').value }, '🧭 Política externa aplicada!', { method: 'PUT' });
    $('geo-influence-optin').onchange = async (event) => {
      const res = await onlineClient.geoInfluenceOptIn(event.target.checked);
      toast(res.ok
        ? (event.target.checked ? 'Você aparece no ranking de influência.' : 'Você saiu do ranking de influência.')
        : (res.error || 'Não foi possível salvar.'));
      if (!res.ok) event.target.checked = !event.target.checked;
    };
    bind('[data-geo-invest]', (b) => {
      const coins = readCoins('geo-invest-coins');
      if (coins === null) return;
      const labels = { defesa: '🛡️ Investimento em defesa registrado!',
        seguranca: '🚓 Investimento em segurança registrado!',
        tecnologia: '🔬 Investimento em tecnologia registrado!' };
      geoPost('/api/geopolitics/invest', { area: b.dataset.geoInvest, coins },
        labels[b.dataset.geoInvest] || 'Investimento registrado!',
        { sync: true, adopt: true });
    });
    bind('[data-geo-claim]', (b) => {
      const territory = territories[Number(b.dataset.geoClaim)];
      const sharePct = readShare(`geo-claim-share-${b.dataset.geoClaim}`);
      if (!territory || sharePct === null) return;
      geoPost(`/api/geopolitics/territories/${encodeURIComponent(territory.id)}/claim`,
        { sharePct }, `🧭 Reivindicação de ${sharePct}% em ${territory.name} registrada!`);
    });
    bind('[data-geo-dispute]', (b) => {
      const [action, index] = b.dataset.geoDispute.split(':');
      const disp = disputes[Number(index)];
      if (!disp) return;
      const payload = { action };
      if (action === 'negociar') {
        const sharePct = readShare(`geo-dispute-share-${index}`);
        if (sharePct === null) return;
        payload.sharePct = sharePct;
      }
      const labels = { negociar: '🤝 Proposta de negociação enviada!',
        aceitar: '✅ Disputa aceita!', recusar: '❌ Proposta recusada.',
        mediar: '🕊️ Mediação registrada!', arbitrar: '⚖️ Arbitragem pedida!',
        compartilhar: '🧩 Compartilhamento proposto!' };
      geoPost(`/api/geopolitics/disputes/${encodeURIComponent(disp.id)}/action`,
        payload, labels[action] || 'Ação registrada!');
    });
    bind('[data-geo-conflict]', (b) => {
      const [action, index] = b.dataset.geoConflict.split(':');
      const conflict = conflicts[Number(index)];
      if (!conflict) return;
      if (action === 'cessar' && !confirm('Cessar este conflito abstrato?')) return;
      const labels = { cessar: '🕊️ Conflito cessado!', mediar: '🕊️ Mediação registrada!',
        negociar: '🤝 Negociação proposta!' };
      geoPost(`/api/geopolitics/conflicts/${encodeURIComponent(conflict.id)}/action`,
        { action }, labels[action] || 'Ação registrada!');
    });
    $('geo-conflict-create').onclick = () => {
      const target = readTarget('geo-conflict-civ', 'geo-conflict-player');
      if (!target) return;
      if (!confirm('Iniciar este conflito abstrato? Ele tem teto de impacto e cooldown, '
        + 'e ninguém perde a cidade.')) return;
      geoPost('/api/geopolitics/conflicts', {
        targetType: target.type, targetId: target.id,
        kind: $('geo-conflict-kind').value,
        intensity: $('geo-conflict-intensity').value,
        reason: $('geo-conflict-reason').value,
      }, '💢 Conflito abstrato iniciado.');
    };
    bind('[data-geo-pact]', (b) => {
      const [action, index] = b.dataset.geoPact.split(':');
      const pact = pacts[Number(index)];
      if (!pact) return;
      if (action === 'sair' && !confirm('Sair deste pacto?')) return;
      const labels = { aceitar: '✅ Pacto aceito!', recusar: '❌ Pacto recusado.',
        sair: '🚪 Você saiu do pacto.' };
      geoPost(`/api/geopolitics/pacts/${encodeURIComponent(pact.id)}/action`,
        { action }, labels[action] || 'Ação registrada!');
    });
    $('geo-pact-create').onclick = () => {
      const target = readTarget('geo-pact-civ', 'geo-pact-player');
      if (!target) return;
      geoPost('/api/geopolitics/pacts', {
        counterpartyType: target.type, counterpartyId: target.id,
        kind: $('geo-pact-kind').value,
        durationDays: Math.max(1, Math.floor(Number($('geo-pact-days').value) || 30)),
      }, '🤝 Pacto proposto!');
    };
    bind('[data-geo-vote]', (b) => {
      const [vote, index] = b.dataset.geoVote.split(':');
      const res = resolutions[Number(index)];
      if (!res) return;
      geoPost(`/api/geopolitics/assembly/resolutions/${encodeURIComponent(res.id)}/vote`,
        { vote }, vote === 'sim' ? '✅ Voto sim registrado!' : '❌ Voto não registrado!');
    });
    bind('[data-geo-resolution-close]', (b) => {
      const res = resolutions[Number(b.dataset.geoResolutionClose)];
      if (!res) return;
      if (!confirm('Encerrar a votação desta resolução?')) return;
      geoPost(`/api/geopolitics/assembly/resolutions/${encodeURIComponent(res.id)}/close`,
        {}, '🏛️ Votação encerrada.');
    });
    $('geo-resolution-create').onclick = () => {
      if (!$('geo-resolution-title').value.trim()) { toast('Dê um título à proposta.'); return; }
      geoPost('/api/geopolitics/assembly/resolutions', {
        title: $('geo-resolution-title').value,
        body: $('geo-resolution-body').value,
        kind: $('geo-resolution-kind').value,
      }, '🏛️ Proposta enviada à assembleia!');
    };
    bind('[data-geo-crisis-aid]', (b) => {
      const crisis = crises[Number(b.dataset.geoCrisisAid)];
      const coins = readCoins(`geo-crisis-coins-${b.dataset.geoCrisisAid}`);
      if (!crisis || coins === null) return;
      geoPost(`/api/geopolitics/crises/${encodeURIComponent(crisis.id)}/aid`,
        { coins }, '❤️ Ajuda humanitária enviada!', { sync: true, adopt: true });
    });
    $('geo-appeal-create').onclick = () => {
      const entityId = Number($('geo-appeal-entity').value);
      if (!(entityId > 0)) { toast('Informe o ID do item da apelação.'); return; }
      if (!$('geo-appeal-reason').value.trim()) { toast('Explique o motivo da apelação.'); return; }
      geoPost('/api/geopolitics/appeals', {
        kind: $('geo-appeal-kind').value, entityId,
        reason: $('geo-appeal-reason').value,
      }, '⚖️ Apelação enviada para análise.');
    };
  } catch (error) {
    // Resposta inesperada do servidor não pode quebrar o painel Online.
    onlineTabBody(`<div class="online-card"><h3>🧭 Geopolítica</h3>
      <p class="online-error">Recebi uma resposta inesperada do servidor e não consegui
      montar esta aba (${esc(error && error.message ? error.message : 'erro desconhecido')}).
      As outras abas continuam funcionando.</p>
      <div class="online-row"><button class="act-btn primary" id="geo-retry">Tentar de novo</button></div></div>`);
    $('geo-retry').onclick = () => onlineRender();
  }
}

// ---------- Fase 7: PWA instalável (só via HTTP(S)) ----------
// O arquivo único aberto do disco (file:) não registra service worker nem
// manifest: continua funcionando sozinho, como sempre.
(function initPwa() {
  if (!/^https?:$/.test(window.location.protocol)) return;
  const head = document.head;
  if (!document.querySelector('link[rel="manifest"]')) {
    const link = document.createElement('link');
    link.rel = 'manifest';
    link.href = '/manifest.webmanifest';
    head.appendChild(link);
  }
  if (!document.querySelector('link[rel="apple-touch-icon"]')) {
    const icon = document.createElement('link');
    icon.rel = 'apple-touch-icon';
    icon.href = '/assets/apple-touch-icon.png';
    head.appendChild(icon);
  }
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('/sw.js').then((registration) => {
      registration.addEventListener('updatefound', () => {
        const worker = registration.installing;
        if (!worker) return;
        worker.addEventListener('statechange', () => {
          if (worker.state === 'installed' && navigator.serviceWorker.controller) {
            toast('✨ Nova versão do City Empire pronta — recarregue a página quando quiser atualizar.');
          }
        });
      });
    }).catch(() => { /* PWA é opcional; o jogo segue normal */ });
  }
  // Botão discreto de instalação, só quando o navegador oferece.
  let deferredInstallPrompt = null;
  const installBtn = $('btn-install');
  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault();
    deferredInstallPrompt = event;
    if (installBtn) installBtn.style.display = '';
  });
  if (installBtn) {
    installBtn.onclick = async () => {
      if (!deferredInstallPrompt) return;
      deferredInstallPrompt.prompt();
      const choice = await deferredInstallPrompt.userChoice.catch(() => null);
      deferredInstallPrompt = null;
      installBtn.style.display = 'none';
      if (choice && choice.outcome === 'accepted') {
        toast('📲 City Empire instalado! Abra pelo ícone na tela inicial.');
      }
    };
  }
  window.addEventListener('appinstalled', () => {
    deferredInstallPrompt = null;
    if (installBtn) installBtn.style.display = 'none';
  });
})();

// ---------- Fase 13: cooperação espacial multiplayer (servidor) ----------
async function onlineRenderSpaceCoop() {
  const esc = onlineEsc;
  let r;
  try {
    r = await onlineClient.api('/api/space/overview');
  } catch {
    r = { ok: false, offline: true, status: 0, error: 'Servidor indisponível.' };
  }
  if (!r.ok || !r.data || !r.data.me) {
    let msg;
    if (r.offline || r.status === 0) {
      msg = '🔴 Servidor indisponível agora. A cooperação espacial precisa do servidor; '
        + 'o programa espacial offline (Painel Global 🚀 Espaço) continua completo.';
    } else if (r.status === 401 || r.status === 403) {
      msg = '🔑 Você precisa estar conectado (pode ser como convidado) para a cooperação '
        + 'espacial. Abra a aba 👤 Conta, entre e volte aqui.';
    } else if (r.status === 404) {
      msg = '🚀 Este servidor ainda não tem a cooperação espacial (Fase 13). '
        + 'Nada foi inventado aqui: quando o servidor atualizar, esta aba passa a funcionar.';
    } else {
      msg = `🚀 Não consegui carregar a cooperação espacial: ${r.error || 'erro desconhecido'}. `
        + 'As outras abas continuam funcionando.';
    }
    onlineTabBody(`<div class="online-card"><h3>🚀 Cooperação espacial</h3>
      <p>${esc(msg)}</p>
      <div class="online-row">
        <button class="act-btn primary" id="space-coop-retry">Tentar de novo</button>
        <button class="act-btn" id="space-coop-account">👤 Ir para a conta</button>
      </div></div>`);
    $('space-coop-retry').onclick = () => onlineRender();
    $('space-coop-account').onclick = () => { onlineTab = 'conta'; onlineRender(); };
    return;
  }
  const d = r.data;
  const destName = (id) => {
    const dest = (d.destinations || []).find((x) => x.id === id);
    return dest ? `${dest.emoji} ${dest.name}` : id;
  };
  const act = async (promise, successMsg) => {
    const result = await promise;
    if (result.ok) {
      toast(successMsg);
      if (result.data && result.data.revision) {
        onlineClient.setRevision(result.data.revision);
      }
      onlineRender();
    } else {
      toast(result.error || 'Não foi possível.');
    }
  };
  let html = `<div class="online-card"><h3>🚀 Cooperação espacial</h3>
    <p>Projetos conjuntos, estações compartilhadas, colonização coletiva, competições
    científicas, acordos e comércio espacial entre impérios — <b>validado no servidor</b>,
    com escrow e idempotência. Recompensa é <b>prestígio</b>: nenhuma moeda é criada do nada
    e nada destrói cidade ou colônia de ninguém.</p>
    ${d.honestyNote ? `<p class="online-note">${esc(d.honestyNote)}</p>` : ''}
    <p>🏅 Meu prestígio espacial: <b>${fmt(d.me.prestige)}</b>
    ${d.me.hasSyncedCity
      ? `· cidade sincronizada: 🪙 ${fmt(d.me.coins)} · ☄️ estratégicos ${fmt(d.me.estrategicos)}`
      : '· ⚠️ sincronize sua cidade (aba 👤 Conta) para contribuir/comerciar'}</p>
    <label class="online-check"><input type="checkbox" id="space-ranking-optin" ${d.me.rankingOptIn ? 'checked' : ''}>
      Aparecer no ranking público de prestígio espacial</label>
    ${(d.ranking || []).length ? `<div class="section-title">🏆 Ranking de prestígio (opt-in)</div>
      <ul>${d.ranking.map((row, i) => `<li>${i + 1}. <b>${esc(row.name)}</b>${row.mine ? ' (você)' : ''} · 🏅 ${fmt(row.prestige)}</li>`).join('')}</ul>` : ''}
    </div>`;

  html += `<div class="online-card"><h3>🛰️ Projetos conjuntos</h3>
    ${(d.projects || []).map((project) => `
      <div class="manager-card"><div class="head"><div>
        <div class="name">${esc(project.title)} · ${esc(project.kindLabel)}</div>
        <div class="desc">${esc(destName(project.destination))} · dono: ${esc(project.ownerName)}${project.mine ? ' (você)' : ''}
        · status: <b>${esc(project.status)}</b><br>
        Meta 🪙 ${fmt(project.goalCoins)} · financiado 🪙 ${fmt(project.fundedCoins)} (${project.progressPct}%)<br>
        ${project.contributors.length
          ? `Contribuintes: ${project.contributors.map((c) => `${esc(c.name)} ${c.sharePct}%`).join(' · ')}<br>` : ''}
        <span class="online-note">${esc(project.responsibility)}</span></div>
      </div></div>
      ${project.status === 'open' ? `<div class="actions">
        <input class="online-input" type="number" min="1" value="5000" id="space-contrib-${project.id}" style="max-width:130px">
        <button data-space-contribute="${project.id}">Contribuir (escrow)</button>
        ${project.mine ? `<button data-space-project-cancel="${project.id}">Cancelar e devolver escrow</button>` : ''}
      </div>` : ''}</div>`).join('')
      || '<p>Nenhum projeto ainda. Abra o primeiro abaixo.</p>'}
    <div class="section-title">➕ Novo projeto conjunto</div>
    <label class="field-label">Tipo</label>
    <select class="online-input" id="space-project-kind">${Object.entries(d.projectKinds || {}).map(([id, label]) =>
      `<option value="${id}">${esc(label)}</option>`).join('')}</select>
    <label class="field-label">Destino</label>
    <select class="online-input" id="space-project-dest">${(d.destinations || []).map((dest) =>
      `<option value="${dest.id}">${dest.emoji} ${esc(dest.name)}</option>`).join('')}</select>
    <label class="field-label">Título</label>
    <input class="online-input" id="space-project-title" maxlength="80" placeholder="Ex.: Estação Aurora compartilhada">
    <label class="field-label">Meta (🪙)</label>
    <input class="online-input" id="space-project-goal" type="number" min="1000" value="100000">
    <div class="online-row"><button class="act-btn primary" id="space-project-create">Abrir projeto</button></div>
    </div>`;

  html += `<div class="online-card"><h3>🤝 Acordos espaciais</h3>
    ${(d.agreements || []).map((agreement) => `
      <div class="manager-card"><div class="head"><div>
        <div class="name">${esc(agreement.kindLabel)} · ${esc(destName(agreement.destination))}</div>
        <div class="desc">${esc(agreement.proposerName)} ↔ ${esc(agreement.counterpartyName)}`
        + `${agreement.counterpartySimulated ? ' 🤖 (civilização simulada)' : ''} · status: <b>${esc(agreement.status)}</b></div>
      </div></div>
      <div class="actions">
        ${agreement.iAmCounterparty && agreement.status === 'pending'
          ? `<button data-space-agreement-accept="${agreement.id}">Aceitar</button>
             <button data-space-agreement-reject="${agreement.id}">Recusar</button>` : ''}
        ${agreement.mine && ['pending', 'active'].includes(agreement.status)
          ? `<button data-space-agreement-end="${agreement.id}">Encerrar</button>` : ''}
      </div></div>`).join('') || '<p>Nenhum acordo ainda.</p>'}
    <div class="section-title">➕ Propor acordo</div>
    <label class="field-label">Tipo</label>
    <select class="online-input" id="space-agreement-kind">${Object.entries(d.agreementKinds || {}).map(([id, label]) =>
      `<option value="${id}">${esc(label)}</option>`).join('')}</select>
    <label class="field-label">Destino</label>
    <select class="online-input" id="space-agreement-dest">${(d.destinations || []).map((dest) =>
      `<option value="${dest.id}">${dest.emoji} ${esc(dest.name)}</option>`).join('')}</select>
    <label class="field-label">Parceiro (civilização simulada 🤖 ou ID de jogador)</label>
    <select class="online-input" id="space-agreement-civ">
      <option value="">— escolher civilização simulada 🤖 —</option>
      ${(d.civilizations || []).map((civ) =>
        `<option value="${esc(civ.id)}">${esc(civ.emoji || '')} ${esc(civ.name)} 🤖 (simulada)</option>`).join('')}
    </select>
    <input class="online-input" id="space-agreement-player" type="number" min="1" placeholder="Ou ID numérico de jogador real">
    <div class="online-row"><button class="act-btn primary" id="space-agreement-create">Propor acordo</button></div>
    </div>`;

  html += `<div class="online-card"><h3>💱 Comércio espacial entre impérios</h3>
    <p class="online-note">Ofertas diretas com escrow (taxa transparente). O marketplace
    internacional da Fase 11 continua valendo para as 6 commodities.</p>
    ${(d.trades || []).map((trade) => `
      <div class="manager-card"><div class="head"><div>
        <div class="name">☄️ ${fmt(trade.qty)} ${esc(trade.resourceLabel)} · 🪙 ${fmt(trade.priceCoins)}</div>
        <div class="desc">Vendedor: ${esc(trade.sellerName)}${trade.mine ? ' (você)' : ''} · status: <b>${esc(trade.status)}</b></div>
      </div></div>
      <div class="actions">
        ${trade.status === 'open' && !trade.mine
          ? `<button data-space-trade-buy="${trade.id}">Comprar</button>` : ''}
        ${trade.status === 'open' && trade.mine
          ? `<button data-space-trade-cancel="${trade.id}">Cancelar e recuperar escrow</button>` : ''}
      </div></div>`).join('') || '<p>Nenhuma oferta aberta.</p>'}
    <div class="section-title">➕ Nova oferta (recursos estratégicos ☄️)</div>
    <label class="field-label">Quantidade</label>
    <input class="online-input" id="space-trade-qty" type="number" min="1" value="5">
    <label class="field-label">Preço total (🪙)</label>
    <input class="online-input" id="space-trade-price" type="number" min="1" value="6000">
    <div class="online-row"><button class="act-btn primary" id="space-trade-create">Publicar oferta (escrow)</button></div>
    ${(d.planned || []).length ? `<p class="online-note">Planejado (declarado, ainda não existe): ${d.planned.map((p) => esc(p)).join(' ')}</p>` : ''}
    </div>`;

  html += `<div class="online-card"><h3>📜 Histórico da cooperação</h3>
    ${(d.history || []).slice(0, 12).map((entry) =>
      `<p><b>${esc(entry.title)}</b><br><span class="online-note">${esc(entry.detail || '')}</span></p>`).join('')
      || '<p>Sem registros ainda.</p>'}</div>`;

  onlineTabBody(html);
  const optIn = $('space-ranking-optin');
  if (optIn) optIn.onchange = () => act(
    onlineClient.api('/api/space/ranking-opt-in',
      { method: 'PUT', body: { optIn: optIn.checked } }), 'Ranking atualizado.');
  const projectCreate = $('space-project-create');
  if (projectCreate) projectCreate.onclick = () => act(
    onlineClient.api('/api/space/projects', { method: 'POST', body: {
      kind: $('space-project-kind').value,
      destination: $('space-project-dest').value,
      title: $('space-project-title').value,
      goalCoins: Number($('space-project-goal').value), durationDays: 30 } }),
    'Projeto conjunto aberto! 🛰️');
  document.querySelectorAll('[data-space-contribute]').forEach((btn) => {
    btn.onclick = async () => {
      await onlineSyncNow();
      act(onlineClient.api(`/api/space/projects/${btn.dataset.spaceContribute}/contribute`,
        { method: 'POST', body: {
          coins: Number($(`space-contrib-${btn.dataset.spaceContribute}`).value),
          idempotencyKey: makeIdempotencyKey('space-contrib') } }),
        'Contribuição registrada em escrow! 🚀');
    };
  });
  document.querySelectorAll('[data-space-project-cancel]').forEach((btn) => {
    btn.onclick = () => act(
      onlineClient.api(`/api/space/projects/${btn.dataset.spaceProjectCancel}/cancel`,
        { method: 'POST', body: {} }), 'Projeto cancelado; escrow devolvido.');
  });
  const agreementCreate = $('space-agreement-create');
  if (agreementCreate) agreementCreate.onclick = () => {
    const playerId = $('space-agreement-player').value;
    const civId = $('space-agreement-civ').value;
    act(onlineClient.api('/api/space/agreements', { method: 'POST', body: {
      kind: $('space-agreement-kind').value,
      destination: $('space-agreement-dest').value,
      counterpartyType: playerId ? 'player' : 'civ',
      counterpartyId: playerId || civId, durationDays: 90 } }),
      'Acordo espacial registrado! 🤝');
  };
  for (const action of ['accept', 'reject', 'end']) {
    document.querySelectorAll(`[data-space-agreement-${action}]`).forEach((btn) => {
      btn.onclick = () => act(
        onlineClient.api(
          `/api/space/agreements/${btn.dataset[`spaceAgreement${action[0].toUpperCase()}${action.slice(1)}`]}/${action}`,
          { method: 'POST', body: {} }), 'Acordo atualizado.');
    });
  }
  const tradeCreate = $('space-trade-create');
  if (tradeCreate) tradeCreate.onclick = async () => {
    await onlineSyncNow();
    act(onlineClient.api('/api/space/trades', { method: 'POST', body: {
      resource: 'estrategicos', qty: Number($('space-trade-qty').value),
      priceCoins: Number($('space-trade-price').value),
      idempotencyKey: makeIdempotencyKey('space-trade') } }),
      'Oferta publicada em escrow! 💱');
  };
  document.querySelectorAll('[data-space-trade-buy]').forEach((btn) => {
    btn.onclick = async () => {
      await onlineSyncNow();
      act(onlineClient.api(`/api/space/trades/${btn.dataset.spaceTradeBuy}/buy`,
        { method: 'POST', body: { idempotencyKey: makeIdempotencyKey('space-buy') } }),
        'Compra espacial concluída! ☄️');
    };
  });
  document.querySelectorAll('[data-space-trade-cancel]').forEach((btn) => {
    btn.onclick = () => act(
      onlineClient.api(`/api/space/trades/${btn.dataset.spaceTradeCancel}/cancel`,
        { method: 'POST', body: {} }), 'Oferta cancelada; escrow devolvido.');
  });
}

// Fase 14: cooperação cósmica multiplayer (servidor autoritativo).
async function onlineRenderCosmosCoop() {
  const esc = onlineEsc;
  let r;
  try {
    r = await onlineClient.api('/api/cosmos/overview');
  } catch {
    r = { ok: false, offline: true, status: 0, error: 'Servidor indisponível.' };
  }
  if (!r.ok || !r.data || !r.data.me) {
    let msg;
    if (r.offline || r.status === 0) {
      msg = '🔴 Servidor indisponível agora. A cooperação cósmica precisa do servidor; '
        + 'o programa espacial offline continua completo.';
    } else if (r.status === 401 || r.status === 403) {
      msg = '🔑 Você precisa estar conectado (pode ser como convidado) para a cooperação '
        + 'cósmica. Abra a aba 👤 Conta, entre e volte aqui.';
    } else if (r.status === 404) {
      msg = '🌌 Este servidor ainda não tem a cooperação cósmica (Fase 14). '
        + 'Nada foi inventado aqui: quando o servidor atualizar, esta aba passa a funcionar.';
    } else {
      msg = `🌌 Não consegui carregar a cooperação cósmica: ${r.error || 'erro desconhecido'}. `
        + 'As outras abas continuam funcionando.';
    }
    onlineTabBody(`<div class="online-card"><h3>🌌 Cooperação cósmica</h3>
      <p>${esc(msg)}</p>
      <div class="online-row">
        <button class="act-btn primary" id="cosmos-coop-retry">Tentar de novo</button>
        <button class="act-btn" id="cosmos-coop-account">👤 Ir para a conta</button>
      </div></div>`);
    $('cosmos-coop-retry').onclick = () => onlineRender();
    $('cosmos-coop-account').onclick = () => { onlineTab = 'conta'; onlineRender(); };
    return;
  }
  const d = r.data;
  const systemName = (id) => {
    const sys = (d.systems || []).find((x) => x.id === id);
    return sys ? `${sys.emoji} ${sys.name}` : id;
  };
  const act = async (promise, successMsg) => {
    const result = await promise;
    if (result.ok) {
      toast(successMsg);
      if (result.data && result.data.revision) {
        onlineClient.setRevision(result.data.revision);
      }
      onlineRender();
    } else {
      toast(result.error || 'Não foi possível.');
    }
  };
  let html = `<div class="online-card"><h3>🌌 Cooperação cósmica</h3>
    <p>Megaconstruções coletivas, anéis orbitais, terraformação conjunta, alianças
    interestelares e pesquisa cósmica entre impérios — <b>validado no servidor</b>,
    com escrow e idempotência. Recompensa é <b>prestígio cósmico</b>: nenhuma moeda
    é criada do nada, disputas/resoluções nunca transferem recursos e nada destrói
    cidade ou colônia de ninguém.</p>
    ${d.honestyNote ? `<p class="online-note">${esc(d.honestyNote)}</p>` : ''}
    <p>🏅 Meu prestígio cósmico: <b>${fmt(d.me.prestige)}</b>
    ${d.me.hasSyncedCity
      ? `· cidade sincronizada: 🪙 ${fmt(d.me.coins)}`
      : '· ⚠️ sincronize sua cidade (aba 👤 Conta) para contribuir'}</p>
    <label class="online-check"><input type="checkbox" id="cosmos-ranking-optin" ${d.me.rankingOptIn ? 'checked' : ''}>
      Aparecer no ranking público de prestígio cósmico</label>
    ${(d.ranking || []).length ? `<div class="section-title">🏆 Ranking de prestígio cósmico (opt-in)</div>
      <ul>${d.ranking.map((row, i) => `<li>${i + 1}. <b>${esc(row.name)}</b>${row.mine ? ' (você)' : ''} · 🏅 ${fmt(row.prestige)}</li>`).join('')}</ul>` : ''}
    <div class="section-title">🗺️ Sistemas estelares (fictícios)</div>
    <ul>${(d.systems || []).map((sys) => `<li>${sys.emoji} <b>${esc(sys.name)}</b> · ${fmt(sys.distanceLy)} anos-luz (fictício) · ${esc(sys.resources || '')}</li>`).join('')}</ul>
    </div>`;

  html += `<div class="online-card"><h3>🌌 Projetos cósmicos conjuntos</h3>
    ${(d.projects || []).map((project) => `
      <div class="manager-card"><div class="head"><div>
        <div class="name">${esc(project.title)} · ${esc(project.kindLabel)}</div>
        <div class="desc">${esc(systemName(project.system))} · dono: ${esc(project.ownerName)}${project.mine ? ' (você)' : ''}
        · status: <b>${esc(project.status)}</b><br>
        Meta 🪙 ${fmt(project.goalCoins)} · financiado 🪙 ${fmt(project.fundedCoins)} (${project.progressPct}%)<br>
        ${project.contributors.length
          ? `Contribuintes: ${project.contributors.map((c) => `${esc(c.name)} ${c.sharePct}%`).join(' · ')}<br>` : ''}
        <span class="online-note">${esc(project.responsibility)}</span></div>
      </div></div>
      ${project.status === 'open' ? `<div class="actions">
        <input class="online-input" type="number" min="1" value="10000" id="cosmos-contrib-${project.id}" style="max-width:130px">
        <button data-cosmos-contribute="${project.id}">Contribuir (escrow)</button>
        ${project.mine ? `<button data-cosmos-project-cancel="${project.id}">Cancelar e devolver escrow</button>` : ''}
      </div>` : ''}</div>`).join('')
      || '<p>Nenhum projeto ainda. Abra o primeiro abaixo.</p>'}
    <div class="section-title">➕ Novo projeto cósmico (criar não debita)</div>
    <label class="field-label">Tipo</label>
    <select class="online-input" id="cosmos-project-kind">${Object.entries(d.projectKinds || {}).map(([id, label]) =>
      `<option value="${id}">${esc(label)}</option>`).join('')}</select>
    <label class="field-label">Sistema estelar (fictício)</label>
    <select class="online-input" id="cosmos-project-system">${(d.systems || []).map((sys) =>
      `<option value="${sys.id}">${sys.emoji} ${esc(sys.name)}</option>`).join('')}</select>
    <label class="field-label">Título</label>
    <input class="online-input" id="cosmos-project-title" maxlength="80" placeholder="Ex.: Anel orbital de Auriga">
    <label class="field-label">Meta (🪙)</label>
    <input class="online-input" id="cosmos-project-goal" type="number" min="1000" value="500000">
    <div class="online-row"><button class="act-btn primary" id="cosmos-project-create">Abrir projeto</button></div>
    </div>`;

  html += `<div class="online-card"><h3>🤝 Acordos interestelares</h3>
    <p class="online-note">Disputa comercial é mediação abstrata: nunca transfere
    recurso automaticamente.</p>
    ${(d.agreements || []).map((agreement) => `
      <div class="manager-card"><div class="head"><div>
        <div class="name">${esc(agreement.kindLabel)} · ${esc(systemName(agreement.system))}</div>
        <div class="desc">${esc(agreement.proposerName)} ↔ ${esc(agreement.counterpartyName)}`
        + `${agreement.counterpartySimulated ? ' 🤖 (civilização simulada)' : ''} · status: <b>${esc(agreement.status)}</b></div>
      </div></div>
      <div class="actions">
        ${agreement.iAmCounterparty && agreement.status === 'pending'
          ? `<button data-cosmos-agreement-accept="${agreement.id}">Aceitar</button>
             <button data-cosmos-agreement-reject="${agreement.id}">Recusar</button>` : ''}
        ${agreement.mine && ['pending', 'active'].includes(agreement.status)
          ? `<button data-cosmos-agreement-end="${agreement.id}">Encerrar</button>` : ''}
      </div></div>`).join('') || '<p>Nenhum acordo ainda.</p>'}
    <div class="section-title">➕ Propor acordo</div>
    <label class="field-label">Tipo</label>
    <select class="online-input" id="cosmos-agreement-kind">${Object.entries(d.agreementKinds || {}).map(([id, label]) =>
      `<option value="${id}">${esc(label)}</option>`).join('')}</select>
    <label class="field-label">Sistema estelar (fictício)</label>
    <select class="online-input" id="cosmos-agreement-system">${(d.systems || []).map((sys) =>
      `<option value="${sys.id}">${sys.emoji} ${esc(sys.name)}</option>`).join('')}</select>
    <label class="field-label">Parceiro (civilização simulada 🤖 ou ID de jogador)</label>
    <select class="online-input" id="cosmos-agreement-civ">
      <option value="">— escolher civilização simulada 🤖 —</option>
      ${(d.civilizations || []).map((civ) =>
        `<option value="${esc(civ.id)}">${esc(civ.emoji || '')} ${esc(civ.name)} 🤖 (simulada)</option>`).join('')}
    </select>
    <input class="online-input" id="cosmos-agreement-player" type="number" min="1" placeholder="Ou ID numérico de jogador real">
    <div class="online-row"><button class="act-btn primary" id="cosmos-agreement-create">Propor acordo</button></div>
    </div>`;

  html += `<div class="online-card"><h3>🏛️ Organização supraplanetária</h3>
    <p class="online-note">${esc(d.voteWeightNote || '')} Resolução aprovada registra
    posição coletiva; nunca transfere recursos.</p>
    ${(d.resolutions || []).map((resolution) => `
      <div class="manager-card"><div class="head"><div>
        <div class="name">${esc(resolution.title)} · ${esc(resolution.kindLabel)}</div>
        <div class="desc">Autor: ${esc(resolution.authorName)}${resolution.mine ? ' (você)' : ''}
        · status: <b>${esc(resolution.status)}</b><br>
        Sim ${resolution.yesWeight} (${resolution.yesVotes} voto(s)) × Não ${resolution.noWeight}
        (${resolution.noVotes} voto(s)) · quórum ${resolution.quorumPct}% ${resolution.quorumMet ? '✅' : ''}
        ${resolution.myVote ? `<br>Meu voto: <b>${resolution.myVote === 'sim' ? 'sim' : 'não'}</b> (peso ${resolution.myVoteWeight})` : ''}
        ${resolution.result ? `<br>${esc(resolution.result)}` : ''}</div>
      </div></div>
      ${resolution.status === 'open' ? `<div class="actions">
        <button data-cosmos-vote-yes="${resolution.id}">Votar sim</button>
        <button data-cosmos-vote-no="${resolution.id}">Votar não</button>
        ${resolution.mine ? `<button data-cosmos-resolution-close="${resolution.id}">Encerrar e apurar</button>` : ''}
      </div>` : ''}</div>`).join('') || '<p>Nenhuma resolução ainda.</p>'}
    <div class="section-title">➕ Nova resolução</div>
    <label class="field-label">Tipo</label>
    <select class="online-input" id="cosmos-resolution-kind">${Object.entries(d.resolutionKinds || {}).map(([id, label]) =>
      `<option value="${id}">${esc(label)}</option>`).join('')}</select>
    <label class="field-label">Título</label>
    <input class="online-input" id="cosmos-resolution-title" maxlength="120" placeholder="Ex.: Carta de cooperação de Auriga">
    <div class="online-row"><button class="act-btn primary" id="cosmos-resolution-create">Propor resolução</button></div>
    ${(d.planned || []).length ? `<p class="online-note">Planejado (declarado, ainda não existe): ${d.planned.map((p) => esc(p)).join(' ')}</p>` : ''}
    </div>`;

  html += `<div class="online-card"><h3>📜 Histórico da cooperação cósmica</h3>
    ${(d.history || []).slice(0, 12).map((entry) =>
      `<p><b>${esc(entry.title)}</b><br><span class="online-note">${esc(entry.detail || '')}</span></p>`).join('')
      || '<p>Sem registros ainda.</p>'}</div>`;

  onlineTabBody(html);
  const optIn = $('cosmos-ranking-optin');
  if (optIn) optIn.onchange = () => act(
    onlineClient.api('/api/cosmos/ranking-opt-in',
      { method: 'POST', body: { optIn: optIn.checked } }), 'Ranking atualizado.');
  const projectCreate = $('cosmos-project-create');
  if (projectCreate) projectCreate.onclick = () => act(
    onlineClient.api('/api/cosmos/projects', { method: 'POST', body: {
      kind: $('cosmos-project-kind').value,
      system: $('cosmos-project-system').value,
      title: $('cosmos-project-title').value,
      goalCoins: Number($('cosmos-project-goal').value), durationDays: 30,
      idempotencyKey: makeIdempotencyKey('cosmos-project') } }),
    'Projeto cósmico aberto! 🌌');
  document.querySelectorAll('[data-cosmos-contribute]').forEach((btn) => {
    btn.onclick = async () => {
      await onlineSyncNow();
      act(onlineClient.api(`/api/cosmos/projects/${btn.dataset.cosmosContribute}/contribute`,
        { method: 'POST', body: {
          coins: Number($(`cosmos-contrib-${btn.dataset.cosmosContribute}`).value),
          idempotencyKey: makeIdempotencyKey('cosmos-contrib') } }),
        'Contribuição registrada em escrow! 🌌');
    };
  });
  document.querySelectorAll('[data-cosmos-project-cancel]').forEach((btn) => {
    btn.onclick = () => act(
      onlineClient.api(`/api/cosmos/projects/${btn.dataset.cosmosProjectCancel}/cancel`,
        { method: 'POST', body: {} }), 'Projeto cancelado; escrow devolvido.');
  });
  const agreementCreate = $('cosmos-agreement-create');
  if (agreementCreate) agreementCreate.onclick = () => {
    const playerId = $('cosmos-agreement-player').value;
    const civId = $('cosmos-agreement-civ').value;
    act(onlineClient.api('/api/cosmos/agreements', { method: 'POST', body: {
      kind: $('cosmos-agreement-kind').value,
      system: $('cosmos-agreement-system').value,
      counterpartyType: playerId ? 'player' : 'civ',
      counterpartyId: playerId || civId, durationDays: 90,
      idempotencyKey: makeIdempotencyKey('cosmos-agreement') } }),
      'Acordo interestelar registrado! 🤝');
  };
  for (const action of ['accept', 'reject', 'end']) {
    document.querySelectorAll(`[data-cosmos-agreement-${action}]`).forEach((btn) => {
      btn.onclick = () => act(
        onlineClient.api(
          `/api/cosmos/agreements/${btn.dataset[`cosmosAgreement${action[0].toUpperCase()}${action.slice(1)}`]}/${action}`,
          { method: 'POST', body: {} }), 'Acordo atualizado.');
    });
  }
  const resolutionCreate = $('cosmos-resolution-create');
  if (resolutionCreate) resolutionCreate.onclick = () => act(
    onlineClient.api('/api/cosmos/resolutions', { method: 'POST', body: {
      kind: $('cosmos-resolution-kind').value,
      title: $('cosmos-resolution-title').value, durationDays: 7,
      idempotencyKey: makeIdempotencyKey('cosmos-resolution') } }),
    'Resolução proposta! 🏛️');
  document.querySelectorAll('[data-cosmos-vote-yes]').forEach((btn) => {
    btn.onclick = () => act(
      onlineClient.api(`/api/cosmos/resolutions/${btn.dataset.cosmosVoteYes}/vote`,
        { method: 'POST', body: { support: true } }), 'Voto registrado. 🏛️');
  });
  document.querySelectorAll('[data-cosmos-vote-no]').forEach((btn) => {
    btn.onclick = () => act(
      onlineClient.api(`/api/cosmos/resolutions/${btn.dataset.cosmosVoteNo}/vote`,
        { method: 'POST', body: { support: false } }), 'Voto registrado. 🏛️');
  });
  document.querySelectorAll('[data-cosmos-resolution-close]').forEach((btn) => {
    btn.onclick = () => act(
      onlineClient.api(`/api/cosmos/resolutions/${btn.dataset.cosmosResolutionClose}/close`,
        { method: 'POST', body: {} }), 'Resolução apurada. 🏛️');
  });
}


// Fase 15: civilizações autônomas no servidor (mundo vivo autoritativo).
function civFlagSvgOnline(civ, width = 72, height = 48) {
  const flag = civ.flag || { colors: ['#1971c2', '#fff', '#ffd43b'], pattern: 'faixas_horizontais', symbol: '⭐' };
  const [a, b, c] = flag.colors;
  let shapes = '';
  if (flag.pattern === 'faixas_verticais') {
    shapes = `<rect width="${width / 3}" height="${height}" fill="${a}"/><rect x="${width / 3}" width="${width / 3}" height="${height}" fill="${b}"/><rect x="${width * 2 / 3}" width="${width / 3}" height="${height}" fill="${c}"/>`;
  } else if (flag.pattern === 'circulo_central') {
    shapes = `<rect width="${width}" height="${height}" fill="${a}"/><circle cx="${width / 2}" cy="${height / 2}" r="${height * 0.34}" fill="${b}"/>`;
  } else if (flag.pattern === 'diagonal') {
    shapes = `<rect width="${width}" height="${height}" fill="${a}"/><polygon points="0,${height} ${width},0 ${width},${height * 0.45} 0,${height}" fill="${b}"/><polygon points="0,${height} ${width},${height * 0.45} ${width},${height}" fill="${c}"/>`;
  } else if (flag.pattern === 'triangulo') {
    shapes = `<rect width="${width}" height="${height}" fill="${b}"/><polygon points="0,0 ${width * 0.55},${height / 2} 0,${height}" fill="${a}"/><rect y="${height * 0.78}" width="${width}" height="${height * 0.22}" fill="${c}"/>`;
  } else {
    shapes = `<rect width="${width}" height="${height / 3}" fill="${a}"/><rect y="${height / 3}" width="${width}" height="${height / 3}" fill="${b}"/><rect y="${height * 2 / 3}" width="${width}" height="${height / 3}" fill="${c}"/>`;
  }
  return `<svg viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" style="border-radius:6px;border:1px solid rgba(0,0,0,.25)" role="img" aria-label="Bandeira gerada por código">${shapes}<text x="${width / 2}" y="${height / 2 + 7}" font-size="18" text-anchor="middle">${onlineEsc(flag.symbol)}</text></svg>`;
}
async function onlineRenderCivilizations() {
  const esc = onlineEsc;
  let r;
  try {
    r = await onlineClient.api('/api/civilizations/overview');
  } catch {
    r = { ok: false, offline: true, status: 0, error: 'Servidor indisponível.' };
  }
  if (!r.ok || !r.data || !r.data.me) {
    const msg = r.status === 404
      ? '🏳️ Este servidor ainda não tem as civilizações autônomas (Fase 15). Nada foi inventado aqui.'
      : r.status === 401 || r.status === 403
        ? '🔑 Entre (pode ser como convidado) na aba 👤 Conta para interagir com as civilizações.'
        : '🏳️ Servidor indisponível agora. O espelho offline das civilizações continua no Painel Global 🌍.';
    onlineTabBody(`<div class="online-card"><h3>🏳️ Civilizações autônomas</h3>
      <p>${esc(msg)}</p>
      <div class="online-row"><button class="act-btn primary" id="civ-retry">Tentar de novo</button>
      <button class="act-btn" id="civ-account">👤 Ir para a conta</button></div></div>`);
    $('civ-retry').onclick = () => onlineRender();
    $('civ-account').onclick = () => { onlineTab = 'conta'; onlineRender(); };
    return;
  }
  const d = r.data;
  const act = async (promise, successMsg) => {
    const result = await promise;
    if (result.ok) {
      toast((result.data && result.data.response) || successMsg, 5000);
      onlineRender();
    } else toast(result.error || 'Não foi possível.', 5000);
  };
  let html = `<div class="online-card"><h3>🏳️ Civilizações autônomas (servidor)</h3>
    <p>As 6 civilizações <b>simuladas</b> do mundo vivo evoluem sozinhas no servidor:
    personalidade, economia com tesouro/estoques/dívida, sociedade, diplomacia,
    lideranças e objetivos próprios — por regras determinísticas, sem fingir comunidade.</p>
    ${d.honestyNote ? `<p class="online-note">${esc(d.honestyNote)}</p>` : ''}
    <p>🏅 Meu prestígio diplomático: <b>${fmt(d.me.prestige)}</b>
    ${d.me.hasSyncedCity ? `· cidade sincronizada: 🪙 ${fmt(d.me.coins)}`
      : '· ⚠️ sincronize sua cidade (aba 👤 Conta) p/ propostas com moedas'}</p>
    <label class="online-check"><input type="checkbox" id="civ-ranking-optin" ${d.me.rankingOptIn ? 'checked' : ''}>
      Aparecer no ranking público de prestígio diplomático</label>
    ${(d.ranking || []).length ? `<div class="section-title">🏆 Ranking diplomático (opt-in)</div>
      <ul>${d.ranking.map((row, i) => `<li>${i + 1}. <b>${esc(row.name)}</b>${row.mine ? ' (você)' : ''} · 🏅 ${fmt(row.prestige)}</li>`).join('')}</ul>` : ''}
    </div>`;
  html += `<div class="online-card"><h3>🌍 Civilizações (simuladas)</h3>
    ${(d.civilizations || []).map((civ) => {
      const rel = (d.relations || {})[civ.id] || { score: 0, treaties: [] };
      return `<div class="manager-card"><div class="head"><div>${civFlagSvgOnline(civ)}</div>
      <div><div class="name">${esc(civ.emoji)} ${esc(civ.name)} <small>(simulada)</small></div>
      <div class="desc">${esc(civ.personalityEmoji)} <b>${esc(civ.personalityName)}</b> · capital ${esc(civ.capital)}
      · 👥 ${fmt(civ.population)} · relação com você <b>${Math.round(rel.score)}</b>${rel.treaties.length ? ` [${rel.treaties.join(', ')}]` : ''}<br>
      <i>${esc(civ.historyText)}</i><br>
      🏛️ ${esc(civ.government)} · líder <b>${esc(civ.leaders[0].name)}</b> · 🗺️ ${fmt(civ.territory.areaKm2)} km²
      · cidades: ${civ.cities.map(esc).join(', ')}<br>
      💰 Economia ${Math.round(civ.economy)} · 🔬 tecnologia ${Math.round(civ.technology)}
      · 🏦 tesouro 🪙 ${fmt(civ.treasury)}${civ.debt ? ` · dívida 🪙 ${fmt(civ.debt)}` : ''}
      · imposto ${Math.round(civ.taxRate * 100)}%<br>
      👥 Emprego ${Math.round(civ.society.employment)}% · educação ${Math.round(civ.society.education)}
      · saúde ${Math.round(civ.society.health)} · qualidade de vida ${Math.round(civ.society.qol)}<br>
      ${esc(civ.goal.emoji)} Objetivo: <b>${esc(civ.goal.name)}</b> (${Math.round(civ.goal.progressPct)}%)
      · 🪐 ${civ.colonies.length} colônia(s)${civ.crisis ? ` · ⚠️ crise ${esc(civ.crisis.kind)}` : ''}<br>
      <span class="online-note">Decisões: ${civ.decisions.slice(-2).map((x) => esc(x.detail)).join(' · ') || '—'}</span>
      </div></div></div>`;
    }).join('')}
    <div class="section-title">🤝 Enviar proposta</div>
    <label class="field-label">Civilização</label>
    <select class="online-input" id="civ-propose-civ">${(d.civilizations || [])
      .map((c) => `<option value="${c.id}">${esc(c.emoji)} ${esc(c.name)} (simulada)</option>`).join('')}</select>
    <label class="field-label">Tipo</label>
    <select class="online-input" id="civ-propose-kind">${Object.entries(d.proposalKinds || {})
      .map(([id, label]) => `<option value="${id}">${esc(label)}</option>`).join('')}</select>
    <label class="field-label">Valor (só p/ ajuda)</label>
    <input class="online-input" id="civ-propose-amount" type="number" min="0" value="10000">
    <div class="online-row"><button class="act-btn primary" id="civ-propose">Enviar proposta</button></div>
    ${(d.proposals || []).length ? `<p class="online-note">${d.proposals.slice(0, 5)
      .map((p) => `${p.status === 'accepted' ? '✅' : '❌'} ${esc(p.kindLabel)} — ${esc(p.response || '')}`).join('<br>')}</p>` : ''}
    </div>`;
  html += `<div class="online-card"><h3>🏗️ Projetos conjuntos</h3>
    ${(d.jointProjects || []).map((project) => `
      <div class="manager-card"><div class="head"><div>
        <div class="name">${esc(project.title)} · ${esc(project.kindLabel)}</div>
        <div class="desc">Status <b>${esc(project.status)}</b> · meta 🪙 ${fmt(project.goalCoins)}
        · financiado 🪙 ${fmt(project.fundedCoins)} (${project.progressPct}%)
        · civilização 🪙 ${fmt(project.fundedCiv)} · você 🪙 ${fmt(project.fundedPlayer)}<br>
        <span class="online-note">${esc(project.note)}</span></div></div></div>
        ${project.status === 'open' ? `<div class="actions">
          <input class="online-input" type="number" min="1" value="50000" id="civ-joint-contrib-${project.id}" style="max-width:130px">
          <button data-civ-joint-contribute="${project.id}">Contribuir (escrow)</button>
          <button data-civ-joint-cancel="${project.id}">Cancelar e devolver escrow</button></div>` : ''}
      </div>`).join('') || '<p class="online-note">Nenhum projeto conjunto ainda.</p>'}
    <div class="section-title">Novo projeto conjunto</div>
    <label class="field-label">Civilização</label>
    <select class="online-input" id="civ-joint-civ">${(d.civilizations || [])
      .map((c) => `<option value="${c.id}">${esc(c.emoji)} ${esc(c.name)} (simulada)</option>`).join('')}</select>
    <label class="field-label">Tipo</label>
    <select class="online-input" id="civ-joint-kind">${Object.entries(d.jointKinds || {})
      .map(([id, label]) => `<option value="${id}">${esc(label)}</option>`).join('')}</select>
    <input class="online-input" id="civ-joint-title" maxlength="80" placeholder="Ex.: Corredor comercial conjunto">
    <label class="field-label">Meta (moedas; a civilização entra com até metade)</label>
    <input class="online-input" id="civ-joint-goal" type="number" min="1000" value="200000">
    <div class="online-row"><button class="act-btn primary" id="civ-joint-create">Propor projeto conjunto</button></div>
    </div>`;
  onlineTabBody(html);
  $('civ-ranking-optin').onchange = (event) => act(
    onlineClient.api('/api/civilizations/ranking', { method: 'POST',
      body: { optIn: event.target.checked } }), 'Preferência salva.');
  $('civ-propose').onclick = async () => {
    await onlineSyncNow();
    act(onlineClient.api(`/api/civilizations/${$('civ-propose-civ').value}/propose`, {
      method: 'POST', body: { kind: $('civ-propose-kind').value,
        amount: Number($('civ-propose-amount').value) || 0,
        idempotencyKey: makeIdempotencyKey('civ-propose') } }),
    'Proposta enviada! 🏳️');
  };
  $('civ-joint-create').onclick = async () => {
    await onlineSyncNow();
    act(onlineClient.api('/api/civilizations/joint-projects', { method: 'POST',
      body: { civId: $('civ-joint-civ').value, kind: $('civ-joint-kind').value,
        title: $('civ-joint-title').value,
        goalCoins: Number($('civ-joint-goal').value) || 0,
        idempotencyKey: makeIdempotencyKey('civ-joint') } }),
    'Projeto conjunto aberto! 🤝');
  };
  document.querySelectorAll('[data-civ-joint-contribute]').forEach((btn) => {
    btn.onclick = async () => {
      await onlineSyncNow();
      act(onlineClient.api(
        `/api/civilizations/joint-projects/${btn.dataset.civJointContribute}/contribute`,
        { method: 'POST', body: {
          coins: Number($(`civ-joint-contrib-${btn.dataset.civJointContribute}`).value) || 0,
          idempotencyKey: makeIdempotencyKey('civ-joint-contrib') } }),
      'Contribuição registrada em escrow.');
    };
  });
  document.querySelectorAll('[data-civ-joint-cancel]').forEach((btn) => {
    btn.onclick = () => act(onlineClient.api(
      `/api/civilizations/joint-projects/${btn.dataset.civJointCancel}/cancel`,
      { method: 'POST', body: {} }), 'Escrow devolvido aos dois lados.');
  });
}

// Fase 16: ecossistemas no servidor (mundo vivo autoritativo).
async function onlineRenderEcosystems() {
  const esc = onlineEsc;
  let r;
  try {
    r = await onlineClient.api('/api/ecosystems/overview');
  } catch {
    r = { ok: false, offline: true, status: 0, error: 'Servidor indisponível.' };
  }
  if (!r.ok || !r.data || !r.data.me) {
    const msg = r.status === 404
      ? '🌿 Este servidor ainda não tem os ecossistemas (Fase 16). Nada foi inventado aqui.'
      : r.status === 401 || r.status === 403
        ? '🔑 Entre (pode ser como convidado) na aba 👤 Conta para investir em ecossistemas.'
        : '🌿 Servidor indisponível agora. O espelho offline continua no Painel Global 🌍 (aba 🌿 Ecossistemas).';
    onlineTabBody(`<div class="online-card"><h3>🌿 Ecossistemas</h3>
      <p>${esc(msg)}</p>
      <div class="online-row"><button class="act-btn primary" id="eco-retry">Tentar de novo</button>
      <button class="act-btn" id="eco-account">👤 Ir para a conta</button></div></div>`);
    $('eco-retry').onclick = () => onlineRender();
    $('eco-account').onclick = () => { onlineTab = 'conta'; onlineRender(); };
    return;
  }
  const d = r.data;
  const eco = d.ecosystems || {};
  const idx = eco.indices || {};
  const act = async (promise, successMsg) => {
    const result = await promise;
    if (result.ok) { toast(successMsg, 5000); onlineRender(); }
    else toast(result.error || 'Não foi possível.', 5000);
  };
  let html = `<div class="online-card"><h3>🌿 Ecossistemas (servidor)</h3>
    <p>Ecossistemas regionais das 6 civilizações <b>simuladas</b> evoluem no
    servidor: cadeias ecológicas agregadas, clima por estações, impacto urbano
    e planetas fictícios rotulados — por regras determinísticas.</p>
    ${d.honestyNote ? `<p class="online-note">${esc(d.honestyNote)}</p>` : ''}
    <p>📊 Biodiversidade <b>${Math.round(idx.biodiversity || 0)}</b>
    · ar <b>${Math.round(idx.air || 0)}</b> · água <b>${Math.round(idx.water || 0)}</b>
    · solo <b>${Math.round(idx.soil || 0)}</b> · vegetação <b>${Math.round(idx.vegetation || 0)}</b>
    · emissões <b>${Math.round(idx.emissions || 0)}</b>
    · sustentabilidade <b>${Math.round(idx.sustainability || 0)}</b>
    · clima <b>${(idx.climateAnomaly || 0) >= 0 ? '+' : ''}${idx.climateAnomaly || 0}°C</b><br>
    <span class="online-note">${(eco.causes || []).map(esc).join(' ')}</span></p>
    <p>🏅 Meu prestígio ambiental: <b>${fmt(d.me.prestige)}</b>
    ${d.me.hasSyncedCity ? `· cidade sincronizada: 🪙 ${fmt(d.me.coins)}`
      : '· ⚠️ sincronize sua cidade (aba 👤 Conta) p/ investir'}</p>
    <label class="online-check"><input type="checkbox" id="eco-ranking-optin" ${d.me.rankingOptIn ? 'checked' : ''}>
      Aparecer no ranking público de prestígio ambiental</label>
    ${(d.ranking || []).length ? `<div class="section-title">🏆 Ranking ambiental (opt-in)</div>
      <ul>${d.ranking.map((row, i) => `<li>${i + 1}. <b>${esc(row.name)}</b>${row.mine ? ' (você)' : ''} · 🏅 ${fmt(row.prestige)}</li>`).join('')}</ul>` : ''}
    </div>`;
  html += `<div class="online-card"><h3>🗺️ Regiões (civilizações simuladas)</h3>
    ${(eco.regions || []).map((region) => `<div class="manager-card"><div class="head"><div>
      <div class="name">${esc(region.region)} <small>(${esc(region.civName)}, simulada)</small></div>
      <div class="desc">${esc(region.biome)} · 🌡️ ${region.temperature}°C
      · 🦋 biodiversidade <b>${Math.round(region.biodiversity)}</b>
      · saúde <b>${Math.round(region.health)}</b> · 💧 água ${Math.round(region.water)}
      · 🌳 vegetação ${Math.round(region.vegetation)} · 🛡️ protegido ${Math.round(region.protectedShare)}%<br>
      Cadeia: ${Object.entries(region.groups || {}).map(([g, v]) =>
        `${esc((region.groupLabels || {})[g] || g)} ${Math.round(v)}`).join(' · ')}<br>
      <span class="online-note">${(region.causes || []).map(esc).join(' · ')}</span></div>
      </div></div></div>`).join('')}
    <div class="section-title">🪐 Planetas (ficção rotulada)</div>
    <p>${(eco.planets || []).map((p) => `${esc(p.emoji)} <b>${esc(p.name)}</b>: ${esc(p.lifeStatus.replaceAll('_', ' '))} · habitabilidade ${Math.round(p.habitability)}`).join('<br>')}</p>
    </div>`;
  html += `<div class="online-card"><h3>♻️ Projetos de sustentabilidade (escrow)</h3>
    ${(d.projects || []).map((project) => `<div class="manager-card"><div class="head"><div>
      <div class="name">${esc(project.title)} · ${esc(project.kindLabel)}</div>
      <div class="desc">Status <b>${esc(project.status)}</b> · meta 🪙 ${fmt(project.goalCoins)}
      · financiado 🪙 ${fmt(project.fundedCoins)} (${project.progressPct}%)<br>
      <span class="online-note">${esc(project.note)}</span></div></div></div>
      ${project.status === 'open' ? `<div class="actions">
        <input class="online-input" type="number" min="1" value="20000" id="eco-contrib-${project.id}" style="max-width:130px">
        <button data-eco-contribute="${project.id}">Contribuir (escrow)</button>
        <button data-eco-cancel="${project.id}">Cancelar e devolver escrow</button></div>` : ''}
      </div>`).join('') || '<p class="online-note">Nenhum projeto ambiental ainda.</p>'}
    <div class="section-title">Novo projeto</div>
    <label class="field-label">Região</label>
    <select class="online-input" id="eco-project-civ">${(eco.regions || [])
      .map((region) => `<option value="${region.civId}">${esc(region.region)} (${esc(region.civName)}, simulada)</option>`).join('')}</select>
    <label class="field-label">Tipo</label>
    <select class="online-input" id="eco-project-kind">${Object.entries(eco.projectKinds || {})
      .map(([id, def]) => `<option value="${id}">${esc(def.name)} — ${esc(def.desc)}</option>`).join('')}</select>
    <input class="online-input" id="eco-project-title" maxlength="80" placeholder="Ex.: Reflorestar o vale">
    <label class="field-label">Meta (moedas)</label>
    <input class="online-input" id="eco-project-goal" type="number" min="1000" value="100000">
    <div class="online-row"><button class="act-btn primary" id="eco-project-create">Abrir projeto</button></div>
    </div>`;
  html += `<div class="online-card"><h3>🛡️ Áreas protegidas</h3>
    ${(d.protectedAreas || []).map((area) => `<div class="manager-card"><div class="head"><div>
      <div class="name">${esc(area.kindLabel)}</div>
      <div class="desc">+${area.share}% protegido · limite econômico local −${area.econLimitPct}% declarado</div>
      </div></div><div class="actions">
      <button data-eco-remove="${area.id}">Remover proteção</button></div></div>`).join('')
      || '<p class="online-note">Nenhuma área protegida sua ainda.</p>'}
    <label class="field-label">Região</label>
    <select class="online-input" id="eco-protected-civ">${(eco.regions || [])
      .map((region) => `<option value="${region.civId}">${esc(region.region)} (${esc(region.civName)}, simulada)</option>`).join('')}</select>
    <label class="field-label">Tipo (custo sai da cidade sincronizada)</label>
    <select class="online-input" id="eco-protected-kind">${Object.entries(eco.protectedKinds || {})
      .map(([id, def]) => `<option value="${id}">${esc(def.name)} — 🪙 ${fmt(def.coins)} · +${def.share}% · limite −${def.econLimitPct}%</option>`).join('')}</select>
    <div class="online-row"><button class="act-btn primary" id="eco-protected-create">Criar área protegida</button></div>
    </div>`;
  onlineTabBody(html);
  $('eco-ranking-optin').onchange = (event) => act(
    onlineClient.api('/api/ecosystems/ranking', { method: 'POST',
      body: { optIn: event.target.checked } }), 'Preferência salva.');
  $('eco-project-create').onclick = async () => {
    await onlineSyncNow();
    act(onlineClient.api('/api/ecosystems/projects', { method: 'POST', body: {
      civId: $('eco-project-civ').value, kind: $('eco-project-kind').value,
      title: $('eco-project-title').value,
      goalCoins: Number($('eco-project-goal').value) || 0,
      idempotencyKey: makeIdempotencyKey('eco-project') } }),
    'Projeto ambiental aberto! 🌿');
  };
  document.querySelectorAll('[data-eco-contribute]').forEach((btn) => {
    btn.onclick = async () => {
      await onlineSyncNow();
      act(onlineClient.api(
        `/api/ecosystems/projects/${btn.dataset.ecoContribute}/contribute`,
        { method: 'POST', body: {
          coins: Number($(`eco-contrib-${btn.dataset.ecoContribute}`).value) || 0,
          idempotencyKey: makeIdempotencyKey('eco-contrib') } }),
      'Contribuição registrada em escrow.');
    };
  });
  document.querySelectorAll('[data-eco-cancel]').forEach((btn) => {
    btn.onclick = () => act(onlineClient.api(
      `/api/ecosystems/projects/${btn.dataset.ecoCancel}/cancel`,
      { method: 'POST', body: {} }), 'Escrow devolvido.');
  });
  $('eco-protected-create').onclick = async () => {
    await onlineSyncNow();
    act(onlineClient.api('/api/ecosystems/protected-areas', { method: 'POST',
      body: { civId: $('eco-protected-civ').value,
        kind: $('eco-protected-kind').value,
        idempotencyKey: makeIdempotencyKey('eco-protected') } }),
    'Área protegida criada! 🛡️');
  };
  document.querySelectorAll('[data-eco-remove]').forEach((btn) => {
    btn.onclick = () => act(onlineClient.api(
      `/api/ecosystems/protected-areas/${btn.dataset.ecoRemove}/remove`,
      { method: 'POST', body: {} }), 'Proteção removida (sem reembolso).');
  });
}


// Fase 17: sociedade/cultura/desenvolvimento humano no servidor.
async function onlineRenderHuman17() {
  const esc = onlineEsc;
  let r;
  try {
    r = await onlineClient.api('/api/human-development/overview');
  } catch {
    r = { ok: false, offline: true, status: 0, error: 'Servidor indisponível.' };
  }
  if (!r.ok || !r.data || !r.data.me) {
    const msg = r.status === 404
      ? '👥 Este servidor ainda não tem sociedade avançada (Fase 17). Nada foi inventado aqui.'
      : r.status === 401 || r.status === 403
        ? '🔑 Entre (pode ser como convidado) na aba 👤 Conta para investir em desenvolvimento humano.'
        : '👥 Servidor indisponível agora. O espelho offline continua no Painel Global 🌍 (aba 👥 Sociedade & cultura).';
    onlineTabBody(`<div class="online-card"><h3>👥 Sociedade & cultura</h3>
      <p>${esc(msg)}</p>
      <div class="online-row"><button class="act-btn primary" id="hum17-retry">Tentar de novo</button>
      <button class="act-btn" id="hum17-account">👤 Ir para a conta</button></div></div>`);
    $('hum17-retry').onclick = () => onlineRender();
    $('hum17-account').onclick = () => { onlineTab = 'conta'; onlineRender(); };
    return;
  }
  const d = r.data;
  const hum = d.humanDevelopment || {};
  const idx = hum.indices || {};
  const act = async (promise, successMsg) => {
    const result = await promise;
    if (result.ok) { toast(successMsg, 5000); onlineRender(); }
    else toast(result.error || 'Não foi possível.', 5000);
  };
  let html = `<div class="online-card"><h3>👥 Sociedade & cultura (servidor)</h3>
    <p>Sociedade, cultura e desenvolvimento humano das 6 civilizações
    <b>simuladas</b> evoluem no servidor: educação, saúde, trabalho com
    automação e requalificação, turismo, participação popular e crenças
    fictícias opcionais sem privilégio — por regras determinísticas.</p>
    ${d.honestyNote ? `<p class="online-note">${esc(d.honestyNote)}</p>` : ''}
    <p>📈 Desenvolvimento humano <b>${Math.round(idx.development || 0)}</b>
    · 🎓 educação <b>${Math.round(idx.education || 0)}</b>
    · 🏥 saúde <b>${Math.round(idx.health || 0)}</b>
    · 🎭 cultura <b>${Math.round(idx.culture || 0)}</b>
    · 🧳 turismo <b>${Math.round(idx.tourism || 0)}</b>
    · confiança <b>${Math.round(idx.trust || 0)}</b>
    · mobilidade <b>${Math.round(idx.mobility || 0)}</b>
    · expectativa de vida <b>${Math.round(idx.lifeExpectancy || 0)} anos</b><br>
    <span class="online-note">${esc(hum.developmentFormula || '')}</span><br>
    <span class="online-note">${(hum.causes || []).map(esc).join(' ')}</span></p>
    <p>🏅 Meu prestígio social: <b>${fmt(d.me.prestige)}</b>
    ${d.me.hasSyncedCity ? `· cidade sincronizada: 🪙 ${fmt(d.me.coins)}`
      : '· ⚠️ sincronize sua cidade (aba 👤 Conta) p/ investir'}</p>
    <label class="online-check"><input type="checkbox" id="hum17-ranking-optin" ${d.me.rankingOptIn ? 'checked' : ''}>
      Aparecer no ranking público de prestígio social</label>
    ${(d.ranking || []).length ? `<div class="section-title">🏆 Ranking social (opt-in)</div>
      <ul>${d.ranking.map((row, i) => `<li>${i + 1}. <b>${esc(row.name)}</b>${row.mine ? ' (você)' : ''} · 🏅 ${fmt(row.prestige)}</li>`).join('')}</ul>` : ''}
    </div>`;
  html += `<div class="online-card"><h3>🌍 Civilizações (simuladas): cultura e sociedade</h3>
    ${(hum.civilizations || []).map((c) => `<div class="manager-card"><div class="head"><div>
      <div class="name">${esc(c.symbol)} ${esc(c.civName)} <small>(simulada)</small> · desenvolvimento <b>${Math.round(c.indices.development)}</b></div>
      <div class="desc">Capital ${esc(c.capital)} · língua ${esc(c.language)} · 🎪 ${esc(c.festival)} · 🗿 ${esc(c.monument)}<br>
      🍽️ ${esc(c.gastronomy)} · 🎨 ${esc(c.arts)} · 🎵 ${esc(c.music)}<br>
      🎓 educação ${Math.round(c.indices.education)} · 🏥 saúde ${Math.round(c.indices.health)}
      · 🎭 cultura ${Math.round(c.indices.culture)} · 🧳 turismo ${Math.round(c.indices.tourism)}
      · confiança ${Math.round(c.indices.trust)} · mobilidade ${Math.round(c.indices.mobility)}
      · desemprego tecnológico ${Math.round(c.indices.techUnemployment)}%<br>
      🕊️ ${esc(c.belief.recognizedName || 'Plural')} — ${esc(c.belief.note)}<br>
      <span class="online-note">${(c.causes || []).map(esc).join(' · ')}</span></div>
      </div></div></div>`).join('')}
    </div>`;
  html += `<div class="online-card"><h3>👥 Projetos sociais e culturais (escrow)</h3>
    ${(d.projects || []).map((project) => `<div class="manager-card"><div class="head"><div>
      <div class="name">${esc(project.title)} · ${esc(project.kindLabel)}</div>
      <div class="desc">Status <b>${esc(project.status)}</b> · meta 🪙 ${fmt(project.goalCoins)}
      · financiado 🪙 ${fmt(project.fundedCoins)} (${project.progressPct}%)<br>
      <span class="online-note">${esc(project.note)}</span></div></div></div>
      ${project.status === 'open' ? `<div class="actions">
        <input class="online-input" type="number" min="1" value="20000" id="hum17-contrib-${project.id}" style="max-width:130px">
        <button data-hum17-contribute="${project.id}">Contribuir (escrow)</button>
        <button data-hum17-cancel="${project.id}">Cancelar e devolver escrow</button></div>` : ''}
      </div>`).join('') || '<p class="online-note">Nenhum projeto social ainda.</p>'}
    <div class="section-title">Novo projeto</div>
    <label class="field-label">Civilização (simulada)</label>
    <select class="online-input" id="hum17-project-civ">${(hum.civilizations || [])
      .map((c) => `<option value="${c.civId}">${esc(c.civName)} (simulada)</option>`).join('')}</select>
    <label class="field-label">Tipo</label>
    <select class="online-input" id="hum17-project-kind">${Object.entries(hum.projectKinds || {})
      .map(([id, def]) => `<option value="${id}">${esc(def.name)} — ${esc(def.desc)}</option>`).join('')}</select>
    <input class="online-input" id="hum17-project-title" maxlength="80" placeholder="Ex.: Bolsas técnicas para o vale">
    <label class="field-label">Meta (moedas)</label>
    <input class="online-input" id="hum17-project-goal" type="number" min="1000" value="100000">
    <div class="online-row"><button class="act-btn primary" id="hum17-project-create">Abrir projeto</button></div>
    </div>`;
  onlineTabBody(html);
  $('hum17-ranking-optin').onchange = (event) => act(
    onlineClient.api('/api/human-development/ranking', { method: 'POST',
      body: { optIn: event.target.checked } }), 'Preferência salva.');
  $('hum17-project-create').onclick = async () => {
    await onlineSyncNow();
    act(onlineClient.api('/api/human-development/projects', { method: 'POST', body: {
      civId: $('hum17-project-civ').value, kind: $('hum17-project-kind').value,
      title: $('hum17-project-title').value,
      goalCoins: Number($('hum17-project-goal').value) || 0,
      idempotencyKey: makeIdempotencyKey('hum17-project') } }),
    'Projeto social aberto! 👥');
  };
  document.querySelectorAll('[data-hum17-contribute]').forEach((btn) => {
    btn.onclick = async () => {
      await onlineSyncNow();
      act(onlineClient.api(
        `/api/human-development/projects/${btn.dataset.hum17Contribute}/contribute`,
        { method: 'POST', body: {
          coins: Number($(`hum17-contrib-${btn.dataset.hum17Contribute}`).value) || 0,
          idempotencyKey: makeIdempotencyKey('hum17-contrib') } }),
      'Contribuição registrada em escrow.');
    };
  });
  document.querySelectorAll('[data-hum17-cancel]').forEach((btn) => {
    btn.onclick = () => act(onlineClient.api(
      `/api/human-development/projects/${btn.dataset.hum17Cancel}/cancel`,
      { method: 'POST', body: {} }), 'Escrow devolvido.');
  });
}


// Fase 18: tecnologias do futuro no servidor.
async function onlineRenderFuture18() {
  const esc = onlineEsc;
  let r;
  try {
    r = await onlineClient.api('/api/future-technologies/overview');
  } catch {
    r = { ok: false, offline: true, status: 0, error: 'Servidor indisponível.' };
  }
  if (!r.ok || !r.data || !r.data.me) {
    const msg = r.status === 404
      ? '🚀 Este servidor ainda não tem tecnologias do futuro (Fase 18). Nada foi inventado aqui.'
      : r.status === 401 || r.status === 403
        ? '🔑 Entre (pode ser como convidado) na aba 👤 Conta para investir em tecnologias do futuro.'
        : '🚀 Servidor indisponível agora. O espelho offline continua no Painel Global 🌍 (aba 🚀 Futuro).';
    onlineTabBody(`<div class="online-card"><h3>🚀 Tecnologias do futuro</h3>
      <p>${esc(msg)}</p>
      <div class="online-row"><button class="act-btn primary" id="fut18-retry">Tentar de novo</button>
      <button class="act-btn" id="fut18-account">👤 Ir para a conta</button></div></div>`);
    $('fut18-retry').onclick = () => onlineRender();
    $('fut18-account').onclick = () => { onlineTab = 'conta'; onlineRender(); };
    return;
  }
  const d = r.data;
  const fut = d.futureTechnologies || {};
  const idx = fut.indices || {};
  const act = async (promise, successMsg) => {
    const result = await promise;
    if (result.ok) { toast(successMsg, 5000); onlineRender(); }
    else toast(result.error || 'Não foi possível.', 5000);
  };
  let html = `<div class="online-card"><h3>🚀 Tecnologias do futuro (servidor)</h3>
    <p>As 6 civilizações <b>simuladas</b> pesquisam IA supervisionada,
    robótica, biotecnologia fictícia/abstrata, computação, energia futura,
    indústria, transporte e cidades do futuro — por regras determinísticas,
    sem retirar controle estratégico de ninguém e sem gastar gemas.</p>
    ${d.honestyNote ? `<p class="online-note">${esc(d.honestyNote)}</p>` : ''}
    <p>📈 Índice tecnológico <b>${Math.round(idx.techIndex || 0)}</b>
    · 🤖 IA <b>${Math.round(idx.ai || 0)}</b>
    · 🦾 robótica <b>${Math.round(idx.robotics || 0)}</b>
    · 🧬 biotecnologia <b>${Math.round(idx.biotech || 0)}</b>
    · 💻 computação <b>${Math.round(idx.computing || 0)}</b>
    · ⚡ energia <b>${Math.round(idx.energyFuture || 0)}</b>
    · deslocamento <b>${Math.round(idx.laborDisplacement || 0)}%</b><br>
    <span class="online-note">${esc(fut.techFormula || '')}</span><br>
    <span class="online-note">${(fut.causes || []).map(esc).join(' ')}</span></p>
    <p>🏅 Meu prestígio tecnológico: <b>${fmt(d.me.prestige)}</b>
    ${d.me.hasSyncedCity ? `· cidade sincronizada: 🪙 ${fmt(d.me.coins)}`
      : '· ⚠️ sincronize sua cidade (aba 👤 Conta) p/ investir'}</p>
    <label class="online-check"><input type="checkbox" id="fut18-ranking-optin" ${d.me.rankingOptIn ? 'checked' : ''}>
      Aparecer no ranking público de prestígio tecnológico</label>
    ${(d.ranking || []).length ? `<div class="section-title">🏆 Ranking tecnológico (opt-in)</div>
      <ul>${d.ranking.map((row, i) => `<li>${i + 1}. <b>${esc(row.name)}</b>${row.mine ? ' (você)' : ''} · 🏅 ${fmt(row.prestige)}</li>`).join('')}</ul>` : ''}
    </div>`;
  html += `<div class="online-card"><h3>♾️ Novas eras e civilizações (simuladas)</h3>
    ${(fut.eras || []).map((era) => `<p>${era.emoji} <b>${esc(era.name)}</b>
      — ${esc(era.desc)}<br><span class="online-note">${esc(era.identity)}</span></p>`).join('')}
    ${(fut.civilizations || []).map((c) => `<div class="manager-card"><div class="head"><div>
      <div class="name">${esc(c.civName)} <small>(simulada)</small> · índice <b>${Math.round(c.indices.techIndex)}</b></div>
      <div class="desc">Capital ${esc(c.capital)} · ${esc(c.eraName)}<br>
      🤖 IA ${Math.round(c.indices.ai)} · 🦾 robótica ${Math.round(c.indices.robotics)}
      · 🧬 biotecnologia ${Math.round(c.indices.biotech)}
      · 💻 computação ${Math.round(c.indices.computing)}
      · ⚡ energia ${Math.round(c.indices.energyFuture)}
      · 🏭 indústria ${Math.round(c.indices.industryFuture)}
      · 🚄 transporte ${Math.round(c.indices.transportFuture)}
      · 🌆 urbanismo ${Math.round(c.indices.urbanFuture)}<br>
      Sistemas implantados: ${c.systemsDeployed} · energia
      ${Math.round(c.energy.supply)}/${Math.round(c.energy.demand)}
      (${Math.round(c.energy.shortageFactor * 100)}%)<br>
      Ramos: ${c.branches.map((b) => `${esc(b.name)} ${b.level}/5`).join(' · ')}<br>
      <span class="online-note">${(c.causes || []).map(esc).join(' · ')}</span></div>
      </div></div></div>`).join('')}
    </div>`;
  html += `<div class="online-card"><h3>🚀 Projetos tecnológicos conjuntos (escrow)</h3>
    ${(d.projects || []).map((project) => `<div class="manager-card"><div class="head"><div>
      <div class="name">${esc(project.title)} · ${esc(project.kindLabel)}</div>
      <div class="desc">Status <b>${esc(project.status)}</b> · meta 🪙 ${fmt(project.goalCoins)}
      · financiado 🪙 ${fmt(project.fundedCoins)} (${project.progressPct}%)<br>
      <span class="online-note">${esc(project.note)}</span></div></div></div>
      ${project.status === 'open' ? `<div class="actions">
        <input class="online-input" type="number" min="1" value="20000" id="fut18-contrib-${project.id}" style="max-width:130px">
        <button data-fut18-contribute="${project.id}">Contribuir (escrow)</button>
        <button data-fut18-cancel="${project.id}">Cancelar e devolver escrow</button></div>` : ''}
      </div>`).join('') || '<p class="online-note">Nenhum projeto tecnológico ainda.</p>'}
    <div class="section-title">Novo projeto</div>
    <label class="field-label">Civilização (simulada)</label>
    <select class="online-input" id="fut18-project-civ">${(fut.civilizations || [])
      .map((c) => `<option value="${c.civId}">${esc(c.civName)} (simulada)</option>`).join('')}</select>
    <label class="field-label">Tipo</label>
    <select class="online-input" id="fut18-project-kind">${Object.entries(fut.projectKinds || {})
      .map(([id, def]) => `<option value="${id}">${esc(def.name)} — ${esc(def.desc)}</option>`).join('')}</select>
    <input class="online-input" id="fut18-project-title" maxlength="80" placeholder="Ex.: Robótica com transição justa">
    <label class="field-label">Meta (moedas)</label>
    <input class="online-input" id="fut18-project-goal" type="number" min="1000" value="100000">
    <div class="online-row"><button class="act-btn primary" id="fut18-project-create">Abrir projeto</button></div>
    </div>`;
  onlineTabBody(html);
  $('fut18-ranking-optin').onchange = (event) => act(
    onlineClient.api('/api/future-technologies/ranking', { method: 'POST',
      body: { optIn: event.target.checked } }), 'Preferência salva.');
  $('fut18-project-create').onclick = async () => {
    await onlineSyncNow();
    act(onlineClient.api('/api/future-technologies/projects', { method: 'POST', body: {
      civId: $('fut18-project-civ').value, kind: $('fut18-project-kind').value,
      title: $('fut18-project-title').value,
      goalCoins: Number($('fut18-project-goal').value) || 0,
      idempotencyKey: makeIdempotencyKey('fut18-project') } }),
    'Projeto tecnológico aberto! 🚀');
  };
  document.querySelectorAll('[data-fut18-contribute]').forEach((btn) => {
    btn.onclick = async () => {
      await onlineSyncNow();
      act(onlineClient.api(
        `/api/future-technologies/projects/${btn.dataset.fut18Contribute}/contribute`,
        { method: 'POST', body: {
          coins: Number($(`fut18-contrib-${btn.dataset.fut18Contribute}`).value) || 0,
          idempotencyKey: makeIdempotencyKey('fut18-contrib') } }),
      'Contribuição registrada em escrow.');
    };
  });
  document.querySelectorAll('[data-fut18-cancel]').forEach((btn) => {
    btn.onclick = () => act(onlineClient.api(
      `/api/future-technologies/projects/${btn.dataset.fut18Cancel}/cancel`,
      { method: 'POST', body: {} }), 'Escrow devolvido.');
  });
}

// Fase 19: universo vivo no servidor (organizações, programas coletivos
// com escrow, votação anti-manipulação e personalização sem vantagem).
async function onlineRenderUniverse19() {
  const esc = onlineEsc;
  let r;
  try {
    r = await onlineClient.api('/api/universe/overview');
  } catch {
    r = { ok: false, offline: true, status: 0, error: 'Servidor indisponível.' };
  }
  if (!r.ok || !r.data || !r.data.me) {
    const msg = r.status === 404
      ? '🌌 Este servidor ainda não tem o universo vivo (Fase 19). Nada foi inventado aqui.'
      : r.status === 401 || r.status === 403
        ? '🔑 Entre (pode ser como convidado) na aba 👤 Conta para participar do universo vivo.'
        : '🌌 Servidor indisponível agora. O espelho offline continua no Painel Global 🌍 (aba 🌌 Universo).';
    onlineTabBody(`<div class="online-card"><h3>🌌 Universo vivo</h3>
      <p>${esc(msg)}</p>
      <div class="online-row"><button class="act-btn primary" id="uni19-retry">Tentar de novo</button>
      <button class="act-btn" id="uni19-account">👤 Ir para a conta</button></div></div>`);
    $('uni19-retry').onclick = () => onlineRender();
    $('uni19-account').onclick = () => { onlineTab = 'conta'; onlineRender(); };
    return;
  }
  const d = r.data;
  const uni = d.universe || {};
  const act = async (promise, successMsg) => {
    const result = await promise;
    if (result.ok) { toast(successMsg, 5000); onlineRender(); }
    else toast(result.error || 'Não foi possível.', 5000);
  };
  let html = `<div class="online-card"><h3>🌌 Universo vivo (servidor)</h3>
    <p>As civilizações <b>simuladas</b> evoluem na ausência, com história
    dinâmica, acontecimentos emergentes com causa, organizações globais e
    inteligência estratégica — por regras determinísticas, sem destruição
    permanente.</p>
    ${d.honestyNote ? `<p class="online-note">${esc(d.honestyNote)}</p>` : ''}
    <p>📈 Vitalidade média <b>${Math.round((uni.global || {}).vitality || 0)}</b>
    · 👥 população simulada <b>${fmt((uni.global || {}).population || 0)}</b>
    · 📜 ${uni.historyCount || 0} acontecimentos
    · 🏆 seu prestígio do universo: <b>${d.me.prestige}</b></p>
    ${(uni.civilizations || []).map((c) => `<p>${c.emoji} <b>${esc(c.name)}</b>
      — ${esc(c.phaseName)} · vitalidade ${Math.round(c.vitality)}
      (pico ${Math.round(c.peakVitality)}) · forte ${esc(c.strongest.name)}
      · fraca ${esc(c.weakest.name)}${c.recovery && c.recovery.active
        ? ` · 🛠️ recuperação ${Math.round(c.recovery.progress)}%` : ''}</p>`).join('')}
    ${uni.intelligence ? `<p class="online-note">🧠 Desigualdade ${uni.intelligence.inequality}
      · desequilíbrio ambiental ${uni.intelligence.envSpread}
      · líder tecnológico ${esc(uni.intelligence.techTrend.leader)}<br>
      ${uni.intelligence.systemicRisks.map((x) => esc(x)).join('<br>')}</p>` : ''}
    </div>`;
  html += `<div class="online-card"><h3>🌐 Organizações globais</h3>`
    + (uni.organizations || []).map((org) => {
      const member = (d.me.memberships || []).includes(org.id);
      const res = org.resolution;
      return `<p><b>${esc(org.name)}</b> ${member ? '✅ membro' : ''}
        · indicador ${Math.round(org.indicator)}
        · programa ${org.programProgressPct}% de 🪙 ${fmt(org.program.goal)}
        ${res ? `<br>🗳️ "${esc(res.title)}" — ${res.result ? `resultado: ${esc(res.result)}` : `votação aberta (sim ${res.playerYes} · não ${res.playerNo} de jogadores)`}` : ''}
        <br><span class="online-note">${esc(org.antiManipulation)}</span></p>
        <div class="online-row">
        ${member
          ? `${res && !res.result ? `<button class="act-btn primary" data-uni19-vote-yes="${org.id}">🗳️ Votar sim</button>
             <button class="act-btn" data-uni19-vote-no="${org.id}">Votar não</button>` : ''}
             <button class="act-btn" data-uni19-new-program="${org.id}">➕ Programa coletivo (meta 🪙 20.000)</button>
             <button class="act-btn" data-uni19-leave="${org.id}">Sair</button>`
          : `<button class="act-btn primary" data-uni19-join="${org.id}">Aderir</button>`}
        </div>`;
    }).join('') + `</div>`;
  if ((d.programs || []).length) {
    html += `<div class="online-card"><h3>🤝 Programas coletivos (escrow)</h3>`
      + d.programs.map((prog) => `<p><b>${esc(prog.title)}</b>
        (${esc(prog.orgName)}) — ${prog.progressPct}% de 🪙 ${fmt(prog.goalCoins)}
        · ${prog.contributors} contribuinte(s) · ${esc(prog.status)}
        <br><span class="online-note">${esc(prog.note)}</span></p>
        ${prog.status === 'open' ? `<div class="online-row">
          <button class="act-btn primary" data-uni19-contribute="${prog.id}">💰 Contribuir 🪙 5.000</button>
          ${prog.mine ? `<button class="act-btn" data-uni19-cancel="${prog.id}">Cancelar (reembolso)</button>` : ''}
        </div>` : ''}`).join('') + `</div>`;
  }
  html += `<div class="online-card"><h3>📜 Linha do tempo recente</h3>`
    + (uni.timeline || []).slice(0, 15).map((h) =>
      `<p>• Ano ${h.year} — <b>${esc(h.title)}</b><br>
       <span class="online-note">${esc(h.body)}${h.cause ? ` Causa: ${esc(h.cause)}` : ''}</span></p>`).join('')
    + `</div>`;
  html += `<div class="online-card"><h3>🏆 Ranking do universo (opt-in)</h3>
    <p>${d.me.rankingOptIn ? 'Você aparece no ranking.' : 'Você está fora do ranking (privacidade padrão).'}</p>
    ${(d.ranking || []).map((row, i) => `<p>${i + 1}º ${esc(row.name)} — ${row.prestige} de prestígio${row.mine ? ' (você)' : ''}</p>`).join('')
      || '<p class="online-note">Ninguém no ranking ainda (~zero jogadores reais).</p>'}
    <div class="online-row"><button class="act-btn" id="uni19-ranking-toggle">
      ${d.me.rankingOptIn ? 'Sair do ranking' : 'Entrar no ranking'}</button></div>
    <p class="online-note">${esc(d.me.integrityNote || '')}</p></div>`;
  onlineTabBody(html);
  document.querySelectorAll('[data-uni19-join]').forEach((btn) => {
    btn.onclick = () => act(onlineClient.api(
      `/api/universe/organizations/${btn.dataset.uni19Join}/join`,
      { method: 'POST', body: {} }), 'Adesão registrada! 🌐');
  });
  document.querySelectorAll('[data-uni19-leave]').forEach((btn) => {
    btn.onclick = () => act(onlineClient.api(
      `/api/universe/organizations/${btn.dataset.uni19Leave}/leave`,
      { method: 'POST', body: {} }), 'Você saiu da organização.');
  });
  document.querySelectorAll('[data-uni19-vote-yes]').forEach((btn) => {
    btn.onclick = () => act(onlineClient.api(
      `/api/universe/resolutions/${btn.dataset.uni19VoteYes}/vote`,
      { method: 'POST', body: { approve: true } }), 'Voto registrado! 🗳️');
  });
  document.querySelectorAll('[data-uni19-vote-no]').forEach((btn) => {
    btn.onclick = () => act(onlineClient.api(
      `/api/universe/resolutions/${btn.dataset.uni19VoteNo}/vote`,
      { method: 'POST', body: { approve: false } }), 'Voto registrado! 🗳️');
  });
  document.querySelectorAll('[data-uni19-new-program]').forEach((btn) => {
    btn.onclick = () => act(onlineClient.api('/api/universe/programs', {
      method: 'POST',
      body: { orgId: btn.dataset.uni19NewProgram,
        title: 'Programa coletivo do universo', goalCoins: 20000,
        idempotencyKey: makeIdempotencyKey() },
    }), 'Programa coletivo aberto! 🤝');
  });
  document.querySelectorAll('[data-uni19-contribute]').forEach((btn) => {
    btn.onclick = () => act(onlineClient.api(
      `/api/universe/programs/${btn.dataset.uni19Contribute}/contribute`,
      { method: 'POST', body: { coins: 5000,
        idempotencyKey: makeIdempotencyKey() } }),
    'Contribuição em escrow registrada! 💰');
  });
  document.querySelectorAll('[data-uni19-cancel]').forEach((btn) => {
    btn.onclick = () => act(onlineClient.api(
      `/api/universe/programs/${btn.dataset.uni19Cancel}/cancel`,
      { method: 'POST', body: {} }), 'Programa cancelado e escrow devolvido.');
  });
  const toggle = $('uni19-ranking-toggle');
  if (toggle) {
    toggle.onclick = () => act(onlineClient.api('/api/universe/ranking', {
      method: 'POST', body: { optIn: !d.me.rankingOptIn },
    }), 'Preferência de ranking salva.');
  }
}

// Fase 20: expansão cósmica no servidor (cartografia com privacidade/
// opt-in, competição regulada com escrow/idempotência, regiões e
// interesse das civilizações simuladas rotuladas).
async function onlineRenderExpansion20() {
  const esc = onlineEsc;
  let r;
  try {
    r = await onlineClient.api('/api/expansion/overview');
  } catch {
    r = { ok: false, offline: true, status: 0, error: 'Servidor indisponível.' };
  }
  if (!r.ok || !r.data || !r.data.me) {
    const msg = r.status === 404
      ? '🧭 Este servidor ainda não tem a expansão cósmica (Fase 20). Nada foi inventado aqui.'
      : r.status === 401 || r.status === 403
        ? '🔑 Entre (pode ser como convidado) na aba 👤 Conta para participar da expansão cósmica.'
        : '🧭 Servidor indisponível agora. A expansão offline continua no Painel Global 🌍 (aba 🧭 Expansão cósmica).';
    onlineTabBody(`<div class="online-card"><h3>🧭 Expansão cósmica</h3>
      <p>${esc(msg)}</p>
      <div class="online-row"><button class="act-btn primary" id="exp20-retry">Tentar de novo</button>
      <button class="act-btn" id="exp20-account">👤 Ir para a conta</button></div></div>`);
    $('exp20-retry').onclick = () => onlineRender();
    $('exp20-account').onclick = () => { onlineTab = 'conta'; onlineRender(); };
    return;
  }
  const d = r.data;
  const exp = d.expansion || {};
  const act = async (promise, successMsg) => {
    const result = await promise;
    if (result.ok) { toast(successMsg, 5000); onlineRender(); }
    else toast(result.error || 'Não foi possível.', 5000);
  };
  let html = `<div class="online-card"><h3>🧭 Expansão cósmica (servidor)</h3>
    <p>Regiões interestelares fictícias disputadas de forma <b>regulada</b>
    com civilizações <b>simuladas</b> rotuladas: reivindicação, janela de
    exploração, mediação e administração compartilhada — sem conflito
    injusto nem roubo de progresso.</p>
    ${d.honestyNote ? `<p class="online-note">${esc(d.honestyNote)}</p>` : ''}
    <p>🏆 Seu prestígio da expansão: <b>${d.me.prestige}</b>
    · 🗺️ compartilhamento do mapa: <b>${d.me.shareOptIn ? 'ligado (opt-in)' : 'desligado (privacidade padrão)'}</b>
    · ranking: <b>${d.me.rankingOptIn ? 'você aparece' : 'fora (privacidade padrão)'}</b></p>
    <div class="online-row">
      <button class="act-btn" id="exp20-share-toggle">${d.me.shareOptIn ? 'Desligar compartilhamento do mapa' : 'Ligar compartilhamento do mapa (opt-in)'}</button>
      <button class="act-btn" id="exp20-ranking-toggle">${d.me.rankingOptIn ? 'Sair do ranking' : 'Entrar no ranking (opt-in)'}</button>
    </div>
    <p class="online-note">${esc(exp.regulation || '')}</p></div>`;
  html += `<div class="online-card"><h3>🌌 Regiões e competição regulada</h3>`
    + (exp.regions || []).map((region) => {
      const myChart = (d.myCharts || []).find((c) => c.regionId === region.id);
      return `<p><b>${esc(region.name)}</b> (${esc(region.kind)} · ficção)
      · distância ${region.distance} · conhecimento coletivo ${Math.round(region.knowledge)}%
      · descobertas ${region.discoveries}
      ${region.leadingRival ? `<br>Rival líder: ${esc(region.leadingRival.name)} (simulada, interesse ${Math.round(region.leadingRival.interest)})` : ''}
      <br><span class="online-note">${esc(region.traits)} ${esc(region.opportunities)} Limitação: ${esc(region.limitations)}</span>
      ${myChart ? `<br>🗺️ Seu mapa: conhecimento ${myChart.knowledge}% · ${myChart.shared ? 'compartilhado (opt-in)' : 'privado'}` : ''}
      </p>
      <div class="online-row">
        <button class="act-btn" data-exp20-chart="${region.id}">🗺️ Registrar mapa (conhecimento 60)</button>
        <button class="act-btn" data-exp20-chart-share="${region.id}">🤝 Registrar e compartilhar</button>
      </div>
      <div class="online-row">
        ${Object.entries(exp.claimModes || {}).map(([mode, label]) =>
          `<button class="act-btn" data-exp20-claim="${region.id}:${mode}">${esc(label)} · escrow 🪙 20.000</button>`).join('')}
      </div>`;
    }).join('') + `</div>`;
  if ((d.sharedCharts || []).length) {
    html += `<div class="online-card"><h3>🤝 Mapas compartilhados com você (opt-in dos donos)</h3>`
      + d.sharedCharts.map((c) => `<p>🗺️ ${esc(c.regionId)} — conhecimento ${c.knowledge}% · de ${esc(c.ownerName)}</p>`).join('')
      + `</div>`;
  }
  if ((d.claims || []).length) {
    html += `<div class="online-card"><h3>⚖️ Regulações (escrow)</h3>`
      + d.claims.map((claim) => `<p><b>${esc(claim.modeName)}</b> em ${esc(claim.regionName)}
        contra ${esc(claim.rival)} (simulada) — sua fatia ${claim.playerShare}% · rival ${claim.rivalShare}%
        · escrow 🪙 ${fmt(claim.escrowCoins)} · ${esc(claim.status)}
        <br><span class="online-note">${esc(claim.note)}</span></p>
        ${claim.status === 'open' ? `<div class="online-row">
          <button class="act-btn primary" data-exp20-contribute="${claim.id}">💰 Contribuir 🪙 5.000</button>
          ${claim.mine ? `<button class="act-btn" data-exp20-cancel="${claim.id}">Cancelar (reembolso 90%)</button>` : ''}
        </div>` : ''}`).join('') + `</div>`;
  }
  html += `<div class="online-card"><h3>📜 Histórico da expansão</h3>`
    + ((exp.history || []).slice(0, 15).map((h) =>
      `<p>• Ano ${h.year} — <b>${esc(h.title)}</b><br>
       <span class="online-note">${esc(h.body)}</span></p>`).join('')
      || '<p class="online-note">Sem registros ainda.</p>')
    + `</div>`;
  html += `<div class="online-card"><h3>🏆 Ranking da expansão (opt-in)</h3>`
    + ((d.ranking || []).map((row, i) =>
      `<p>${i + 1}º ${esc(row.name)} — ${row.prestige} de prestígio${row.mine ? ' (você)' : ''}</p>`).join('')
      || '<p class="online-note">Ninguém no ranking ainda (~zero jogadores reais).</p>')
    + `</div>`;
  onlineTabBody(html);
  const privacy = (shareOptIn, rankingOptIn) => act(
    onlineClient.api('/api/expansion/privacy', {
      method: 'POST', body: { shareOptIn, rankingOptIn } }),
    'Privacidade salva.');
  $('exp20-share-toggle').onclick = () => privacy(
    !d.me.shareOptIn, d.me.rankingOptIn);
  $('exp20-ranking-toggle').onclick = () => privacy(
    d.me.shareOptIn, !d.me.rankingOptIn);
  document.querySelectorAll('[data-exp20-chart]').forEach((btn) => {
    btn.onclick = () => act(onlineClient.api('/api/expansion/chart', {
      method: 'POST',
      body: { regionId: btn.dataset.exp20Chart, knowledge: 60,
        shared: false, idempotencyKey: makeIdempotencyKey('exp20-chart') },
    }), 'Mapa registrado (privado). 🗺️');
  });
  document.querySelectorAll('[data-exp20-chart-share]').forEach((btn) => {
    btn.onclick = () => act(onlineClient.api('/api/expansion/chart', {
      method: 'POST',
      body: { regionId: btn.dataset.exp20ChartShare, knowledge: 60,
        shared: true, idempotencyKey: makeIdempotencyKey('exp20-chart') },
    }), 'Mapa compartilhado com opt-in. 🤝');
  });
  document.querySelectorAll('[data-exp20-claim]').forEach((btn) => {
    btn.onclick = async () => {
      const [regionId, mode] = btn.dataset.exp20Claim.split(':');
      await onlineSyncNow();
      act(onlineClient.api('/api/expansion/claims', {
        method: 'POST',
        body: { regionId, mode, coins: 20000,
          idempotencyKey: makeIdempotencyKey('exp20-claim') },
      }), 'Competição regulada registrada em escrow. ⚖️');
    };
  });
  document.querySelectorAll('[data-exp20-contribute]').forEach((btn) => {
    btn.onclick = async () => {
      await onlineSyncNow();
      act(onlineClient.api(
        `/api/expansion/claims/${btn.dataset.exp20Contribute}/contribute`,
        { method: 'POST', body: { coins: 5000,
          idempotencyKey: makeIdempotencyKey('exp20-contrib') } }),
      'Contribuição em escrow registrada. 💰');
    };
  });
  document.querySelectorAll('[data-exp20-cancel]').forEach((btn) => {
    btn.onclick = () => act(onlineClient.api(
      `/api/expansion/claims/${btn.dataset.exp20Cancel}/cancel`,
      { method: 'POST', body: {} }), 'Regulação cancelada e escrow devolvido (90%).');
  });
}

// Fase 22: construção colaborativa de megaconstruções no servidor
// (escrow, benefícios proporcionais, suspender/retomar/cancelar com
// regra declarada, ranking opt-in, NPCs simulados rotulados).
async function onlineRenderMega22() {
  const esc = onlineEsc;
  let r;
  try {
    r = await onlineClient.api('/api/megastructures/overview');
  } catch {
    r = { ok: false, offline: true, status: 0, error: 'Servidor indisponível.' };
  }
  if (!r.ok || !r.data || !r.data.me) {
    const msg = r.status === 404
      ? '🏗️ Este servidor ainda não tem as megaconstruções cósmicas (Fase 22). Nada foi inventado aqui.'
      : r.status === 401 || r.status === 403
        ? '🔑 Entre (pode ser como convidado) na aba 👤 Conta para participar da construção colaborativa.'
        : '🏗️ Servidor indisponível agora. As megaconstruções offline continuam no Painel Global 🌍 (aba 🏗️ Megaconstruções).';
    onlineTabBody(`<div class="online-card"><h3>🏗️ Megaconstruções</h3>
      <p>${esc(msg)}</p>
      <div class="online-row"><button class="act-btn primary" id="mega22-retry">Tentar de novo</button>
      <button class="act-btn" id="mega22-account">👤 Ir para a conta</button></div></div>`);
    $('mega22-retry').onclick = () => onlineRender();
    $('mega22-account').onclick = () => { onlineTab = 'conta'; onlineRender(); };
    return;
  }
  const d = r.data;
  const mg = d.megastructures || {};
  const act = async (promise, successMsg) => {
    const result = await promise;
    if (result.ok) { toast(successMsg, 5000); onlineRender(); }
    else toast(result.error || 'Não foi possível.', 5000);
  };
  let html = `<div class="online-card"><h3>🏗️ Megaconstruções cósmicas (servidor)</h3>
    <p>Construção colaborativa entre jogadores reais com <b>escrow</b>,
    benefícios <b>proporcionais às contribuições</b> e prestígio não
    comprável; civilizações concorrentes são <b>simuladas</b>
    rotuladas, no mesmo catálogo/tetos que você.</p>
    ${d.honestyNote ? `<p class="online-note">${esc(d.honestyNote)}</p>` : ''}
    <p>🏆 Seu prestígio: <b>${d.me.prestige}</b>
    · estágio do save: <b>${esc(d.me.declaredStageName)}</b>
    · estruturas concluídas (save): <b>${d.me.declaredBuilt || 0}</b>
    · ranking: <b>${d.me.rankingOptIn ? 'você aparece' : 'fora (privacidade padrão)'}</b></p>
    <div class="online-row">
      <button class="act-btn" id="mega22-ranking-toggle">${d.me.rankingOptIn ? 'Sair do ranking' : 'Entrar no ranking (opt-in)'}</button>
    </div>
    <p class="online-note">⚠️ ${esc(d.cancelRule || mg.cancelRule || '')}</p></div>`;
  html += `<div class="online-card"><h3>🏳️ Civilizações simuladas</h3>`
    + (mg.civilizations || []).map((civ) => `<p><b>${esc(civ.name)}</b> (simulada)
      — tecnologia ${civ.technology} · concluídas ${civ.builtCount}
      ${civ.built && civ.built.length ? `(${civ.built.map(esc).join(', ')})` : ''}
      ${civ.project ? `· em obra: ${esc(civ.project.name)} etapa ${civ.project.stage}` : ''}
      · prestígio ${civ.prestige}</p>`).join('')
    + `</div>`;
  html += `<div class="online-card"><h3>🤝 Criar megaconstrução colaborativa (escrow inicial 🪙 500.000)</h3>
    <div class="online-row">${Object.entries(mg.kinds || {})
      .map(([kind, def]) => `<button class="act-btn" data-mega22-create="${kind}">${esc(def.name)} · meta 🪙 ${fmt(def.goalCoins)}</button>`).join('')}</div>
    <p class="online-note">Meta coletiva = orçamento da estrutura. Concluir distribui prestígio proporcional e devolve o excedente; cancelar/expirar devolve 90% do escrow. ~Zero jogadores reais hoje: projetos começam vazios, sem fingir participantes.</p></div>`;
  if ((d.projects || []).length) {
    html += `<div class="online-card"><h3>🌐 Projetos colaborativos (escrow)</h3>`
      + d.projects.map((project) => `<p><b>${esc(project.title)}</b>
        (${esc(project.kindName)}) — escrow 🪙 ${fmt(project.escrowCoins)}
        de 🪙 ${fmt(project.goalCoins)} (${project.progressPct}%)
        · contribuintes ${project.contributors} · ${esc(project.status)}<br>
        <span class="online-note">Shares: ${(project.shares || []).map((sh) =>
          `${esc(sh.name)} ${sh.sharePct}%`).join(' · ') || '—'}<br>${esc(project.note)}</span></p>
        <div class="online-row">
          ${project.status === 'open' ? `<button class="act-btn primary" data-mega22-contribute="${project.id}">💰 Contribuir 🪙 250.000</button>` : ''}
          ${project.mine && project.status === 'open' ? `<button class="act-btn" data-mega22-suspend="${project.id}">Suspender</button>` : ''}
          ${project.mine && project.status === 'suspended' ? `<button class="act-btn primary" data-mega22-resume="${project.id}">Retomar</button>` : ''}
          ${project.mine && (project.status === 'open' || project.status === 'suspended')
            ? `<button class="act-btn" data-mega22-cancel="${project.id}">Cancelar (reembolso 90%)</button>` : ''}
        </div>`).join('') + `</div>`;
  }
  html += `<div class="online-card"><h3>📜 Histórico / legado simulado</h3>`
    + ((mg.history || []).slice(0, 15).map((h) =>
      `<p>• Ano ${h.year} — <b>${esc(h.title)}</b><br>
       <span class="online-note">${esc(h.body)}</span></p>`).join('')
      || '<p class="online-note">Sem registros ainda.</p>')
    + `</div>`;
  html += `<div class="online-card"><h3>🏆 Ranking de prestígio (opt-in)</h3>`
    + ((d.ranking || []).map((row, i) =>
      `<p>${i + 1}º ${esc(row.name)} — ${row.prestige} de prestígio · ${esc(row.stage)}${row.mine ? ' (você)' : ''}</p>`).join('')
      || '<p class="online-note">Ninguém no ranking ainda (~zero jogadores reais).</p>')
    + `</div>`;
  onlineTabBody(html);
  $('mega22-ranking-toggle').onclick = () => act(
    onlineClient.api('/api/megastructures/privacy', {
      method: 'POST',
      body: { rankingOptIn: !d.me.rankingOptIn,
        shareOptIn: d.me.shareOptIn } }),
    'Privacidade salva.');
  document.querySelectorAll('[data-mega22-create]').forEach((btn) => {
    btn.onclick = async () => {
      await onlineSyncNow();
      const def = (mg.kinds || {})[btn.dataset.mega22Create] || {};
      act(onlineClient.api('/api/megastructures/projects', {
        method: 'POST',
        body: { kind: btn.dataset.mega22Create, coins: 500000,
          goalCoins: def.goalCoins || 1000000,
          idempotencyKey: makeIdempotencyKey('mega22-project') },
      }), 'Megaconstrução colaborativa criada em escrow. 🏗️');
    };
  });
  document.querySelectorAll('[data-mega22-contribute]').forEach((btn) => {
    btn.onclick = async () => {
      await onlineSyncNow();
      act(onlineClient.api(
        `/api/megastructures/projects/${btn.dataset.mega22Contribute}/contribute`,
        { method: 'POST', body: { coins: 250000,
          idempotencyKey: makeIdempotencyKey('mega22-contrib') } }),
      'Contribuição em escrow registrada. 💰');
    };
  });
  for (const action of ['suspend', 'resume', 'cancel']) {
    document.querySelectorAll(`[data-mega22-${action}]`).forEach((btn) => {
      btn.onclick = () => act(onlineClient.api(
        `/api/megastructures/projects/${btn.dataset[`mega22${action[0].toUpperCase()}${action.slice(1)}`]}/${action}`,
        { method: 'POST', body: {} }),
      action === 'cancel'
        ? 'Projeto cancelado e escrow devolvido (90%).'
        : action === 'suspend' ? 'Projeto suspenso.' : 'Projeto retomado.');
    });
  }
}

// Fase 23: ciência colaborativa de fenômenos no servidor (escrow,
// divisão de custos/resultados/IP proporcional, suspender/retomar/
// cancelar com regra declarada, ranking opt-in, NPCs simulados).
async function onlineRenderPhen23() {
  const esc = onlineEsc;
  let r;
  try {
    r = await onlineClient.api('/api/phenomena/overview');
  } catch {
    r = { ok: false, offline: true, status: 0, error: 'Servidor indisponível.' };
  }
  if (!r.ok || !r.data || !r.data.me) {
    const msg = r.status === 404
      ? '🔭 Este servidor ainda não tem os fenômenos cósmicos (Fase 23). Nada foi inventado aqui.'
      : r.status === 401 || r.status === 403
        ? '🔑 Entre (pode ser como convidado) na aba 👤 Conta para participar da ciência colaborativa.'
        : '🔭 Servidor indisponível agora. Fenômenos/ciência offline continuam no Painel Global 🌍 (aba 🔭 Fenômenos & ciência).';
    onlineTabBody(`<div class="online-card"><h3>🔭 Fenômenos & ciência</h3>
      <p>${esc(msg)}</p>
      <div class="online-row"><button class="act-btn primary" id="phen23-retry">Tentar de novo</button>
      <button class="act-btn" id="phen23-account">👤 Ir para a conta</button></div></div>`);
    $('phen23-retry').onclick = () => onlineRender();
    $('phen23-account').onclick = () => { onlineTab = 'conta'; onlineRender(); };
    return;
  }
  const d = r.data;
  const ph = d.phenomena || {};
  const act = async (promise, successMsg) => {
    const result = await promise;
    if (result.ok) { toast(successMsg, 5000); onlineRender(); }
    else toast(result.error || 'Não foi possível.', 5000);
  };
  let html = `<div class="online-card"><h3>🔭 Fenômenos cósmicos & ciência colaborativa (servidor)</h3>
    <p>Projetos conjuntos entre jogadores reais com <b>escrow</b>,
    divisão transparente de <b>custos, resultados (prestígio +
    ciência + excedente) e propriedade intelectual fictícia</b>
    proporcional às contribuições; civilizações concorrentes são
    <b>simuladas</b> rotuladas, no mesmo catálogo/tetos que você.</p>
    ${d.honestyNote ? `<p class="online-note">${esc(d.honestyNote)}</p>` : ''}
    <p>🏆 Seu prestígio: <b>${d.me.prestige}</b>
    · estágio do save: <b>${esc(d.me.declaredStageName)}</b>
    · centros (save): <b>${d.me.declaredCenters || 0}</b>
    · descobertas raras (save): <b>${d.me.declaredDiscoveries || 0}</b>
    · pesquisas (save): <b>${d.me.declaredResearch || 0}</b>
    · ranking: <b>${d.me.rankingOptIn ? 'você aparece' : 'fora (privacidade padrão)'}</b></p>
    <div class="online-row">
      <button class="act-btn" id="phen23-ranking-toggle">${d.me.rankingOptIn ? 'Sair do ranking' : 'Entrar no ranking (opt-in)'}</button>
    </div>
    <p class="online-note">⚠️ ${esc(d.cancelRule || ph.cancelRule || '')}</p>
    <p class="online-note">📜 ${esc(d.ipRule || ph.ipRule || '')}</p></div>`;
  html += `<div class="online-card"><h3>🏳️ Civilizações simuladas</h3>`
    + (ph.civilizations || []).map((civ) => `<p><b>${esc(civ.name)}</b> (simulada)
      — tecnologia ${civ.technology} · centros ${civ.centers} · pesquisas ${civ.research}
      · descobertas ${civ.discoveries} · fenômenos conhecidos ${civ.phenomenaKnown}
      ${civ.project ? `· projeto conjunto: ${esc(civ.project.name)} etapa ${civ.project.stage}` : ''}
      · prestígio ${civ.prestige}</p>`).join('')
    + `</div>`;
  html += `<div class="online-card"><h3>🤝 Criar projeto de ciência colaborativa (escrow inicial 🪙 500.000)</h3>
    <div class="online-row">${Object.entries(ph.kinds || {})
      .map(([kind, def]) => `<button class="act-btn" data-phen23-create="${kind}">${esc(def.name)} · meta 🪙 ${fmt(def.goalCoins)} · +${fmt(def.science)} ciência</button>`).join('')}</div>
    <p class="online-note">Concluir divide prestígio, ciência e excedente nas shares (IP fictícia proporcional); cancelar/expirar devolve 90% do escrow. ~Zero jogadores reais hoje: projetos começam vazios, sem fingir participantes.</p></div>`;
  if ((d.projects || []).length) {
    html += `<div class="online-card"><h3>🌐 Projetos colaborativos (escrow)</h3>`
      + d.projects.map((project) => `<p><b>${esc(project.title)}</b>
        (${esc(project.kindName)}) — escrow 🪙 ${fmt(project.escrowCoins)}
        de 🪙 ${fmt(project.goalCoins)} (${project.progressPct}%)
        · contribuintes ${project.contributors} · ${esc(project.status)}
        · resultados: prestígio ${project.prestigeReward} + ciência ${fmt(project.scienceReward)} divididos<br>
        <span class="online-note">Shares/IP: ${(project.shares || []).map((sh) =>
          `${esc(sh.name)} ${sh.sharePct}%`).join(' · ') || '—'}<br>${esc(project.note)}</span></p>
        <div class="online-row">
          ${project.status === 'open' ? `<button class="act-btn primary" data-phen23-contribute="${project.id}">💰 Contribuir 🪙 250.000</button>` : ''}
          ${project.mine && project.status === 'open' ? `<button class="act-btn" data-phen23-suspend="${project.id}">Suspender</button>` : ''}
          ${project.mine && project.status === 'suspended' ? `<button class="act-btn primary" data-phen23-resume="${project.id}">Retomar</button>` : ''}
          ${project.mine && (project.status === 'open' || project.status === 'suspended')
            ? `<button class="act-btn" data-phen23-cancel="${project.id}">Cancelar (reembolso 90%)</button>` : ''}
        </div>`).join('') + `</div>`;
  }
  html += `<div class="online-card"><h3>📜 Histórico científico simulado</h3>`
    + ((ph.history || []).slice(0, 15).map((h) =>
      `<p>• Ano ${h.year} — <b>${esc(h.title)}</b><br>
       <span class="online-note">${esc(h.body)}</span></p>`).join('')
      || '<p class="online-note">Sem registros ainda.</p>')
    + `</div>`;
  html += `<div class="online-card"><h3>🏆 Ranking de prestígio científico (opt-in)</h3>`
    + ((d.ranking || []).map((row, i) =>
      `<p>${i + 1}º ${esc(row.name)} — ${row.prestige} de prestígio · ${esc(row.stage)}${row.mine ? ' (você)' : ''}</p>`).join('')
      || '<p class="online-note">Ninguém no ranking ainda (~zero jogadores reais).</p>')
    + `</div>`;
  onlineTabBody(html);
  $('phen23-ranking-toggle').onclick = () => act(
    onlineClient.api('/api/phenomena/privacy', {
      method: 'POST',
      body: { rankingOptIn: !d.me.rankingOptIn,
        shareOptIn: d.me.shareOptIn } }),
    'Privacidade salva.');
  document.querySelectorAll('[data-phen23-create]').forEach((btn) => {
    btn.onclick = async () => {
      await onlineSyncNow();
      const def = (ph.kinds || {})[btn.dataset.phen23Create] || {};
      act(onlineClient.api('/api/phenomena/projects', {
        method: 'POST',
        body: { kind: btn.dataset.phen23Create, coins: 500000,
          goalCoins: def.goalCoins || 1000000,
          idempotencyKey: makeIdempotencyKey('phen23-project') },
      }), 'Projeto de ciência colaborativa criado em escrow. 🔭');
    };
  });
  document.querySelectorAll('[data-phen23-contribute]').forEach((btn) => {
    btn.onclick = async () => {
      await onlineSyncNow();
      act(onlineClient.api(
        `/api/phenomena/projects/${btn.dataset.phen23Contribute}/contribute`,
        { method: 'POST', body: { coins: 250000,
          idempotencyKey: makeIdempotencyKey('phen23-contrib') } }),
      'Contribuição em escrow registrada. 💰');
    };
  });
  for (const action of ['suspend', 'resume', 'cancel']) {
    document.querySelectorAll(`[data-phen23-${action}]`).forEach((btn) => {
      btn.onclick = () => act(onlineClient.api(
        `/api/phenomena/projects/${btn.dataset[`phen23${action[0].toUpperCase()}${action.slice(1)}`]}/${action}`,
        { method: 'POST', body: {} }),
      action === 'cancel'
        ? 'Projeto cancelado e escrow devolvido (90%).'
        : action === 'suspend' ? 'Projeto suspenso.' : 'Projeto retomado.');
    });
  }
}

// Fase 24: governança cósmica no servidor (organizações, assembleias
// com peso anti-manipulação, leis, fundos com ledger, projetos em
// escrow, diplomacia, heurísticas sem punição automática, NPCs
// simulados rotulados).
async function onlineRenderGov24() {
  const esc = onlineEsc;
  let r;
  try {
    r = await onlineClient.api('/api/governance/overview');
  } catch {
    r = { ok: false, offline: true, status: 0,
      error: 'Servidor indisponível.' };
  }
  if (!r.ok || !r.data || !r.data.me) {
    const msg = r.status === 404
      ? '🏛️ Este servidor ainda não tem a governança cósmica (Fase 24). Nada foi inventado aqui.'
      : r.status === 401 || r.status === 403
        ? '🔑 Entre (pode ser como convidado) na aba 👤 Conta para participar da governança cósmica.'
        : '🏛️ Servidor indisponível agora. A governança offline continua no Painel Global 🌍 (aba 🏛️ Governança cósmica).';
    onlineTabBody(`<div class="online-card"><h3>🏛️ Governança cósmica</h3>
      <p>${esc(msg)}</p>
      <div class="online-row"><button class="act-btn primary" id="gov24-retry">Tentar de novo</button>
      <button class="act-btn" id="gov24-account">👤 Ir para a conta</button></div></div>`);
    $('gov24-retry').onclick = () => onlineRender();
    $('gov24-account').onclick = () => {
      onlineTab = 'conta'; onlineRender();
    };
    return;
  }
  const d = r.data;
  const gv = d.governance || {};
  const act = async (promise, successMsg) => {
    const result = await promise;
    if (result.ok) { toast(successMsg, 5000); onlineRender(); }
    else toast(result.error || 'Não foi possível.', 5000);
  };
  let html = `<div class="online-card"><h3>🏛️ Governança cósmica & ordem universal (servidor)</h3>
    <p>Organizações interestelares entre jogadores reais com
    <b>assembleias, legislação, fundos coletivos com ledger e
    projetos em escrow</b>; votação com <b>peso anti-manipulação</b>
    e <b>nunca transfere recursos automaticamente</b>. Civilizações
    concorrentes são <b>simuladas</b> rotuladas, nas mesmas regras.</p>
    ${d.honestyNote ? `<p class="online-note">${esc(d.honestyNote)}</p>` : ''}
    <p>🏆 Seu prestígio: <b>${d.me.prestige}</b>
    · estágio do save: <b>${d.me.declaredStage}</b>
    · organizações (save): <b>${d.me.declaredOrgs || 0}</b>
    · leis aprovadas (save): <b>${d.me.declaredLaws || 0}</b>
    · estabilidade universal simulada: <b>${gv.stability ?? '—'}/100</b>
    · ranking: <b>${d.me.rankingOptIn ? 'você aparece' : 'fora (privacidade padrão)'}</b></p>
    <div class="online-row">
      <button class="act-btn" id="gov24-ranking-toggle">${d.me.rankingOptIn ? 'Sair do ranking' : 'Entrar no ranking (opt-in)'}</button>
    </div>
    <p class="online-note">🗳️ ${esc(d.voteRule || gv.voteRule || '')}</p>
    <p class="online-note">💰 ${esc(d.fundRule || gv.fundRule || '')}</p>
    <p class="online-note">🛡️ ${esc(d.securityRule || gv.securityRule || '')}</p></div>`;
  html += `<div class="online-card"><h3>🏳️ Organizações simuladas (mesmas regras)</h3>`
    + (gv.organizations || []).map((org) => `<p><b>${esc(org.name)}</b>
      (${esc(org.typeName)}) — membros simulados ${org.members.length}
      · liderança ${esc(org.leaderName)} (simulada)
      · fundo 🪙 ${fmt(org.fundBalance)} · leis ${org.lawsActive}
      · projetos ${org.projectsDone} · estabilidade ${org.stability}/100</p>`).join('')
    + `<p class="online-note">Simuladas e rotuladas; ~zero jogadores reais hoje — organizações de jogadores começam vazias, sem fingir membros.</p></div>`;
  html += `<div class="online-card"><h3>🌱 Fundar organização interestelar</h3>
    <div class="online-row">${Object.entries(gv.orgTypes || {})
      .map(([type, def]) => `<button class="act-btn" data-gov24-found="${type}">${esc(def.name)} · 🪙 ${fmt(def.foundingCost)} ao fundo</button>`).join('')}</div>
    <p class="online-note">A contribuição fundadora entra no fundo coletivo com ledger auditável.</p></div>`;
  if ((d.organizations || []).length) {
    html += `<div class="online-card"><h3>🏛️ Organizações de jogadores</h3>`
      + d.organizations.map((org) => `<p><b>${esc(org.name)}</b>
        (${esc(org.typeName)}${org.mine ? ' · você é membro' : ''})
        — fundo 🪙 ${fmt(org.fundBalance)} · orçamento autorizado 🪙 ${fmt(org.authorizedBudget)}
        · quórum ${org.quorumPct}% · maioria ${org.approvalPct}%
        · estabilidade ${org.stability}/100 · maior peso ${org.maxWeightSharePct}% (teto 25%)<br>
        <span class="online-note">Membros/representantes/pesos: ${org.members.map((m) =>
          `${esc(m.name)} (${esc(m.representative || 'representante')}, peso ${m.cappedWeight}/${m.sharePct}%)`).join(' · ') || '—'}<br>
        Leis vigentes: ${org.laws.map((l) => esc(l.name)).join(' · ') || 'nenhuma'}<br>
        Ledger recente: ${org.ledger.slice(0, 4).map((e) =>
          `${esc(e.kind)} ${e.amount >= 0 ? '+' : ''}🪙 ${fmt(e.amount)} → 🪙 ${fmt(e.balanceAfter)}`).join(' · ') || '—'}</span></p>
        <div class="online-row">
          ${org.mine ? `<button class="act-btn primary" data-gov24-contribute="${org.id}">💰 Contribuir 🪙 250.000 ao fundo</button>
            <button class="act-btn" data-gov24-budget="${org.id}">Propor orçamento 🪙 1.000.000</button>
            ${org.lawAreas.map((area) => {
              const lawEntry = Object.entries(gv.laws || {})
                .find(([, law]) => law.area === area
                  && !org.laws.some((x) => x.area === area));
              return lawEntry ? `<button class="act-btn" data-gov24-law="${org.id}|${lawEntry[0]}">Propor lei: ${esc(lawEntry[1].name)}</button>` : '';
            }).join('')}
            ${org.projectKinds.map((kind) =>
              `<button class="act-btn" data-gov24-project="${org.id}|${kind}">Projeto: ${esc((gv.projectKinds[kind] || {}).name || kind)}</button>`).join('')}
            <button class="act-btn" data-gov24-leave="${org.id}">Sair</button>`
          : `<button class="act-btn primary" data-gov24-join="${org.id}">Aderir</button>`}
        </div>`).join('') + `</div>`;
  }
  if ((d.proposals || []).length) {
    html += `<div class="online-card"><h3>🗳️ Assembleias</h3>`
      + d.proposals.map((p) => `<p><b>${esc(p.title)}</b>
        (${esc(p.orgName)} · ${esc(p.status)})
        · placar sim ${p.tally ? p.tally.yes : 0} × não ${p.tally ? p.tally.no : 0}
        × abstenção ${p.tally ? p.tally.abstain : 0}
        · quórum ${p.tally ? p.tally.quorumPct : 0}%/${p.tally ? p.tally.quorumNeededPct : 0}%
        ${p.myVote ? `· seu voto: <b>${esc(p.myVote)}</b>` : ''}
        ${p.result ? `<br><span class="online-note">${esc(p.result)}</span>` : ''}</p>
        ${p.status === 'open' ? `<div class="online-row">
          <button class="act-btn primary" data-gov24-vote="${p.id}|sim">Votar sim</button>
          <button class="act-btn" data-gov24-vote="${p.id}|nao">Votar não</button>
          <button class="act-btn" data-gov24-vote="${p.id}|abstencao">Abstenção</button>
          <button class="act-btn" data-gov24-close="${p.id}">Encerrar assembleia</button>
        </div>` : ''}`).join('') + `</div>`;
  }
  if ((d.projects || []).length) {
    html += `<div class="online-card"><h3>🏗️ Projetos de interesse coletivo (escrow)</h3>`
      + d.projects.map((project) => `<p><b>${esc(project.title)}</b>
        (${esc(project.kindName)}) — escrow 🪙 ${fmt(project.escrowCoins)}
        de 🪙 ${fmt(project.goalCoins)} (${project.progressPct}%)
        · contribuintes ${project.contributors} · ${esc(project.status)}
        · prestígio ${project.prestigeReward} + ciência ${fmt(project.scienceReward)} divididos<br>
        <span class="online-note">Shares: ${project.shares.map((sh) =>
          `${esc(sh.name)} ${sh.sharePct}%`).join(' · ') || '—'}</span></p>
        <div class="online-row">
          ${project.status === 'open' ? `<button class="act-btn primary" data-gov24-project-contribute="${project.id}">💰 Contribuir 🪙 250.000</button>` : ''}
          ${project.mine && project.status === 'open' ? `<button class="act-btn" data-gov24-project-cancel="${project.id}">Cancelar (reembolso 90%)</button>` : ''}
        </div>`).join('') + `</div>`;
  }
  if ((d.agreements || []).length) {
    html += `<div class="online-card"><h3>🤝 Diplomacia (tratados/sanções/disputas)</h3>`
      + d.agreements.map((a) => `<p><b>${esc(a.kind)}: ${esc(a.subtype)}</b>
        · ${esc(a.status)} · de ${a.fromId} para ${a.toId}
        ${a.payload && a.payload.pct ? `· ${a.payload.pct}% (teto coordenado 15%)` : ''}
        ${a.payload && a.payload.topic ? `· ${esc(a.payload.topic)}` : ''}</p>
        <div class="online-row">
          ${a.kind === 'tratado' && ['proposed', 'counter'].includes(a.status)
            ? `<button class="act-btn primary" data-gov24-agreement-accept="${a.id}">Aceitar tratado</button>
               <button class="act-btn" data-gov24-agreement-counter="${a.id}">Contraproposta</button>
               <button class="act-btn" data-gov24-agreement-reject="${a.id}">Recusar</button>` : ''}
          ${a.kind === 'sancao' && a.status === 'active'
            ? `<button class="act-btn" data-gov24-agreement-lift="${a.id}">Levantar sanção</button>` : ''}
          ${a.kind === 'disputa' && a.status === 'open'
            ? `<button class="act-btn primary" data-gov24-agreement-resolve="${a.id}">Resolver por mediação</button>` : ''}
        </div>`).join('') + `</div>`;
  }
  if ((d.flags || []).length) {
    html += `<div class="online-card"><h3>🛡️ Segurança (sem punição automática)</h3>`
      + d.flags.map((flag) => `<p><b>${esc(flag.kind)}</b> · ${esc(flag.status)}<br>
        <span class="online-note">${esc(flag.detail)}</span>
        ${flag.status === 'open' ? `<button class="act-btn" data-gov24-appeal="${flag.id}">Apelar</button>` : ''}</p>`).join('')
      + `</div>`;
  }
  html += `<div class="online-card"><h3>📜 Histórico diplomático</h3>`
    + ((d.history || []).slice(0, 15).map((h) =>
      `<p>• <b>${esc(h.title)}</b><br><span class="online-note">${esc(h.detail || '')}</span></p>`).join('')
      || '<p class="online-note">Sem registros de jogadores ainda (~zero jogadores reais).</p>')
    + ((gv.history || []).slice(0, 8).map((h) =>
      `<p>• Ano ${h.year} — <b>${esc(h.title)}</b> (simulado)<br><span class="online-note">${esc(h.body)}</span></p>`).join(''))
    + `</div>`;
  html += `<div class="online-card"><h3>🏆 Ranking de prestígio de governança (opt-in)</h3>`
    + ((d.ranking || []).map((row, i) =>
      `<p>${i + 1}º ${esc(row.name)} — ${row.prestige} de prestígio · estágio ${row.stageIndex}</p>`).join('')
      || '<p class="online-note">Ninguém no ranking ainda (~zero jogadores reais).</p>')
    + `</div>`;
  onlineTabBody(html);
  $('gov24-ranking-toggle').onclick = () => act(
    onlineClient.api('/api/governance/privacy', {
      method: 'POST',
      body: { rankingOptIn: !d.me.rankingOptIn,
        shareOptIn: d.me.shareOptIn } }),
    'Privacidade salva.');
  const bind = (selector, fn) => document.querySelectorAll(selector)
    .forEach((btn) => { btn.onclick = () => fn(btn); });
  bind('[data-gov24-found]', async (btn) => {
    await onlineSyncNow();
    const def = (gv.orgTypes || {})[btn.dataset.gov24Found] || {};
    act(onlineClient.api('/api/governance/orgs', {
      method: 'POST',
      body: { type: btn.dataset.gov24Found, coins: def.foundingCost,
        idempotencyKey: makeIdempotencyKey('gov24-org') } }),
    'Organização fundada (fundo com ledger). 🏛️');
  });
  bind('[data-gov24-join]', (btn) => act(onlineClient.api(
    `/api/governance/orgs/${btn.dataset.gov24Join}/join`,
    { method: 'POST', body: {} }), 'Adesão registrada. 🏛️'));
  bind('[data-gov24-leave]', (btn) => act(onlineClient.api(
    `/api/governance/orgs/${btn.dataset.gov24Leave}/leave`,
    { method: 'POST', body: {} }), 'Saída registrada.'));
  bind('[data-gov24-contribute]', async (btn) => {
    await onlineSyncNow();
    act(onlineClient.api(
      `/api/governance/orgs/${btn.dataset.gov24Contribute}/contribute`,
      { method: 'POST', body: { coins: 250000,
        idempotencyKey: makeIdempotencyKey('gov24-fund') } }),
    'Contribuição ao fundo registrada. 💰');
  });
  bind('[data-gov24-budget]', (btn) => act(onlineClient.api(
    `/api/governance/orgs/${btn.dataset.gov24Budget}/proposals`,
    { method: 'POST', body: { kind: 'orcamento',
      amount: 1000000 } }), 'Orçamento em assembleia. 🗳️'));
  bind('[data-gov24-law]', (btn) => {
    const [orgId, lawId] = btn.dataset.gov24Law.split('|');
    act(onlineClient.api(`/api/governance/orgs/${orgId}/proposals`,
      { method: 'POST', body: { kind: 'lei', lawId } }),
    'Lei em assembleia. 📜');
  });
  bind('[data-gov24-project]', async (btn) => {
    await onlineSyncNow();
    const [orgId, kind] = btn.dataset.gov24Project.split('|');
    const def = (gv.projectKinds || {})[kind] || {};
    act(onlineClient.api(`/api/governance/orgs/${orgId}/projects`,
      { method: 'POST', body: { kind, coins: 500000,
        goalCoins: def.goalCoins || 1000000,
        idempotencyKey: makeIdempotencyKey('gov24-project') } }),
    'Projeto coletivo criado em escrow. 🏗️');
  });
  bind('[data-gov24-vote]', (btn) => {
    const [proposalId, vote] = btn.dataset.gov24Vote.split('|');
    act(onlineClient.api(
      `/api/governance/proposals/${proposalId}/vote`,
      { method: 'POST', body: { vote } }),
    'Voto registrado (sem transferir recursos). 🗳️');
  });
  bind('[data-gov24-close]', (btn) => act(onlineClient.api(
    `/api/governance/proposals/${btn.dataset.gov24Close}/close`,
    { method: 'POST', body: {} }), 'Assembleia encerrada. 🏛️'));
  bind('[data-gov24-project-contribute]', async (btn) => {
    await onlineSyncNow();
    act(onlineClient.api(
      `/api/governance/projects/${btn.dataset.gov24ProjectContribute}/contribute`,
      { method: 'POST', body: { coins: 250000,
        idempotencyKey: makeIdempotencyKey('gov24-contrib') } }),
    'Escrow registrado. 💰');
  });
  bind('[data-gov24-project-cancel]', (btn) => act(onlineClient.api(
    `/api/governance/projects/${btn.dataset.gov24ProjectCancel}/cancel`,
    { method: 'POST', body: {} }),
  'Projeto cancelado (reembolso 90%).'));
  for (const [attr, decision, msg] of [
    ['gov24AgreementAccept', 'accept', 'Tratado assinado. 📜'],
    ['gov24AgreementCounter', 'counter', 'Contraproposta enviada. 🤝'],
    ['gov24AgreementReject', 'reject', 'Proposta recusada.']]) {
    bind(`[data-${attr.replace(/[A-Z]/g,
      (c) => '-' + c.toLowerCase())}]`, (btn) => act(
      onlineClient.api(
        `/api/governance/agreements/${btn.dataset[attr]}/respond`,
        { method: 'POST', body: { decision } }), msg));
  }
  bind('[data-gov24-agreement-lift]', (btn) => act(onlineClient.api(
    `/api/governance/agreements/${btn.dataset.gov24AgreementLift}/lift`,
    { method: 'POST', body: {} }), 'Sanção levantada. ⚖️'));
  bind('[data-gov24-agreement-resolve]', (btn) => act(
    onlineClient.api(
      `/api/governance/agreements/${btn.dataset.gov24AgreementResolve}/resolve`,
      { method: 'POST', body: { mode: 'mediacao' } }),
    'Disputa resolvida por mediação. 🕊️'));
  bind('[data-gov24-appeal]', (btn) => act(onlineClient.api(
    `/api/governance/flags/${btn.dataset.gov24Appeal}/appeal`,
    { method: 'POST', body: { text: 'Solicito revisão: ação '
      + 'legítima dentro das regras.' } }),
  'Apelação registrada (sem punição automática). 🛡️'));
}

// Fase 21: cooperação pós-planetária no servidor (projetos conjuntos
// com escrow, ranking/estágio opt-in, NPCs simulados rotulados).
async function onlineRenderPost21() {
  const esc = onlineEsc;
  let r;
  try {
    r = await onlineClient.api('/api/postplanetary/overview');
  } catch {
    r = { ok: false, offline: true, status: 0, error: 'Servidor indisponível.' };
  }
  if (!r.ok || !r.data || !r.data.me) {
    const msg = r.status === 404
      ? '🌌 Este servidor ainda não tem a civilização pós-planetária (Fase 21). Nada foi inventado aqui.'
      : r.status === 401 || r.status === 403
        ? '🔑 Entre (pode ser como convidado) na aba 👤 Conta para participar da cooperação pós-planetária.'
        : '🌌 Servidor indisponível agora. A civilização pós-planetária offline continua no Painel Global 🌍 (aba 🌌 Pós-planetária).';
    onlineTabBody(`<div class="online-card"><h3>🌌 Pós-planetária</h3>
      <p>${esc(msg)}</p>
      <div class="online-row"><button class="act-btn primary" id="post21-retry">Tentar de novo</button>
      <button class="act-btn" id="post21-account">👤 Ir para a conta</button></div></div>`);
    $('post21-retry').onclick = () => onlineRender();
    $('post21-account').onclick = () => { onlineTab = 'conta'; onlineRender(); };
    return;
  }
  const d = r.data;
  const pp = d.postplanetary || {};
  const act = async (promise, successMsg) => {
    const result = await promise;
    if (result.ok) { toast(successMsg, 5000); onlineRender(); }
    else toast(result.error || 'Não foi possível.', 5000);
  };
  let html = `<div class="online-card"><h3>🌌 Civilização pós-planetária (servidor)</h3>
    <p>Projetos conjuntos entre jogadores reais com <b>escrow</b> e
    prestígio não comprável; civilizações concorrentes são
    <b>simuladas</b> rotuladas, nos mesmos estágios/tetos que você.</p>
    ${d.honestyNote ? `<p class="online-note">${esc(d.honestyNote)}</p>` : ''}
    <p>🏆 Seu prestígio pós-planetário: <b>${d.me.prestige}</b>
    · estágio do save sincronizado: <b>${esc(d.me.declaredStageName)}</b>
    · ranking: <b>${d.me.rankingOptIn ? 'você aparece' : 'fora (privacidade padrão)'}</b></p>
    <div class="online-row">
      <button class="act-btn" id="post21-ranking-toggle">${d.me.rankingOptIn ? 'Sair do ranking' : 'Entrar no ranking (opt-in)'}</button>
    </div>
    <p class="online-note">${esc(pp.regulation || '')}</p></div>`;
  html += `<div class="online-card"><h3>🏳️ Civilizações simuladas por estágio</h3>`
    + (pp.civilizations || []).map((civ) => `<p><b>${esc(civ.name)}</b> (simulada)
      — ${esc(civ.stage)} · ${civ.score} pts · colônias ${civ.colonies}
      ${civ.caps && civ.caps.length ? `<br><span class="online-note">${civ.caps.map(esc).join(' ')}</span>` : ''}</p>`).join('')
    + `</div>`;
  html += `<div class="online-card"><h3>🤝 Criar projeto conjunto (escrow 🪙 20.000 · meta 🪙 40.000)</h3>
    <div class="online-row">${Object.entries(pp.projectKinds || {})
      .map(([kind, def]) => `<button class="act-btn" data-post21-create="${kind}">${esc(def.name)}</button>`).join('')}</div>
    <p class="online-note">Conclusão concede prestígio a todos os contribuintes; expiração/cancelamento devolve 90% do escrow (10% administrativo declarado). ~Zero jogadores reais hoje: projetos começam vazios, sem fingir participantes.</p></div>`;
  if ((d.projects || []).length) {
    html += `<div class="online-card"><h3>🌐 Projetos conjuntos (escrow)</h3>`
      + d.projects.map((project) => `<p><b>${esc(project.title)}</b>
        (${esc(project.kindName)}) — escrow 🪙 ${fmt(project.escrowCoins)}
        de 🪙 ${fmt(project.goalCoins)} (${project.progressPct}%)
        · contribuintes ${project.contributors} · ${esc(project.status)}
        <br><span class="online-note">${esc(project.note)}</span></p>
        ${project.status === 'open' ? `<div class="online-row">
          <button class="act-btn primary" data-post21-contribute="${project.id}">💰 Contribuir 🪙 10.000</button>
          ${project.mine ? `<button class="act-btn" data-post21-cancel="${project.id}">Cancelar (reembolso 90%)</button>` : ''}
        </div>` : ''}`).join('') + `</div>`;
  }
  html += `<div class="online-card"><h3>📜 Histórico pós-planetário</h3>`
    + ((pp.history || []).slice(0, 15).map((h) =>
      `<p>• Ano ${h.year} — <b>${esc(h.title)}</b><br>
       <span class="online-note">${esc(h.body)}</span></p>`).join('')
      || '<p class="online-note">Sem registros ainda.</p>')
    + `</div>`;
  html += `<div class="online-card"><h3>🏆 Ranking pós-planetário (opt-in)</h3>`
    + ((d.ranking || []).map((row, i) =>
      `<p>${i + 1}º ${esc(row.name)} — ${row.prestige} de prestígio · ${esc(row.stage)}${row.mine ? ' (você)' : ''}</p>`).join('')
      || '<p class="online-note">Ninguém no ranking ainda (~zero jogadores reais).</p>')
    + `</div>`;
  onlineTabBody(html);
  $('post21-ranking-toggle').onclick = () => act(
    onlineClient.api('/api/postplanetary/privacy', {
      method: 'POST',
      body: { rankingOptIn: !d.me.rankingOptIn,
        shareOptIn: d.me.shareOptIn } }),
    'Privacidade salva.');
  document.querySelectorAll('[data-post21-create]').forEach((btn) => {
    btn.onclick = async () => {
      await onlineSyncNow();
      act(onlineClient.api('/api/postplanetary/projects', {
        method: 'POST',
        body: { kind: btn.dataset.post21Create, coins: 20000,
          goalCoins: 40000,
          idempotencyKey: makeIdempotencyKey('post21-project') },
      }), 'Projeto conjunto criado em escrow. 🤝');
    };
  });
  document.querySelectorAll('[data-post21-contribute]').forEach((btn) => {
    btn.onclick = async () => {
      await onlineSyncNow();
      act(onlineClient.api(
        `/api/postplanetary/projects/${btn.dataset.post21Contribute}/contribute`,
        { method: 'POST', body: { coins: 10000,
          idempotencyKey: makeIdempotencyKey('post21-contrib') } }),
      'Contribuição em escrow registrada. 💰');
    };
  });
  document.querySelectorAll('[data-post21-cancel]').forEach((btn) => {
    btn.onclick = () => act(onlineClient.api(
      `/api/postplanetary/projects/${btn.dataset.post21Cancel}/cancel`,
      { method: 'POST', body: {} }),
    'Projeto cancelado e escrow devolvido (90%).');
  });
}

// Fase 25: regiões/redes no servidor (projetos de rede cooperativos e
// comércio inter-regional entre jogadores com escrow, ranking opt-in,
// NPCs simulados rotulados nos mesmos tetos).
async function onlineRenderReg25() {
  const esc = onlineEsc;
  let r;
  try {
    r = await onlineClient.api('/api/regions25/overview');
  } catch {
    r = { ok: false, offline: true, status: 0, error: 'Servidor indisponível.' };
  }
  if (!r.ok || !r.data || !r.data.me) {
    const msg = r.status === 404
      ? '🕸️ Este servidor ainda não tem as regiões/redes (Fase 25). Nada foi inventado aqui.'
      : r.status === 401 || r.status === 403
        ? '🔑 Entre (pode ser como convidado) na aba 👤 Conta para participar das redes regionais.'
        : '🕸️ Servidor indisponível agora. Regiões/redes offline continuam no Painel Global 🌍 (aba 🕸️ Regiões & redes).';
    onlineTabBody(`<div class="online-card"><h3>🕸️ Regiões & redes</h3>
      <p>${esc(msg)}</p>
      <div class="online-row"><button class="act-btn primary" id="reg25-retry">Tentar de novo</button>
      <button class="act-btn" id="reg25-account">👤 Ir para a conta</button></div></div>`);
    $('reg25-retry').onclick = () => onlineRender();
    $('reg25-account').onclick = () => { onlineTab = 'conta'; onlineRender(); };
    return;
  }
  const d = r.data;
  const rg = d.regions25 || {};
  const act = async (promise, successMsg) => {
    const result = await promise;
    if (result.ok) { toast(successMsg, 5000); onlineRender(); }
    else toast(result.error || 'Não foi possível.', 5000);
  };
  let html = `<div class="online-card"><h3>🕸️ Regiões & redes (servidor)</h3>
    <p>Projetos de rede cooperativos e comércio inter-regional entre
    jogadores reais com <b>escrow</b>; civilizações concorrentes são
    <b>simuladas</b> rotuladas, nos mesmos tetos que você.</p>
    ${d.honestyNote ? `<p class="online-note">${esc(d.honestyNote)}</p>` : ''}
    <p>🏆 Seu prestígio regional: <b>${d.me.prestige}</b>
    · regiões do save sincronizado: <b>${d.me.declaredRegions}</b>
    · redes concluídas: <b>${d.me.declaredBuilt}</b>
    · ranking: <b>${d.me.rankingOptIn ? 'você aparece' : 'fora (privacidade padrão)'}</b></p>
    <div class="online-row">
      <button class="act-btn" id="reg25-ranking-toggle">${d.me.rankingOptIn ? 'Sair do ranking' : 'Entrar no ranking (opt-in)'}</button>
    </div>
    <p class="online-note">${esc(d.cancelRule || '')}</p></div>`;
  html += `<div class="online-card"><h3>🏳️ Civilizações simuladas por região/rede</h3>`
    + (rg.civilizations || []).map((civ) => `<p><b>${esc(civ.name)}</b> (simulada)
      — ${civ.regions} regiões · ${civ.builtCount} redes · reserva ${fmt(civ.reserve)}
      ${civ.project ? `· em obra: ${esc(civ.project.name)} etapa ${civ.project.stage}` : ''}</p>`).join('')
    + `</div>`;
  html += `<div class="online-card"><h3>🧭 Criar projeto de rede cooperativo (escrow 🪙 250.000)</h3>
    <div class="online-row">${Object.entries(rg.kinds || {})
      .map(([kind, def]) => `<button class="act-btn" data-reg25-create="${kind}">${esc(def.name)}</button>`).join('')}</div>
    <p class="online-note">Meta = custo da rede; conclusão concede prestígio proporcional; expiração/cancelamento devolve 90% do escrow. ~Zero jogadores reais hoje: projetos começam vazios, sem fingir participantes.</p></div>`;
  if ((d.projects || []).length) {
    html += `<div class="online-card"><h3>🌐 Projetos de rede (escrow)</h3>`
      + d.projects.map((project) => `<p><b>${esc(project.title)}</b>
        (${esc(project.kindName)} · região ${esc(project.regionId)}) — escrow 🪙 ${fmt(project.escrowCoins)}
        de 🪙 ${fmt(project.goalCoins)} (${project.progressPct}%)
        · contribuintes ${project.contributors} · ${esc(project.status)}
        <br><span class="online-note">${esc(project.note)}</span></p>
        ${project.status === 'open' ? `<div class="online-row">
          <button class="act-btn primary" data-reg25-contribute="${project.id}">💰 Contribuir 🪙 250.000</button>
          ${project.mine ? `<button class="act-btn" data-reg25-suspend="${project.id}">Suspender</button>
          <button class="act-btn" data-reg25-cancel="${project.id}">Cancelar (reembolso 90%)</button>` : ''}
        </div>` : ''}
        ${project.status === 'suspended' && project.mine ? `<div class="online-row">
          <button class="act-btn primary" data-reg25-resume="${project.id}">Retomar</button>
          <button class="act-btn" data-reg25-cancel="${project.id}">Cancelar (reembolso 90%)</button>
        </div>` : ''}`).join('') + `</div>`;
  }
  html += `<div class="online-card"><h3>⚓ Comércio inter-regional entre jogadores</h3>
    <p class="online-note">Oferta com recurso em escrow do save sincronizado; compra transfere o recurso e paga o vendedor menos taxa de 2% (sink declarado). Recurso conservado.</p>
    <div class="online-row">
      <select class="online-input" id="reg25-trade-resource">${['minerais_raros', 'materiais_avancados', 'construcao_espacial', 'energeticos', 'componentes', 'biologicos', 'cientificos'].map((x) => `<option value="${x}">${x}</option>`).join('')}</select>
      <button class="act-btn primary" id="reg25-trade-create">Ofertar 20 por 🪙 200.000</button>
    </div>`
    + ((d.tradeOffers || []).map((offer) => `<p><b>${esc(offer.resource)} ×${fmt(offer.qty)}</b>
      por 🪙 ${fmt(offer.priceCoins)} · região ${esc(offer.regionId)}
      · vendedor ${esc(offer.sellerName || 'jogador')}${offer.mine ? ' (você)' : ''}
      <span class="online-row">${offer.mine
        ? `<button class="act-btn" data-reg25-trade-cancel="${offer.id}">Cancelar oferta</button>`
        : `<button class="act-btn primary" data-reg25-trade-buy="${offer.id}">Comprar</button>`}</span></p>`).join('')
      || '<p class="online-note">Nenhuma oferta aberta (~zero jogadores reais).</p>')
    + `</div>`;
  html += `<div class="online-card"><h3>📜 Histórico regional</h3>`
    + ((rg.history || []).slice(0, 15).map((h) =>
      `<p>• Ano ${h.year} — <b>${esc(h.title)}</b><br>
       <span class="online-note">${esc(h.body)}</span></p>`).join('')
      || '<p class="online-note">Sem registros ainda.</p>')
    + `</div>`;
  html += `<div class="online-card"><h3>🏆 Ranking regional (opt-in)</h3>`
    + ((d.ranking || []).map((row, i) =>
      `<p>${i + 1}º ${esc(row.name)} — ${row.prestige} de prestígio · ${esc(row.stage)}${row.mine ? ' (você)' : ''}</p>`).join('')
      || '<p class="online-note">Ninguém no ranking ainda (~zero jogadores reais).</p>')
    + `</div>`;
  onlineTabBody(html);
  $('reg25-ranking-toggle').onclick = () => act(
    onlineClient.api('/api/regions25/privacy', {
      method: 'POST',
      body: { rankingOptIn: !d.me.rankingOptIn,
        shareOptIn: d.me.shareOptIn } }),
    'Privacidade salva.');
  document.querySelectorAll('[data-reg25-create]').forEach((btn) => {
    btn.onclick = async () => {
      await onlineSyncNow();
      const def = (rg.kinds || {})[btn.dataset.reg25Create] || {};
      act(onlineClient.api('/api/regions25/projects', {
        method: 'POST',
        body: { kind: btn.dataset.reg25Create, regionId: 'origem',
          coins: 250000, goalCoins: def.goalCoins || 6000000,
          idempotencyKey: makeIdempotencyKey('reg25-project') },
      }), 'Projeto de rede criado em escrow. 🧭');
    };
  });
  document.querySelectorAll('[data-reg25-contribute]').forEach((btn) => {
    btn.onclick = async () => {
      await onlineSyncNow();
      act(onlineClient.api(
        `/api/regions25/projects/${btn.dataset.reg25Contribute}/contribute`,
        { method: 'POST', body: { coins: 250000,
          idempotencyKey: makeIdempotencyKey('reg25-contrib') } }),
      'Contribuição em escrow registrada. 💰');
    };
  });
  for (const action of ['suspend', 'resume', 'cancel']) {
    document.querySelectorAll(`[data-reg25-${action}]`).forEach((btn) => {
      btn.onclick = () => act(onlineClient.api(
        `/api/regions25/projects/${btn.dataset[`reg25${action[0].toUpperCase()}${action.slice(1)}`]}/${action}`,
        { method: 'POST', body: {} }),
      action === 'cancel'
        ? 'Projeto cancelado e escrow devolvido (90%).'
        : action === 'suspend' ? 'Projeto suspenso.' : 'Projeto retomado.');
    });
  }
  $('reg25-trade-create').onclick = async () => {
    await onlineSyncNow();
    act(onlineClient.api('/api/regions25/trade', {
      method: 'POST',
      body: { resource: $('reg25-trade-resource').value, qty: 20,
        priceCoins: 200000, regionId: 'origem',
        idempotencyKey: makeIdempotencyKey('reg25-trade') },
    }), 'Oferta comercial criada em escrow. ⚓');
  };
  document.querySelectorAll('[data-reg25-trade-buy]').forEach((btn) => {
    btn.onclick = async () => {
      await onlineSyncNow();
      act(onlineClient.api(
        `/api/regions25/trade/${btn.dataset.reg25TradeBuy}/buy`,
        { method: 'POST',
          body: { idempotencyKey: makeIdempotencyKey('reg25-buy') } }),
      'Compra concluída: recurso transferido. ⚓');
    };
  });
  document.querySelectorAll('[data-reg25-trade-cancel]').forEach((btn) => {
    btn.onclick = () => act(onlineClient.api(
      `/api/regions25/trade/${btn.dataset.reg25TradeCancel}/cancel`,
      { method: 'POST', body: {} }),
    'Oferta cancelada e recurso devolvido.');
  });
}


// Fase 26: tempo universal no servidor (era autoritativa, projetos
// cooperativos de arquivo/observatório/adaptação com escrow).
async function onlineRenderDeep26() {
  const esc = onlineEsc;
  let r;
  try {
    r = await onlineClient.api('/api/deeptime26/overview');
  } catch {
    r = { ok: false, offline: true, status: 0, error: 'Servidor indisponível.' };
  }
  if (!r.ok || !r.data || !r.data.me) {
    const msg = r.status === 404
      ? '🌠 Este servidor ainda não tem o tempo universal (Fase 26). Nada foi inventado aqui.'
      : r.status === 401 || r.status === 403
        ? '🔑 Entre (pode ser como convidado) na aba 👤 Conta para participar dos projetos temporais.'
        : '🌠 Servidor indisponível agora. O tempo universal offline continua no Painel Global 🌍 (aba 🌠 Tempo universal).';
    onlineTabBody(`<div class="online-card"><h3>🌠 Tempo universal</h3>
      <p>${esc(msg)}</p>
      <div class="online-row"><button class="act-btn primary" id="deep26-retry">Tentar de novo</button>
      <button class="act-btn" id="deep26-account">👤 Ir para a conta</button></div></div>`);
    $('deep26-retry').onclick = () => onlineRender();
    $('deep26-account').onclick = () => { onlineTab = 'conta'; onlineRender(); };
    return;
  }
  const d = r.data;
  const dt = d.deepTime26 || {};
  const act = async (promise, successMsg) => {
    const result = await promise;
    if (result.ok) { toast(successMsg, 5000); onlineRender(); }
    else toast(result.error || 'Não foi possível.', 5000);
  };
  let html = `<div class="online-card"><h3>🌠 Tempo universal (servidor)</h3>
    <p>Ano universal <b>${fmt(dt.year || 1)}</b> · <b>${esc(dt.era || '')}</b>
    · tempo autoritativo do servidor; sua velocidade local não altera este mundo.</p>
    ${d.honestyNote ? `<p class="online-note">${esc(d.honestyNote)}</p>` : ''}
    <p>🏆 Seu prestígio temporal: <b>${d.me.prestige}</b>
    · ranking: <b>${d.me.rankingOptIn ? 'você aparece' : 'fora (privacidade padrão)'}</b></p>
    <div class="online-row">
      <button class="act-btn" id="deep26-ranking-toggle">${d.me.rankingOptIn ? 'Sair do ranking' : 'Entrar no ranking (opt-in)'}</button>
    </div>
    <p class="online-note">${esc(d.cancelRule || '')}</p></div>`;
  html += `<div class="online-card"><h3>👑 Civilizações simuladas no tempo</h3>`
    + (dt.civilizations || []).map((civ) => `<p><b>${esc(civ.name)}</b> (simulada)
      — vitalidade ${civ.vitality}/100 · fase ${esc(civ.phase)} · adaptações ${civ.adaptations}
      ${civ.lastDecision ? `<br><span class="online-note">Decisão: ${esc(civ.lastDecision)}</span>` : ''}</p>`).join('')
    + `</div>`;
  html += `<div class="online-card"><h3>⭐ Estrelas e recursos (resumo autoritativo)</h3>`
    + (dt.stars || []).map((st) => `<p>${esc(st.regionId)} — luminosidade ${st.luminosity}
      · habitabilidade ${st.habitability}/100 · adaptação necessária ${st.adaptationNeed}/100
      · ambiente ${st.environment}/100</p>`).join('')
    + (dt.resources || []).map((res) => `<p>${esc(res.id)} — reserva ${res.reservePct}%
      · índice de valor ${res.valueIndex} · conservação ${res.conservation}</p>`).join('')
    + `</div>`;
  html += `<div class="online-card"><h3>📜 Criar projeto temporal cooperativo (escrow 🪙 250.000)</h3>
    <div class="online-row">${Object.entries(dt.kinds || {})
      .map(([kind, def]) => `<button class="act-btn" data-deep26-create="${kind}">${esc(def.name)}</button>`).join('')}</div>
    <p class="online-note">Conclusão concede prestígio proporcional; expiração/cancelamento devolve 90% do escrow. ~Zero jogadores reais hoje: projetos começam vazios, sem fingir participantes.</p></div>`;
  if ((d.projects || []).length) {
    html += `<div class="online-card"><h3>🌐 Projetos temporais (escrow)</h3>`
      + d.projects.map((project) => `<p><b>${esc(project.title)}</b>
        (${esc(project.kindName)}) — escrow 🪙 ${fmt(project.escrowCoins)}
        de 🪙 ${fmt(project.goalCoins)} (${project.progressPct}%)
        · contribuintes ${project.contributors} · ${esc(project.status)}</p>
        ${project.status === 'open' ? `<div class="online-row">
          <button class="act-btn primary" data-deep26-contribute="${project.id}">💰 Contribuir 🪙 250.000</button>
          ${project.mine ? `<button class="act-btn" data-deep26-suspend="${project.id}">Suspender</button>
          <button class="act-btn" data-deep26-cancel="${project.id}">Cancelar (reembolso 90%)</button>` : ''}
        </div>` : ''}
        ${project.status === 'suspended' && project.mine ? `<div class="online-row">
          <button class="act-btn primary" data-deep26-resume="${project.id}">Retomar</button>
          <button class="act-btn" data-deep26-cancel="${project.id}">Cancelar (reembolso 90%)</button>
        </div>` : ''}`).join('') + `</div>`;
  }
  html += `<div class="online-card"><h3>📜 Linha do tempo universal do servidor</h3>`
    + ((dt.history || []).slice(0, 15).map((h) =>
      `<p>• Ano universal ${h.year} — <b>${esc(h.title)}</b><br>
       <span class="online-note">${esc(h.body)}</span></p>`).join('')
      || '<p class="online-note">Sem registros ainda.</p>')
    + `</div>`;
  html += `<div class="online-card"><h3>🏆 Ranking temporal (opt-in)</h3>`
    + ((d.ranking || []).map((row, i) =>
      `<p>${i + 1}º ${esc(row.name)} — ${row.prestige} de prestígio${row.mine ? ' (você)' : ''}</p>`).join('')
      || '<p class="online-note">Ninguém no ranking ainda (~zero jogadores reais).</p>')
    + `</div>`;
  onlineTabBody(html);
  $('deep26-ranking-toggle').onclick = () => act(
    onlineClient.api('/api/deeptime26/privacy', {
      method: 'POST', body: { rankingOptIn: !d.me.rankingOptIn } }),
    'Privacidade salva.');
  document.querySelectorAll('[data-deep26-create]').forEach((btn) => {
    btn.onclick = async () => {
      await onlineSyncNow();
      const def = (dt.kinds || {})[btn.dataset.deep26Create] || {};
      act(onlineClient.api('/api/deeptime26/projects', {
        method: 'POST',
        body: { kind: btn.dataset.deep26Create,
          coins: 250000, goalCoins: def.goalCoins || 5000000,
          idempotencyKey: makeIdempotencyKey('deep26-project') },
      }), 'Projeto temporal criado em escrow. 🌠');
    };
  });
  document.querySelectorAll('[data-deep26-contribute]').forEach((btn) => {
    btn.onclick = async () => {
      await onlineSyncNow();
      act(onlineClient.api(
        `/api/deeptime26/projects/${btn.dataset.deep26Contribute}/contribute`,
        { method: 'POST', body: { coins: 250000,
          idempotencyKey: makeIdempotencyKey('deep26-contrib') } }),
      'Contribuição em escrow registrada. 💰');
    };
  });
  for (const action of ['suspend', 'resume', 'cancel']) {
    document.querySelectorAll(`[data-deep26-${action}]`).forEach((btn) => {
      btn.onclick = () => act(onlineClient.api(
        `/api/deeptime26/projects/${btn.dataset[`deep26${action[0].toUpperCase()}${action.slice(1)}`]}/${action}`,
        { method: 'POST', body: {} }),
      action === 'cancel'
        ? 'Projeto cancelado e escrow devolvido (90%).'
        : action === 'suspend' ? 'Projeto suspenso.' : 'Projeto retomado.');
    });
  }
}

// Fase 27: autonomia total no servidor (agentes civilizacionais
// simulados decidindo com motivos, projetos cooperativos com escrow).
async function onlineRenderAuto27() {
  const esc = onlineEsc;
  let r;
  try {
    r = await onlineClient.api('/api/autonomy27/overview');
  } catch {
    r = { ok: false, offline: true, status: 0, error: 'Servidor indisponível.' };
  }
  if (!r.ok || !r.data || !r.data.me) {
    const msg = r.status === 404
      ? '🤖 Este servidor ainda não tem a autonomia total (Fase 27). Nada foi inventado aqui.'
      : r.status === 401 || r.status === 403
        ? '🔑 Entre (pode ser como convidado) na aba 👤 Conta para participar dos projetos de autonomia.'
        : '🤖 Servidor indisponível agora. A autonomia offline continua no Painel Global 🌍 (aba 🤖 Autonomia).';
    onlineTabBody(`<div class="online-card"><h3>🤖 Autonomia total</h3>
      <p>${esc(msg)}</p>
      <div class="online-row"><button class="act-btn primary" id="auto27-retry">Tentar de novo</button>
      <button class="act-btn" id="auto27-account">👤 Ir para a conta</button></div></div>`);
    $('auto27-retry').onclick = () => onlineRender();
    $('auto27-account').onclick = () => { onlineTab = 'conta'; onlineRender(); };
    return;
  }
  const d = r.data;
  const au = d.autonomy27 || {};
  const act = async (promise, successMsg) => {
    const result = await promise;
    if (result.ok) { toast(successMsg, 5000); onlineRender(); }
    else toast(result.error || 'Não foi possível.', 5000);
  };
  let html = `<div class="online-card"><h3>🤖 Autonomia total (servidor)</h3>
    <p>Dia do mundo <b>${fmt(au.day || 0)}</b> · decisões autônomas registradas
    <b>${fmt((au.counters || {}).decisions || 0)}</b> · IA por regras internas, sem API externa.</p>
    ${d.honestyNote ? `<p class="online-note">${esc(d.honestyNote)}</p>` : ''}
    ${au.note ? `<p class="online-note">${esc(au.note)}</p>` : ''}
    <p>🏆 Seu prestígio de autonomia: <b>${d.me.prestige}</b>
    · ranking: <b>${d.me.rankingOptIn ? 'você aparece' : 'fora (privacidade padrão)'}</b></p>
    <div class="online-row">
      <button class="act-btn" id="auto27-ranking-toggle">${d.me.rankingOptIn ? 'Sair do ranking' : 'Entrar no ranking (opt-in)'}</button>
    </div>
    <p class="online-note">${esc(d.cancelRule || '')}</p></div>`;
  html += `<div class="online-card"><h3>👑 Agentes civilizacionais (simulados rotulados)</h3>`
    + (au.civilizations || []).map((civ) => `<p><b>${esc(civ.name)}</b> (simulada)
      — ${esc(civ.personalityName || '')} · objetivo: ${esc(civ.objective || '')}
      · adaptação ${civ.adaptation}/100 · confiança ${civ.trust}/100 · ambiente ${civ.environment}/100
      ${civ.lastDecision ? `<br><span class="online-note">Decisão: ${esc(civ.lastDecision)}</span>` : ''}</p>`).join('')
    + `</div>`;
  html += `<div class="online-card"><h3>✨ Eventos emergentes do servidor</h3>`
    + ((au.emergent || []).slice(0, 10).map((e) =>
      `<p>• <b>${esc(e.title)}</b><br><span class="online-note">Causa: ${esc(e.cause)} · ${esc(e.consequence)}</span></p>`).join('')
      || '<p class="online-note">Sem eventos emergentes ainda.</p>')
    + `</div>`;
  html += `<div class="online-card"><h3>🤖 Criar projeto de autonomia cooperativo (escrow 🪙 250.000)</h3>
    <div class="online-row">${Object.entries(au.kinds || {})
      .map(([kind, def]) => `<button class="act-btn" data-auto27-create="${kind}">${esc(def.name)}</button>`).join('')}</div>
    <p class="online-note">Conclusão concede prestígio proporcional; expiração/cancelamento devolve 90% do escrow. ~Zero jogadores reais hoje: projetos começam vazios, sem fingir participantes.</p></div>`;
  if ((d.projects || []).length) {
    html += `<div class="online-card"><h3>🌐 Projetos de autonomia (escrow)</h3>`
      + d.projects.map((project) => `<p><b>${esc(project.title)}</b>
        (${esc(project.kindName)}) — escrow 🪙 ${fmt(project.escrowCoins)}
        de 🪙 ${fmt(project.goalCoins)} (${project.progressPct}%)
        · contribuintes ${project.contributors} · ${esc(project.status)}</p>
        ${project.status === 'open' ? `<div class="online-row">
          <button class="act-btn primary" data-auto27-contribute="${project.id}">💰 Contribuir 🪙 250.000</button>
          ${project.mine ? `<button class="act-btn" data-auto27-suspend="${project.id}">Suspender</button>
          <button class="act-btn" data-auto27-cancel="${project.id}">Cancelar (reembolso 90%)</button>` : ''}
        </div>` : ''}
        ${project.status === 'suspended' && project.mine ? `<div class="online-row">
          <button class="act-btn primary" data-auto27-resume="${project.id}">Retomar</button>
          <button class="act-btn" data-auto27-cancel="${project.id}">Cancelar (reembolso 90%)</button>
        </div>` : ''}`).join('') + `</div>`;
  }
  html += `<div class="online-card"><h3>🔍 Decisões autônomas recentes (transparência)</h3>`
    + ((au.history || []).slice(0, 15).map((h) =>
      `<p>• <b>${esc(h.title)}</b><br>
       <span class="online-note">Motivo: ${esc(h.reason)} · Resultado: ${esc(h.consequence)}</span></p>`).join('')
      || '<p class="online-note">Sem registros ainda.</p>')
    + `</div>`;
  html += `<div class="online-card"><h3>🏆 Ranking de autonomia (opt-in)</h3>`
    + ((d.ranking || []).map((row, i) =>
      `<p>${i + 1}º ${esc(row.name)} — ${row.prestige} de prestígio${row.mine ? ' (você)' : ''}</p>`).join('')
      || '<p class="online-note">Ninguém no ranking ainda (~zero jogadores reais).</p>')
    + `</div>`;
  onlineTabBody(html);
  $('auto27-ranking-toggle').onclick = () => act(
    onlineClient.api('/api/autonomy27/privacy', {
      method: 'POST', body: { rankingOptIn: !d.me.rankingOptIn } }),
    'Privacidade salva.');
  document.querySelectorAll('[data-auto27-create]').forEach((btn) => {
    btn.onclick = async () => {
      await onlineSyncNow();
      const def = (au.kinds || {})[btn.dataset.auto27Create] || {};
      act(onlineClient.api('/api/autonomy27/projects', {
        method: 'POST',
        body: { kind: btn.dataset.auto27Create,
          coins: 250000, goalCoins: def.goalCoins || 5000000,
          idempotencyKey: makeIdempotencyKey('auto27-project') },
      }), 'Projeto de autonomia criado em escrow. 🤖');
    };
  });
  document.querySelectorAll('[data-auto27-contribute]').forEach((btn) => {
    btn.onclick = async () => {
      await onlineSyncNow();
      act(onlineClient.api(
        `/api/autonomy27/projects/${btn.dataset.auto27Contribute}/contribute`,
        { method: 'POST', body: { coins: 250000,
          idempotencyKey: makeIdempotencyKey('auto27-contrib') } }),
      'Contribuição em escrow registrada. 💰');
    };
  });
  for (const action of ['suspend', 'resume', 'cancel']) {
    document.querySelectorAll(`[data-auto27-${action}]`).forEach((btn) => {
      btn.onclick = () => act(onlineClient.api(
        `/api/autonomy27/projects/${btn.dataset[`auto27${action[0].toUpperCase()}${action.slice(1)}`]}/${action}`,
        { method: 'POST', body: {} }),
      action === 'cancel'
        ? 'Projeto cancelado e escrow devolvido (90%).'
        : action === 'suspend' ? 'Projeto suspenso.' : 'Projeto retomado.');
    });
  }
}

// Fase 28: economia/sociedade/governança universal no servidor
// (mercados, civilizações simuladas, crises com causa, projetos em escrow).
async function onlineRenderUni28() {
  const esc = onlineEsc;
  let r;
  try {
    r = await onlineClient.api('/api/universal28/overview');
  } catch {
    r = { ok: false, offline: true, status: 0, error: 'Servidor indisponível.' };
  }
  if (!r.ok || !r.data || !r.data.me) {
    const msg = r.status === 404
      ? '🌌 Este servidor ainda não tem a camada universal (Fase 28). Nada foi inventado aqui.'
      : r.status === 401 || r.status === 403
        ? '🔑 Entre (pode ser como convidado) na aba 👤 Conta para participar dos projetos universais.'
        : '🌌 Servidor indisponível agora. A administração universal offline continua no Painel Global 🌍 (aba 🌌 Universal).';
    onlineTabBody(`<div class="online-card"><h3>🌌 Universal</h3>
      <p>${esc(msg)}</p>
      <div class="online-row"><button class="act-btn primary" id="uni28-retry">Tentar de novo</button>
      <button class="act-btn" id="uni28-account">👤 Ir para a conta</button></div></div>`);
    $('uni28-retry').onclick = () => onlineRender();
    $('uni28-account').onclick = () => { onlineTab = 'conta'; onlineRender(); };
    return;
  }
  const d = r.data;
  const au = d.universal28 || {};
  const act = async (promise, successMsg) => {
    const result = await promise;
    if (result.ok) { toast(successMsg, 5000); onlineRender(); }
    else toast(result.error || 'Não foi possível.', 5000);
  };
  let html = `<div class="online-card"><h3>🌌 Economia, sociedade e governança universal (servidor)</h3>
    <p>Dia do mundo <b>${fmt(au.day || 0)}</b> · decisões universais registradas
    <b>${fmt((au.counters || {}).decisions || 0)}</b> · Índice de preços limitado; crescimento não garante desenvolvimento social.</p>
    ${d.honestyNote ? `<p class="online-note">${esc(d.honestyNote)}</p>` : ''}
    ${au.note ? `<p class="online-note">${esc(au.note)}</p>` : ''}
    <p>🏆 Seu prestígio universal: <b>${d.me.prestige}</b>
    · ranking: <b>${d.me.rankingOptIn ? 'você aparece' : 'fora (privacidade padrão)'}</b></p>
    <div class="online-row">
      <button class="act-btn" id="uni28-ranking-toggle">${d.me.rankingOptIn ? 'Sair do ranking' : 'Entrar no ranking (opt-in)'}</button>
    </div>
    <p class="online-note">${esc(d.cancelRule || '')}</p></div>`;
  html += `<div class="online-card"><h3>🌐 Mercados inter-regionais do mundo vivo</h3>`
    + (au.markets || []).map((m) => `<p>${esc(m.emoji || '')} <b>${esc(m.name)}</b>`
      + ` — preço 🪙 ${m.price} (base ${m.basePrice}) · oferta ${fmt(m.supply)} · demanda ${fmt(m.demand)}`
      + ` · tendência ${m.trend}</p>`).join('')
    + `<p class="online-note">Índice universal de preços: <b>${au.priceIndex ?? 1}</b> (limitado entre 0,5 e 2).</p></div>`;
  html += `<div class="online-card"><h3>👑 Civilizações, sociedade e governança (simuladas rotuladas)</h3>`
    + (au.civilizations || []).map((civ) => `<p><b>${esc(civ.name)}</b> (simulada)`
      + ` — população ${fmt(civ.population)} · economia ${civ.economy}`
      + ` · desenvolvimento ${civ.development}/100 · desigualdade ${civ.inequality}/100`
      + ` · estabilidade ${civ.stability}/100 · corrupção ${civ.corruption}/100`
      + ` · integração ${civ.integration}/100 · tensão ${civ.tension}/100`
      + `${civ.lastDecision ? `<br><span class="online-note">Decisão: ${esc(civ.lastDecision)}</span>` : ''}</p>`).join('')
    + `</div>`;
  html += `<div class="online-card"><h3>🚨 Crises de governança do servidor (causa identificável)</h3>`
    + ((au.crises || []).slice(0, 10).map((e) =>
      `<p>• <b>${esc(e.title)}</b> (${esc(e.status)})<br><span class="online-note">Causa: ${esc(e.cause)}</span></p>`).join('')
      || '<p class="online-note">Sem crises registradas ainda.</p>')
    + `</div>`;
  html += `<div class="online-card"><h3>🌌 Criar projeto universal cooperativo (escrow 🪙 250.000)</h3>
    <div class="online-row">${Object.entries(au.kinds || {})
      .map(([kind, def]) => `<button class="act-btn" data-uni28-create="${kind}">${esc(def.name)}</button>`).join('')}</div>
    <p class="online-note">Conclusão concede prestígio proporcional; expiração/cancelamento devolve 90% do escrow. ~Zero jogadores reais hoje: projetos começam vazios, sem fingir participantes.</p></div>`;
  if ((d.projects || []).length) {
    html += `<div class="online-card"><h3>🌐 Projetos universais (escrow)</h3>`
      + d.projects.map((project) => `<p><b>${esc(project.title)}</b>
        (${esc(project.kindName)}) — escrow 🪙 ${fmt(project.escrowCoins)}
        de 🪙 ${fmt(project.goalCoins)} (${project.progressPct}%)
        · contribuintes ${project.contributors} · ${esc(project.status)}</p>
        ${project.status === 'open' ? `<div class="online-row">
          <button class="act-btn primary" data-uni28-contribute="${project.id}">💰 Contribuir 🪙 250.000</button>
          ${project.mine ? `<button class="act-btn" data-uni28-suspend="${project.id}">Suspender</button>
          <button class="act-btn" data-uni28-cancel="${project.id}">Cancelar (reembolso 90%)</button>` : ''}
        </div>` : ''}
        ${project.status === 'suspended' && project.mine ? `<div class="online-row">
          <button class="act-btn primary" data-uni28-resume="${project.id}">Retomar</button>
          <button class="act-btn" data-uni28-cancel="${project.id}">Cancelar (reembolso 90%)</button>
        </div>` : ''}`).join('') + `</div>`;
  }
  html += `<div class="online-card"><h3>🔍 Decisões universais recentes (transparência)</h3>`
    + ((au.history || []).slice(0, 15).map((h) =>
      `<p>• <b>${esc(h.title)}</b><br>
       <span class="online-note">Motivo: ${esc(h.reason)} · Resultado: ${esc(h.consequence)}</span></p>`).join('')
      || '<p class="online-note">Sem registros ainda.</p>')
    + `</div>`;
  html += `<div class="online-card"><h3>🏆 Ranking universal (opt-in)</h3>`
    + ((d.ranking || []).map((row, i) =>
      `<p>${i + 1}º ${esc(row.name)} — ${row.prestige} de prestígio${row.mine ? ' (você)' : ''}</p>`).join('')
      || '<p class="online-note">Ninguém no ranking ainda (~zero jogadores reais).</p>')
    + `</div>`;
  onlineTabBody(html);
  $('uni28-ranking-toggle').onclick = () => act(
    onlineClient.api('/api/universal28/privacy', {
      method: 'POST', body: { rankingOptIn: !d.me.rankingOptIn } }),
    'Privacidade salva.');
  document.querySelectorAll('[data-uni28-create]').forEach((btn) => {
    btn.onclick = async () => {
      await onlineSyncNow();
      const def = (au.kinds || {})[btn.dataset.uni28Create] || {};
      act(onlineClient.api('/api/universal28/projects', {
        method: 'POST',
        body: { kind: btn.dataset.uni28Create,
          coins: 250000, goalCoins: def.goalCoins || 5000000,
          idempotencyKey: makeIdempotencyKey('uni28-project') },
      }), 'Projeto universal criado em escrow. 🌌');
    };
  });
  document.querySelectorAll('[data-uni28-contribute]').forEach((btn) => {
    btn.onclick = async () => {
      await onlineSyncNow();
      act(onlineClient.api(
        `/api/universal28/projects/${btn.dataset.uni28Contribute}/contribute`,
        { method: 'POST', body: { coins: 250000,
          idempotencyKey: makeIdempotencyKey('uni28-contrib') } }),
      'Contribuição em escrow registrada. 💰');
    };
  });
  for (const action of ['suspend', 'resume', 'cancel']) {
    document.querySelectorAll(`[data-uni28-${action}]`).forEach((btn) => {
      btn.onclick = () => act(onlineClient.api(
        `/api/universal28/projects/${btn.dataset[`uni28${action[0].toUpperCase()}${action.slice(1)}`]}/${action}`,
        { method: 'POST', body: {} }),
      action === 'cancel'
        ? 'Projeto cancelado e escrow devolvido (90%).'
        : action === 'suspend' ? 'Projeto suspenso.' : 'Projeto retomado.');
    });
  }
}
