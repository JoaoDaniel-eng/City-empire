// City Empire — painel administrativo (Fase 3). Separado do jogo comum:
// só funciona com conta de papel admin; todas as ações passam pela API.
'use strict';
const $ = (id) => document.getElementById(id);
let token = sessionStorage.getItem('cityEmpireAdminToken') || '';

function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
async function api(path, options = {}) {
  const res = await fetch(path, {
    method: options.method || 'GET',
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: options.body ? JSON.stringify(options.body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `Erro ${res.status}`);
  return data;
}
function table(rows, cols) {
  if (!rows.length) return '<p class="muted">Nada por aqui ainda.</p>';
  return `<table><tr>${cols.map((c) => `<th>${esc(c.label)}</th>`).join('')}</tr>${
    rows.map((r) => `<tr>${cols.map((c) => `<td>${c.render ? c.render(r) : esc(r[c.key])}</td>`).join('')}</tr>`).join('')}</table>`;
}

async function refresh() {
  const [overview, metrics, users, cities, events, reports, tickets, missions, purchases, audit,
    ops, economy, satisfaction, experiments, punishments, suggestionsAdmin,
    business, promo, world, society, diag29] =
    await Promise.all([
      api('/api/admin/overview'), api('/api/admin/metrics'), api('/api/admin/users'),
      api('/api/admin/cities'), api('/api/admin/events'), api('/api/admin/reports'),
      api('/api/admin/tickets'), api('/api/admin/missions'), api('/api/admin/purchases'),
      api('/api/admin/audit'), api('/api/admin/ops'), api('/api/admin/economy'),
      api('/api/admin/satisfaction'), api('/api/admin/experiments'),
      api('/api/admin/punishments'), api('/api/admin/suggestions'),
      api('/api/admin/business-metrics'), api('/api/admin/promo'),
      api('/api/admin/world'), api('/api/admin/society/overview'),
      api('/api/admin/diagnostics29'),
    ]);
  $('overview').innerHTML = [
    ['Versão', overview.version], ['Contas', overview.users], ['Convidados', overview.guests],
    ['Cidades', overview.cities], ['Tickets abertos', overview.openTickets],
    ['Denúncias abertas', overview.openReports], ['Suspeitas registradas', overview.suspicions],
    ['População total', overview.economy.population],
  ].map(([label, value]) => `<div class="stat"><b>${esc(value)}</b>${esc(label)}</div>`).join('');
  $('diag29-summary').textContent = diag29.honesty;
  $('diag29-stats').innerHTML = [
    ['Versão', diag29.version], ['Schema', 'v' + diag29.schemaVersion],
    ['Contas', diag29.accounts.users], ['Cidades', diag29.accounts.cities],
    ['Saves (KB)', Math.round((diag29.saves.totalBytes || 0) / 1024)],
    ['Problemas em saves', diag29.saves.issues.length],
    ['Conflitos sync', diag29.saves.syncConflicts],
    ['Mundo íntegro', diag29.world && diag29.world.integrity
      ? (diag29.world.integrity.ok ? 'sim' : 'NÃO') : '—'],
  ].map(([label, value]) => `<div class="stat"><b>${esc(value)}</b>${esc(label)}</div>`).join('');
  $('diag29-systems').innerHTML = table(diag29.systems, [
    { label: 'Sistema', key: 'name' }, { label: 'Classificação', key: 'status' },
    { label: 'Evidência', key: 'evidence' },
  ]);
  $('metrics').textContent = `Requisições: ${metrics.requests} · Erros: ${metrics.errors} · ` +
    `Latência média: ${metrics.avgLatencyMs} ms · Syncs: ${metrics.syncs} · Conflitos: ${metrics.syncConflicts} · ` +
    `Falhas de login: ${metrics.authFailures} · Rate-limit: ${metrics.rateLimited}`;
  $('events').innerHTML = table(events.events, [
    { label: 'Evento', render: (e) => `${esc(e.title)}<br><span class="muted">${esc(e.metric)} ≥ ${e.target} · ${esc(e.status)}</span>` },
    { label: 'Janela', render: (e) => `${new Date(e.startsAt).toLocaleString('pt-BR')} → ${new Date(e.endsAt).toLocaleString('pt-BR')}` },
    { label: 'Ação', render: (e) => e.status === 'closed' ? '—' : `<button class="ghost" data-close-event="${e.id}">Encerrar</button>` },
  ]);
  $('users').innerHTML = table(users.users, [
    { label: 'Jogador', render: (u) => `${esc(u.displayName)}<br><span class="muted">${esc(u.email || 'convidado')} · ${esc(u.role)}</span>` },
    { label: 'Cidade', render: (u) => u.cityName ? `${esc(u.cityName)} · Nv. ${u.level} · 👥 ${u.population}` : '—' },
    { label: 'Cadastro', render: (u) => new Date(u.createdAt).toLocaleDateString('pt-BR') },
  ]);
  $('cities').innerHTML = table(cities.cities, [
    { label: 'Cidade', key: 'cityName' }, { label: 'Dono', key: 'displayName' },
    { label: 'Nível', key: 'level' }, { label: 'População', key: 'population' },
    { label: 'Revisão', key: 'revision' },
    { label: 'Atualizada', render: (c) => new Date(c.updatedAt).toLocaleString('pt-BR') },
  ]);
  $('reports').innerHTML = table(reports.reports, [
    { label: 'De → Para', render: (r) => `${esc(r.reporter)} → ${esc(r.reported)}` },
    { label: 'Motivo', key: 'reason' }, { label: 'Status', key: 'status' },
    { label: 'Ação', render: (r) => r.status === 'open' ? `<button class="ghost" data-resolve-report="${r.id}">Resolver</button>` : '—' },
  ]);
  $('tickets').innerHTML = table(tickets.tickets, [
    { label: 'Assunto', render: (t) => `${esc(t.subject)}<br><span class="muted">${esc(t.kind)} · ${esc(t.userName)} · ${esc(t.status)}</span>` },
    { label: 'Ação', render: (t) => `<button class="ghost" data-open-ticket="${t.id}">Abrir</button>` },
  ]);
  $('missions').textContent = `${missions.missions.length} missões permanentes e ${missions.achievements.length} conquistas no catálogo. ${missions.note}`;
  $('purchases').textContent = purchases.purchases.length
    ? `${purchases.purchases.length} compra(s) registrada(s).` : purchases.note;
  $('audit').innerHTML = '<h3 style="font-size:14px">Auditoria</h3>' + table(audit.audit.slice(0, 20), [
    { label: 'Ação', key: 'action' }, { label: 'Detalhe', key: 'detail' },
    { label: 'Quando', render: (a) => new Date(a.createdAt).toLocaleString('pt-BR') },
  ]) + '<h3 style="font-size:14px">Suspeitas (sem punição automática)</h3>' + table(audit.suspicions, [
    { label: 'Usuário', key: 'userId' }, { label: 'Detalhe', key: 'detail' },
    { label: 'Quando', render: (a) => new Date(a.createdAt).toLocaleString('pt-BR') },
  ]);

  // ----- Fase 6: operação -----
  $('ops-disclaimer').textContent = ops.disclaimer;
  $('ops-stats').innerHTML = [
    ['Ambiente', ops.environment], ['Banco', ops.database],
    ['Tamanho do banco', `${Math.round(ops.dbSizeBytes / 1024)} KB`],
    ['Alertas abertos', ops.alerts.filter((a) => !a.acknowledgedAt).length],
    ['Recursos pendentes', ops.pendingAppeals],
    ['Backups guardados', ops.backups.length],
  ].map(([label, value]) => `<div class="stat"><b>${esc(value)}</b>${esc(label)}</div>`).join('');
  $('ops-metrics').textContent =
    `Latência média ${ops.metrics.avgLatencyMs} ms · p95 ${ops.metrics.p95LatencyMs} ms · ` +
    `erros ${ops.metrics.errorRatePct}% · uptime ${Math.round(ops.metrics.uptimeMs / 60000)} min · ` +
    `backup automático: ${ops.backupConfig.intervalMs > 0 ? `a cada ${Math.round(ops.backupConfig.intervalMs / 60000)} min` : 'desligado'}`;
  $('ops-alerts').innerHTML = table(ops.alerts.slice(0, 20), [
    { label: 'Severidade', key: 'severity' }, { label: 'Alerta', key: 'detail' },
    { label: 'Quando', render: (a) => new Date(a.createdAt).toLocaleString('pt-BR') },
    { label: 'Ação', render: (a) => a.acknowledgedAt ? 'reconhecido'
      : `<button class="ghost" data-ack-alert="${a.id}">Reconhecer</button>` },
  ]);
  $('ops-backups').innerHTML = table(ops.backups.slice(0, 10), [
    { label: 'Arquivo', key: 'fileName' },
    { label: 'Tamanho', render: (b) => `${Math.round(b.sizeBytes / 1024)} KB` },
    { label: 'Quando', render: (b) => new Date(b.modifiedAt).toLocaleString('pt-BR') },
  ]);
  $('ops-economy').textContent =
    `${economy.cities} cidades sincronizadas · moedas total ${economy.coins.total} (mediana ${economy.coins.median}) · ` +
    `gemas total ${economy.gems.total} · marketplace ${economy.marketplace.transactions} transações, ` +
    `volume ${economy.marketplace.volumeCoins}, taxas ${economy.marketplace.taxesCoins} · ` +
    `presentes ${economy.gifts.count} · recompensas de eventos ${economy.eventRewards.claims}. ${economy.disclaimer}`;
  $('ops-satisfaction').textContent = satisfaction.responses
    ? `${satisfaction.responses} resposta(s), média ${satisfaction.avgScore}/5.`
    : 'Nenhuma resposta ainda.';
  $('ops-experiments').innerHTML = table(experiments.experiments, [
    { label: 'Experimento', render: (e) => `<b>${esc(e.name)}</b><br><span class="muted">${esc(e.hypothesis)}</span>` },
    { label: 'Status', key: 'status' },
    { label: 'Atribuições', render: (e) => e.assignments.map((a) => `${esc(a.variant)}: ${a.n}`).join(' · ') || '—' },
    { label: 'Decisão', render: (e) => esc(e.decision || '—') },
  ]);
  $('punishments').innerHTML = table(punishments.punishments.slice(0, 30), [
    { label: 'Jogador', render: (x) => `${esc(x.userName)} (#${x.userId})` },
    { label: 'Tipo', render: (x) => ({ warning: 'advertência', mute: 'silêncio', suspend: 'suspensão' }[x.kind] || x.kind) },
    { label: 'Motivo', key: 'reason' },
    { label: 'Recurso', render: (x) => x.appealStatus === 'pending'
      ? `${esc(x.appealText || '')}<br><button class="ghost" data-appeal-accept="${x.id}">Aceitar recurso</button>
         <button class="ghost" data-appeal-reject="${x.id}">Manter punição</button>`
      : esc({ none: 'nenhum', accepted: 'aceito', rejected: 'mantido' }[x.appealStatus] || x.appealStatus) },
    { label: 'Ação', render: (x) => x.revokedAt ? 'encerrada'
      : `<button class="ghost" data-revoke-punishment="${x.id}">Encerrar</button>` },
  ]);
  $('suggestions-admin').innerHTML = table(suggestionsAdmin.suggestions.slice(0, 30), [
    { label: 'Sugestão', render: (x) => `<b>${esc(x.title)}</b><br><span class="muted">${esc(x.authorName)} · ${esc(x.category)} · 👍 ${x.votes}</span>` },
    { label: 'Triagem', render: (x) => `<select data-triage="${x.id}">
      ${['nova', 'em-analise', 'planejada', 'recusada', 'concluida'].map((t) =>
        `<option value="${t}" ${x.triage === t ? 'selected' : ''}>${t}</option>`).join('')}</select>` },
  ]);
  document.querySelectorAll('[data-ack-alert]').forEach((btn) => {
    btn.onclick = async () => { await api(`/api/admin/alerts/${btn.dataset.ackAlert}/ack`, { method: 'POST', body: {} }); refresh(); };
  });
  document.querySelectorAll('[data-revoke-punishment]').forEach((btn) => {
    btn.onclick = async () => { await api(`/api/admin/punishments/${btn.dataset.revokePunishment}/revoke`, { method: 'POST', body: {} }); refresh(); };
  });
  document.querySelectorAll('[data-appeal-accept]').forEach((btn) => {
    btn.onclick = async () => { await api(`/api/admin/punishments/${btn.dataset.appealAccept}/appeal-accept`, { method: 'POST', body: {} }); refresh(); };
  });
  document.querySelectorAll('[data-appeal-reject]').forEach((btn) => {
    btn.onclick = async () => { await api(`/api/admin/punishments/${btn.dataset.appealReject}/appeal-reject`, { method: 'POST', body: {} }); refresh(); };
  });
  document.querySelectorAll('[data-triage]').forEach((sel) => {
    sel.onchange = async () => {
      await api(`/api/admin/suggestions/${sel.dataset.triage}/triage`,
        { method: 'POST', body: { triage: sel.value } });
      refresh();
    };
  });

  // ----- Fase 7: métricas de negócio (dados reais, com rótulos honestos) -----
  $('biz-note').textContent = business.collectionNote;
  const bizStat = (value, label, sufficient = true) =>
    `<div class="stat"><b>${sufficient ? esc(value) : '—'}</b>${esc(label)}${sufficient ? '' : '<br><span class="muted">sem dados suficientes</span>'}</div>`;
  $('biz-stats').innerHTML = [
    bizStat(business.accounts.totalPlayers, 'Contas de jogadores'),
    bizStat(business.accounts.new7d, 'Novas contas (7d)'),
    bizStat(business.accounts.new30d, 'Novas contas (30d)'),
    bizStat(business.active.dau, 'Ativos hoje (DAU)', business.active.sufficient.dau),
    bizStat(business.active.wau7d, 'Ativos 7d (WAU)', business.active.sufficient.wau7d),
    bizStat(business.active.mau30d, 'Ativos 30d (MAU)', business.active.sufficient.mau30d),
    bizStat(business.sessions.userDays30d, 'Dias ativos 30d (sessões aprox.)', business.sessions.sufficient),
    bizStat(business.events.participants, 'Participantes de eventos'),
    bizStat(business.satisfaction.avgScore ?? '—',
      `Satisfação média (${business.satisfaction.responses} resp.)`,
      business.satisfaction.responses > 0),
    bizStat(`${business.errors.errorRatePct}%`, 'Erros 5xx desde o boot'),
    bizStat(business.promo.redemptions, 'Resgates promocionais'),
  ].join('');
  $('biz-detail').textContent =
    `Convidados ${business.accounts.guests} · com e-mail ${business.accounts.registered} · ` +
    `com cidade na nuvem ${business.accounts.withCity}. ${business.active.note} ` +
    `Eventos: ${business.events.participations} participações, ${business.events.claims} recompensas resgatadas, ` +
    `${business.events.activeEvents} ativo(s). Erros: ${business.errors.errorsSinceBoot} em ` +
    `${business.errors.requestsSinceBoot} requisições desde o boot; conflitos de sync ${business.errors.syncConflictsSinceBoot}. ` +
    (business.loyalty.unlocksByMilestone.length
      ? `Marcos de fidelidade: ${business.loyalty.unlocksByMilestone.map((m) => `${m.milestoneKey}: ${m.n}`).join(' · ')}.`
      : 'Nenhum marco de fidelidade desbloqueado ainda.');
  $('biz-cohorts').innerHTML = table(business.retention.cohorts, [
    { label: 'Coorte (semana do cadastro)', key: 'cohortStart' },
    { label: 'Contas', key: 'size' },
    { label: 'Retidos na 2ª semana', render: (c) => c.sufficient
      ? `${c.retainedWeek2} (${c.retentionWeek2Pct}%)` : 'sem dados suficientes' },
  ]);

  // ----- Fase 7: códigos promocionais -----
  $('promo-codes').innerHTML = table(promo.codes, [
    { label: 'Código', render: (p) => `<b>${esc(p.code)}</b><br><span class="muted">${esc(p.description || '')}</span>` },
    { label: 'Recompensa', render: (p) => `🪙 ${p.coins} · 💎 ${p.gems}` },
    { label: 'Usos', render: (p) => `${p.usedCount} / ${p.maxUses === null ? '∞' : p.maxUses}` },
    { label: 'Validade', render: (p) => p.expiresAt
      ? new Date(p.expiresAt).toLocaleString('pt-BR') : 'sem expiração' },
    { label: 'Status', key: 'status' },
    { label: 'Ação', render: (p) => p.active
      ? `<button class="ghost" data-promo-deactivate="${p.id}">Desativar</button>`
      : `<button class="ghost" data-promo-activate="${p.id}">Reativar</button>` },
  ]);
  $('promo-redemptions').innerHTML = table(promo.recentRedemptions.slice(0, 30), [
    { label: 'Código', key: 'code' }, { label: 'Jogador', key: 'userName' },
    { label: 'Recompensa', render: (r) => `🪙 ${r.coins} · 💎 ${r.gems}` },
    { label: 'Status', render: (r) => r.status === 'applied' ? 'creditado' : 'pendente' },
    { label: 'Quando', render: (r) => new Date(r.createdAt).toLocaleString('pt-BR') },
  ]);
  document.querySelectorAll('[data-promo-deactivate]').forEach((btn) => {
    btn.onclick = async () => {
      await api(`/api/admin/promo/${btn.dataset.promoDeactivate}/deactivate`, { method: 'POST', body: {} });
      refresh();
    };
  });
  document.querySelectorAll('[data-promo-activate]').forEach((btn) => {
    btn.onclick = async () => {
      await api(`/api/admin/promo/${btn.dataset.promoActivate}/activate`, { method: 'POST', body: {} });
      refresh();
    };
  });

  // ----- Fase 10: universo persistente -----
  $('world-summary').textContent =
    `Dia ${world.calendar.day} · ${world.calendar.dayOfMonth}/${world.calendar.monthName}/ano ${world.calendar.year} · ` +
    `${world.calendar.seasonName} · ciclo ${world.calendar.cycleName} · revisão ${world.revision}` +
    `${world.paused ? ' · PAUSADO' : ''}${world.pendingDays ? ` · ${world.pendingDays} dia(s) pendente(s)` : ''} · ` +
    `integridade: ${world.integrity.ok ? 'ok' : world.integrity.problems.join('; ')}`;
  $('world-stats').innerHTML = [
    ['Civilizações', world.civilizations], ['Cidades NPC', world.cities],
    ['População NPC', world.population], ['Eventos ativos', world.activeEvents.length],
    ['Histórico', world.historyCount], ['Jogadores no mundo', world.players],
    ['Contribuições (moedas)', world.contributionsTotal],
  ].map(([label, value]) => `<div class="stat"><b>${esc(value)}</b>${esc(label)}</div>`).join('');
  $('world-markets').innerHTML = table(world.markets, [
    { label: 'Mercado', render: (m) => esc(m.name) },
    { label: 'Preço', key: 'price' }, { label: 'Base', key: 'basePrice' },
    { label: 'Oferta', key: 'supply' }, { label: 'Demanda', key: 'demand' },
    { label: 'Tendência', key: 'trend' },
  ]) + table(world.projects, [
    { label: 'Projeto', render: (p) => `${esc(p.emoji)} ${esc(p.name)}` },
    { label: 'Progresso', render: (p) => `${p.progress} / ${p.goal}${p.completed ? ' · concluído' : ''}` },
  ]);
  // ----- Fase 11: sociedade global (moderação/antifraude) -----
  $('society-stats').innerHTML = [
    ['Organizações', society.counts.organizations],
    ['Ordens abertas', society.counts.openOrders],
    ['Contratos ativos', society.counts.activeContracts],
    ['Projetos abertos', society.counts.openProjects],
    ['Disputas abertas', society.counts.openDisputes],
    ['Sinais antifraude abertos', society.counts.openFraudFlags],
    ['Contestações abertas', society.counts.openRepContests],
  ].map(([label, value]) => `<div class="stat"><b>${esc(value)}</b>${esc(label)}</div>`).join('');
  $('society-inflation').textContent = society.inflation.note + ' '
    + society.inflation.markets.map((m) => m.marketplaceAvg === null
      ? `${m.resource}: sem negociações`
      : `${m.resource}: marketplace ${m.marketplaceAvg} × mundo ${m.worldPrice} (${m.ratio}×)`).join(' · ');
  $('society-disputes').innerHTML = table(society.disputes, [
    { label: 'ID', key: 'id' }, { label: 'TX', key: 'tx_id' },
    { label: 'Quem abriu', key: 'opener_id' },
    { label: 'Motivo', render: (r) => esc(r.reason) },
    { label: 'Status', key: 'status' },
    { label: 'Ação', render: (r) => r.status === 'open'
      ? `<button class="ghost" data-soc-dispute-refund="${r.id}">Reembolsar</button>
         <button class="ghost" data-soc-dispute-reject="${r.id}">Rejeitar</button>` : '' },
  ]);
  $('society-flags').innerHTML = table(society.fraudFlags, [
    { label: 'ID', key: 'id' }, { label: 'Usuário', key: 'user_id' },
    { label: 'Sinal', key: 'kind' },
    { label: 'Detalhe', render: (r) => esc(r.detail) },
    { label: 'Status', key: 'status' },
    { label: 'Ação', render: (r) => r.status === 'open'
      ? `<button class="ghost" data-soc-flag-review="${r.id}">Marcar revisado</button>` : '' },
  ]);
  $('society-contests').innerHTML = table(society.repContests, [
    { label: 'ID', key: 'id' }, { label: 'Usuário', key: 'user_id' },
    { label: 'Motivo', render: (r) => esc(r.reason) },
    { label: 'Status', key: 'status' },
    { label: 'Ação', render: (r) => r.status === 'open'
      ? `<button class="ghost" data-soc-contest-accept="${r.id}">Aceitar (reverter)</button>
         <button class="ghost" data-soc-contest-reject="${r.id}">Rejeitar</button>` : '' },
  ]);
  $('society-orgs').innerHTML = table(society.organizations, [
    { label: 'ID', key: 'id' }, { label: 'Nome', render: (r) => esc(r.name) },
    { label: 'Tipo', key: 'type' }, { label: 'Membros', key: 'memberCount' },
    { label: 'Status', key: 'status' },
    { label: 'Ação', render: (r) => r.status === 'active'
      ? `<button class="ghost" data-soc-org-suspend="${r.id}">Suspender</button>`
      : `<button class="ghost" data-soc-org-reactivate="${r.id}">Reativar</button>` },
  ]);
  const socAct = (path, body = {}) => api(path, { method: 'POST', body }).then(refresh);
  document.querySelectorAll('[data-soc-dispute-refund]').forEach((b) => {
    b.onclick = () => socAct(`/api/admin/society/disputes/${b.dataset.socDisputeRefund}/resolve`,
      { decision: 'refund', note: 'Resolvida pelo painel' });
  });
  document.querySelectorAll('[data-soc-dispute-reject]').forEach((b) => {
    b.onclick = () => socAct(`/api/admin/society/disputes/${b.dataset.socDisputeReject}/resolve`,
      { decision: 'reject', note: 'Sem evidência suficiente' });
  });
  document.querySelectorAll('[data-soc-flag-review]').forEach((b) => {
    b.onclick = () => socAct(`/api/admin/society/fraud-flags/${b.dataset.socFlagReview}/review`,
      { note: 'Revisado pelo painel' });
  });
  document.querySelectorAll('[data-soc-contest-accept]').forEach((b) => {
    b.onclick = () => socAct(`/api/admin/society/rep-contests/${b.dataset.socContestAccept}/decide`,
      { decision: 'accept', note: 'Contestação aceita' });
  });
  document.querySelectorAll('[data-soc-contest-reject]').forEach((b) => {
    b.onclick = () => socAct(`/api/admin/society/rep-contests/${b.dataset.socContestReject}/decide`,
      { decision: 'reject', note: 'Registro mantido' });
  });
  document.querySelectorAll('[data-soc-org-suspend]').forEach((b) => {
    b.onclick = () => socAct(`/api/admin/society/orgs/${b.dataset.socOrgSuspend}/suspend`,
      { reason: 'Suspensa pelo painel' });
  });
  document.querySelectorAll('[data-soc-org-reactivate]').forEach((b) => {
    b.onclick = () => socAct(`/api/admin/society/orgs/${b.dataset.socOrgReactivate}/reactivate`, {});
  });
  document.querySelectorAll('[data-close-event]').forEach((btn) => {
    btn.onclick = async () => { await api(`/api/admin/events/${btn.dataset.closeEvent}/close`, { method: 'POST', body: {} }); refresh(); };
  });
  document.querySelectorAll('[data-resolve-report]').forEach((btn) => {
    btn.onclick = async () => { await api(`/api/admin/reports/${btn.dataset.resolveReport}/resolve`, { method: 'POST', body: {} }); refresh(); };
  });
  document.querySelectorAll('[data-open-ticket]').forEach((btn) => {
    btn.onclick = () => openTicket(Number(btn.dataset.openTicket));
  });
}

async function openTicket(id) {
  const data = await api(`/api/tickets/${id}`);
  $('ticket-detail').innerHTML = `<h3 style="font-size:14px">${esc(data.ticket.subject)}</h3>` +
    data.messages.map((m) => `<p><b>${esc(m.author)}${m.authorRole === 'admin' ? ' (admin)' : ''}:</b> ${esc(m.body)}</p>`).join('') +
    `<textarea id="ticket-reply" rows="3" placeholder="Responder…"></textarea>
     <button id="btn-ticket-reply">Responder</button>`;
  $('btn-ticket-reply').onclick = async () => {
    await api(`/api/tickets/${id}/messages`, { method: 'POST', body: { body: $('ticket-reply').value } });
    openTicket(id); refresh();
  };
}

async function showPanel() {
  $('login-card').style.display = 'none';
  $('panel').style.display = '';
  $('btn-refresh').style.display = '';
  $('btn-logout').style.display = '';
  await refresh();
}

$('btn-login').onclick = async () => {
  $('login-error').textContent = '';
  try {
    const data = await api('/api/auth/login', {
      method: 'POST',
      body: { email: $('login-email').value, password: $('login-password').value },
    });
    if (data.user.role !== 'admin') throw new Error('Esta conta não é administrativa.');
    token = data.token;
    sessionStorage.setItem('cityEmpireAdminToken', token);
    $('who').textContent = data.user.email;
    await showPanel();
  } catch (e) {
    $('login-error').textContent = e.message;
  }
};
$('btn-logout').onclick = async () => {
  try { await api('/api/auth/logout', { method: 'POST', body: {} }); } catch { /* já saiu */ }
  token = '';
  sessionStorage.removeItem('cityEmpireAdminToken');
  location.reload();
};
$('btn-refresh').onclick = () => refresh().catch((e) => alert(e.message));
async function worldControl(action) {
  try {
    const days = Number($('world-days').value) || 30;
    const data = await api('/api/admin/world/control', { method: 'POST',
      body: action === 'advance' ? { action, days } : { action } });
    $('world-msg').textContent = `Mundo: ${action} aplicado (dia ${data.calendar.day}, revisão ${data.revision}).`;
    refresh();
  } catch (e) { $('world-msg').textContent = e.message; }
}
$('btn-soc-investigate').onclick = async () => {
  try {
    const data = await api(`/api/admin/society/investigate/${$('soc-investigate-id').value}`);
    $('soc-investigate-out').textContent = JSON.stringify(data, null, 1).slice(0, 6000);
  } catch (e) { $('soc-investigate-out').textContent = e.message; }
};
$('btn-diag29-run').onclick = async () => {
  try {
    const data = await api('/api/admin/diagnostics29/run', { method: 'POST', body: {} });
    $('diag29-msg').textContent = data.ok
      ? 'Diagnóstico íntegro e registrado. 🧩'
      : 'Diagnóstico com pendências — ver sistemas/saves acima. ⚠️';
    refresh();
  } catch (e) { $('diag29-msg').textContent = e.message; }
};
$('btn-world-pause').onclick = () => worldControl('pause');
$('btn-world-resume').onclick = () => worldControl('resume');
$('btn-world-advance').onclick = () => worldControl('advance');
$('btn-backup').onclick = async () => {
  $('backup-msg').textContent = 'Gerando backup…';
  try {
    const data = await api('/api/admin/backup', { method: 'POST', body: {} });
    $('backup-msg').textContent = `Backup criado: ${data.backup.fileName} (${Math.round(data.backup.sizeBytes / 1024)} KB).`;
    refresh();
  } catch (e) { $('backup-msg').textContent = e.message; }
};
$('btn-punish').onclick = async () => {
  try {
    await api('/api/admin/punishments', { method: 'POST', body: {
      userId: Number($('pun-user').value), kind: $('pun-kind').value,
      hours: Number($('pun-hours').value), reason: $('pun-reason').value } });
    $('pun-msg').textContent = 'Punição registrada e jogador avisado.';
    refresh();
  } catch (e) { $('pun-msg').textContent = e.message; }
};
$('btn-promo-create').onclick = async () => {
  try {
    const days = Number($('promo-days').value);
    const maxUses = $('promo-max').value === '' ? null : Number($('promo-max').value);
    const data = await api('/api/admin/promo', { method: 'POST', body: {
      code: $('promo-code').value || undefined,
      description: $('promo-desc').value,
      coins: Number($('promo-coins').value),
      gems: Number($('promo-gems').value),
      maxUses,
      expiresAt: days > 0 ? Date.now() + days * 24 * 3600 * 1000 : null,
    } });
    $('promo-msg').textContent = `Código criado: ${data.promo.code} (${data.promo.status}).`;
    $('promo-code').value = '';
    refresh();
  } catch (e) { $('promo-msg').textContent = e.message; }
};
$('btn-event-create').onclick = async () => {
  try {
    const days = Math.max(1, Number($('ev-days').value) || 7);
    await api('/api/admin/events', { method: 'POST', body: {
      title: $('ev-title').value, description: $('ev-desc').value, metric: $('ev-metric').value,
      target: Number($('ev-target').value), rewardCoins: Number($('ev-coins').value),
      rewardGems: Number($('ev-gems').value), rewardTokens: Number($('ev-tokens').value),
      startsAt: Date.now(), endsAt: Date.now() + days * 24 * 3600 * 1000,
    } });
    $('ev-msg').textContent = 'Evento criado.';
    refresh();
  } catch (e) { $('ev-msg').textContent = e.message; }
};
$('btn-news-create').onclick = async () => {
  try {
    await api('/api/admin/news', { method: 'POST', body: {
      kind: $('news-kind').value, title: $('news-title').value, body: $('news-body').value } });
    $('news-msg').textContent = 'Publicado.';
    $('news-title').value = ''; $('news-body').value = '';
  } catch (e) { $('news-msg').textContent = e.message; }
};

if (token) {
  api('/api/me').then(async (data) => {
    if (data.user.role !== 'admin') throw new Error('sem acesso');
    $('who').textContent = data.user.email || '';
    await showPanel();
  }).catch(() => { token = ''; sessionStorage.removeItem('cityEmpireAdminToken'); });
}
