// City Empire — cliente online puro (Fase 3, testável sem DOM)
// Fala com o backend real (server/). Sem servidor alcançável, devolve
// estado 'offline'/'unavailable' — nunca finge conexão nem sucesso.

export const ONLINE_STORAGE_KEY = 'cityEmpireOnlineV1';

// Fase 7 (cross-platform): versão deste cliente. O servidor expõe
// minClientVersion/latestClientVersion em /api/version e /health; o
// cliente compara e avisa o jogador quando precisa atualizar. Manter em
// sincronia com package.json e server/app.mjs (teste da Fase 7 confere).
// Fase 11 (sociedade global): cliente sobe para 1.6.0-beta.
// Fase 12 (geopolítica): cliente sobe para 1.7.0-beta.
// Fase 20 (expansão cósmica integrada): cliente 1.17.0-beta.
export const CLIENT_VERSION = '1.25.0-beta';

// Fase 10: espelho local do mundo vivo do servidor. É só um cache rotulado
// com a idade — sem servidor, o cliente mostra o espelho como espelho e
// nunca finge que são dados novos.
export const WORLD_MIRROR_KEY = 'cityEmpireWorldMirrorV1';

export function makeIdempotencyKey(prefix) {
  return `${prefix || 'world'}-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`;
}

function defaultWorldStorage() {
  return {
    getItem: (k) => { try { return localStorage.getItem(k); } catch { return null; } },
    setItem: (k, v) => { try { localStorage.setItem(k, v); } catch { /* ignore */ } },
    removeItem: (k) => { try { localStorage.removeItem(k); } catch { /* ignore */ } },
  };
}

// Salva {fetchedAt, revision, data}. Só aceita objeto de mundo de verdade;
// qualquer outra coisa devolve null e não grava nada inventado.
export function saveWorldMirror(storage, data, now) {
  if (!data || typeof data !== 'object' || Array.isArray(data)) return null;
  const store = storage || defaultWorldStorage();
  const mirror = {
    fetchedAt: Number(now) || Date.now(),
    revision: Number(data.revision) || 0,
    data,
  };
  try { store.setItem(WORLD_MIRROR_KEY, JSON.stringify(mirror)); } catch { return null; }
  return mirror;
}

// Devolve o espelho salvo ou null (ausente/corrompido). Nunca inventa dados.
export function loadWorldMirror(storage) {
  const store = storage || defaultWorldStorage();
  try {
    const raw = store.getItem(WORLD_MIRROR_KEY);
    const parsed = raw ? JSON.parse(raw) : null;
    if (!parsed || typeof parsed !== 'object') return null;
    if (!parsed.data || typeof parsed.data !== 'object' || Array.isArray(parsed.data)) return null;
    if (!Number(parsed.fetchedAt)) return null;
    return {
      fetchedAt: Number(parsed.fetchedAt),
      revision: Number(parsed.revision) || Number(parsed.data.revision) || 0,
      data: parsed.data,
    };
  } catch {
    return null;
  }
}

// Idade do espelho em ms, ou null sem espelho válido.
export function worldMirrorAge(mirror, now) {
  if (!mirror || !Number(mirror.fetchedAt)) return null;
  return Math.max(0, (Number(now) || Date.now()) - Number(mirror.fetchedAt));
}

export function formatWorldMirrorAge(ageMs) {
  if (ageMs === null || ageMs === undefined || !Number.isFinite(Number(ageMs))) return 'idade desconhecida';
  const ms = Math.max(0, Number(ageMs));
  if (ms < 60 * 1000) return 'agora mesmo';
  const minutes = Math.floor(ms / 60000);
  if (minutes < 60) return `há ${minutes} min`;
  const hours = Math.floor(minutes / 60);
  if (hours < 48) return `há ${hours}h`;
  const days = Math.floor(hours / 24);
  return `há ${days} dia${days === 1 ? '' : 's'}`;
}

function unwrapWorldData(value) {
  if (!value || typeof value !== 'object') return null;
  // Aceita tanto o payload do /api/world quanto o espelho {data: payload}.
  if (!value.calendar && value.data && typeof value.data === 'object') return value.data;
  return value;
}

// Resumo curto, em PT-BR, do que mudou entre dois retratos do mundo:
// calendário, eventos novos, maiores variações de preço e projetos
// concluídos. Sem retrato anterior (primeira vez) devolve [] — não há
// comparação honesta a fazer.
export function summarizeWorldChanges(oldData, newData) {
  const oldWorld = unwrapWorldData(oldData);
  const newWorld = unwrapWorldData(newData);
  if (!oldWorld || !newWorld) return [];
  const changes = [];

  const oldDay = Number(oldWorld.calendar && oldWorld.calendar.day);
  const newDay = Number(newWorld.calendar && newWorld.calendar.day);
  if (Number.isFinite(oldDay) && Number.isFinite(newDay) && newDay > oldDay) {
    const days = newDay - oldDay;
    const cal = newWorld.calendar || {};
    const when = cal.monthName
      ? ` (agora: ${cal.dayOfMonth || '?'} de ${cal.monthName} de ${cal.year || '?'})` : '';
    changes.push(`O calendário mundial avançou ${days} dia${days === 1 ? '' : 's'}${when}.`);
  }

  const oldEventIds = new Set((Array.isArray(oldWorld.events) ? oldWorld.events : [])
    .map((e) => e && e.id));
  const newEvents = (Array.isArray(newWorld.events) ? newWorld.events : [])
    .filter((e) => e && !oldEventIds.has(e.id));
  for (const event of newEvents.slice(0, 2)) {
    changes.push(`Novo evento mundial: ${event.title || event.kind || 'evento sem título'}.`);
  }
  if (newEvents.length > 2) {
    changes.push(`E mais ${newEvents.length - 2} evento(s) mundial(is) novo(s).`);
  }

  const oldMarkets = new Map((Array.isArray(oldWorld.markets) ? oldWorld.markets : [])
    .filter((m) => m && m.id !== undefined).map((m) => [m.id, m]));
  const priceMoves = [];
  for (const market of (Array.isArray(newWorld.markets) ? newWorld.markets : [])) {
    if (!market || market.id === undefined) continue;
    const before = oldMarkets.get(market.id);
    const oldPrice = Number(before && before.price);
    const newPrice = Number(market.price);
    if (!before || !Number.isFinite(oldPrice) || !Number.isFinite(newPrice) || oldPrice <= 0) continue;
    const pct = ((newPrice - oldPrice) / oldPrice) * 100;
    if (Math.abs(pct) >= 1) priceMoves.push({ market, newPrice, pct });
  }
  priceMoves.sort((a, b) => Math.abs(b.pct) - Math.abs(a.pct));
  for (const move of priceMoves.slice(0, 2)) {
    const name = move.market.name || move.market.id;
    const direction = move.pct > 0 ? 'subiu' : 'caiu';
    changes.push(`Preço de ${name} ${direction} ${Math.abs(move.pct).toFixed(0)}% `
      + `(agora 🪙 ${move.newPrice}).`);
  }

  const oldProjects = new Map((Array.isArray(oldWorld.projects) ? oldWorld.projects : [])
    .filter((p) => p && p.id !== undefined).map((p) => [p.id, p]));
  for (const project of (Array.isArray(newWorld.projects) ? newWorld.projects : [])) {
    if (!project || !project.completed) continue;
    const before = oldProjects.get(project.id);
    if (before && !before.completed) {
      changes.push(`Projeto global concluído: ${project.name || project.id}.`);
    }
  }

  return changes.slice(0, 6);
}

export function compareVersions(a, b) {
  const parse = (v) => String(v || '0').split('-')[0].split('.')
    .map((n) => Math.max(0, Math.floor(Number(n) || 0)));
  const pa = parse(a); const pb = parse(b);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const diff = (pa[i] || 0) - (pb[i] || 0);
    if (diff) return diff > 0 ? 1 : -1;
  }
  return 0;
}

// 'ok' | 'update-available' (há versão nova, mas esta ainda sincroniza) |
// 'update-required' (abaixo do mínimo do servidor: sync é recusado).
export function checkCompatibility(clientVersion, serverInfo) {
  if (!serverInfo) return 'ok';
  const min = serverInfo.minClientVersion;
  const latest = serverInfo.latestClientVersion || serverInfo.version;
  if (min && compareVersions(clientVersion, min) < 0) return 'update-required';
  if (latest && compareVersions(clientVersion, latest) < 0) return 'update-available';
  return 'ok';
}

export function defaultApiUrl(locationLike) {
  // Servido pelo backend -> mesma origem. Arquivo único (file:) ou outro
  // host estático -> sem API padrão: o jogador informa a URL no painel.
  if (!locationLike || !/^https?:$/.test(locationLike.protocol || '')) return '';
  return locationLike.origin || '';
}

export function decideSync({ knownRevision = 0, serverRevision = 0, hasServerCity = false }) {
  if (!hasServerCity) return 'push-first';
  if (serverRevision === knownRevision) return 'push';
  if (serverRevision > knownRevision) return 'conflict'; // nuvem mudou: jogador escolhe
  return 'push';
}

export function summarizeSave(save) {
  if (!save || typeof save !== 'object') return null;
  return {
    cityName: save.cityName || 'Cidade',
    coins: Math.floor(save.coins || 0),
    gems: Math.floor(save.gems || 0),
    buildings: Array.isArray(save.buildings) ? save.buildings.length : 0,
    population: Math.floor(save.population || 0),
  };
}

// 1.25 (servidor dormindo): retry com backoff só onde é seguro — GETs e
// POSTs com idempotencyKey (o servidor deduplica). Erro de rede ou
// 502/503/504 (servidor acordando) tenta de novo; 4xx nunca repete.
export const RETRY_DELAYS_MS = [700, 1800, 4000];
export const HEALTH_RETRY_DELAYS_MS = [1000, 2500, 5000, 8000];
export function isRetryableRequest(method, body, options = {}) {
  if (options.retry === false || options.keepalive) return false;
  if (options.retry === true) return true;
  if (!method || method === 'GET') return true;
  return !!(body && typeof body === 'object' && body.idempotencyKey);
}
export function createOnlineClient({ fetchFn, storage, getApiUrl, sleepFn, onRetry } = {}) {
  const sleep = sleepFn || ((ms) => new Promise((resolve) => setTimeout(resolve, ms)));
  const doFetch = fetchFn || ((...args) => fetch(...args));
  const store = storage || {
    getItem: (k) => { try { return localStorage.getItem(k); } catch { return null; } },
    setItem: (k, v) => { try { localStorage.setItem(k, v); } catch { /* ignore */ } },
    removeItem: (k) => { try { localStorage.removeItem(k); } catch { /* ignore */ } },
  };
  let session = loadSession();

  function loadSession() {
    try {
      const raw = store.getItem(ONLINE_STORAGE_KEY);
      const parsed = raw ? JSON.parse(raw) : null;
      return parsed && typeof parsed === 'object' ? parsed : { token: null, user: null, revision: 0, apiUrl: '' };
    } catch {
      return { token: null, user: null, revision: 0, apiUrl: '' };
    }
  }
  function persist() { store.setItem(ONLINE_STORAGE_KEY, JSON.stringify(session)); }
  function apiUrl() {
    const configured = session.apiUrl || (getApiUrl ? getApiUrl() : '');
    return String(configured || '').replace(/\/+$/, '');
  }

  async function requestOnce(path, options) {
    const base = apiUrl();
    let res;
    try {
      res = await doFetch(base + path, {
        method: options.method || 'GET',
        headers: {
          'Content-Type': 'application/json',
          'X-Client-Version': CLIENT_VERSION,
          ...(session.token ? { Authorization: `Bearer ${session.token}` } : {}),
          ...(options.headers || {}),
        },
        body: options.body ? JSON.stringify(options.body) : undefined,
        keepalive: !!options.keepalive,
      });
    } catch {
      // Sem `data`: fallback offline nunca inventa retrato (contrato F10).
      return { ok: false, status: 0, offline: true,
        error: 'Servidor indisponível. O jogo offline continua normalmente.' };
    }
    let data = {};
    try { data = await res.json(); } catch { /* corpo vazio */ }
    if (res.status === 401 && session.token && !path.startsWith('/api/auth/')) {
      // Sessão expirada/revogada: limpa o token, mantém a cidade local.
      session.token = null; session.user = null; persist();
    }
    return { ok: res.ok, status: res.status, data,
      waking: !res.ok && data && data.code === 'waking',
      error: res.ok ? null : (data.error || `Erro ${res.status}`) };
  }
  async function request(path, options = {}) {
    const base = apiUrl();
    if (!base) return { ok: false, status: 0, offline: true, error: 'Servidor não configurado.' };
    const delays = options.retryDelays || RETRY_DELAYS_MS;
    const retryable = isRetryableRequest(options.method || 'GET', options.body, options);
    let result = await requestOnce(path, options);
    for (let attempt = 0; retryable && attempt < delays.length; attempt++) {
      const transient = result.offline || [502, 503, 504].includes(result.status);
      if (result.ok || !transient) break;
      const notify = options.onRetry || onRetry;
      if (notify) {
        try { notify({ path, attempt: attempt + 1, delayMs: delays[attempt], status: result.status }); }
        catch { /* aviso é opcional */ }
      }
      await sleep(delays[attempt]);
      result = await requestOnce(path, options);
    }
    return result;
  }

  function adoptAuth(data) {
    if (data && data.token) session.token = data.token;
    if (data && data.user) session.user = data.user;
    persist();
    return data;
  }

  return {
    get session() { return session; },
    get apiUrl() { return apiUrl(); },
    setApiUrl(url) { session.apiUrl = String(url || '').trim().replace(/\/+$/, ''); persist(); },
    setRevision(revision) { session.revision = Number(revision) || 0; persist(); },
    clearSession() { session = { token: null, user: null, revision: 0, apiUrl: session.apiUrl || '' }; persist(); },

    async health(options = {}) {
      const base = apiUrl();
      if (!base) return { ok: false, state: 'unconfigured' };
      const delays = options.retryDelays || HEALTH_RETRY_DELAYS_MS;
      let lastWaking = false;
      for (let attempt = 0; attempt <= delays.length; attempt++) {
        try {
          const res = await doFetch(`${base}/health`);
          const data = await res.json().catch(() => ({}));
          if (res.ok) {
            return { ok: true, state: 'online', version: data.version, serverNow: data.serverNow,
              minClientVersion: data.minClientVersion,
              latestClientVersion: data.latestClientVersion || data.version,
              compatibility: checkCompatibility(CLIENT_VERSION, data) };
          }
          lastWaking = data && (data.code === 'waking' || data.state === 'waking');
          if (![502, 503, 504].includes(res.status)) {
            return { ok: false, state: 'unavailable' };
          }
        } catch {
          lastWaking = false;
        }
        if (attempt < delays.length) {
          const notify = options.onRetry || onRetry;
          if (notify) {
            try { notify({ path: '/health', attempt: attempt + 1, delayMs: delays[attempt], waking: true }); }
            catch { /* aviso é opcional */ }
          }
          await sleep(delays[attempt]);
        }
      }
      return { ok: false, state: lastWaking ? 'waking' : 'unavailable', waking: lastWaking };
    },
    async register(payload) { const r = await request('/api/auth/register', { method: 'POST', body: payload }); if (r.ok) adoptAuth(r.data); return r; },
    async login(payload) { const r = await request('/api/auth/login', { method: 'POST', body: payload }); if (r.ok) adoptAuth(r.data); return r; },
    async guest(displayName) { const r = await request('/api/auth/guest', { method: 'POST', body: { displayName } }); if (r.ok) adoptAuth(r.data); return r; },
    async link(payload) { const r = await request('/api/auth/link', { method: 'POST', body: payload }); if (r.ok) adoptAuth(r.data); return r; },
    async recover(payload) { const r = await request('/api/auth/recover', { method: 'POST', body: payload }); if (r.ok) adoptAuth(r.data); return r; },
    async logout() { const r = await request('/api/auth/logout', { method: 'POST', body: {} }); this.clearSession(); return r; },
    me() { return request('/api/me'); },
    updateProfile(payload) { return request('/api/me/profile', { method: 'PUT', body: payload }); },
    exportData() { return request('/api/me/export'); },
    deleteAccount(payload) { return request('/api/me', { method: 'DELETE', body: payload }); },

    pull() { return request('/api/sync'); },
    async push(save, baseRevision, options = {}) {
      const idempotencyKey = options.idempotencyKey
        || `sync-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
      const r = await request('/api/sync', {
        method: 'POST',
        body: { save, baseRevision: Number(baseRevision) || 0, idempotencyKey },
        keepalive: options.keepalive,
      });
      if (r.ok && r.data.revision) { session.revision = r.data.revision; persist(); }
      return r;
    },
    syncLog() { return request('/api/sync/log'); },

    events() { return request('/api/events'); },
    joinEvent(id) { return request(`/api/events/${id}/join`, { method: 'POST', body: {} }); },
    claimEvent(id) {
      return request(`/api/events/${id}/claim`, { method: 'POST',
        body: { idempotencyKey: `event-claim-${id}-${session.user ? session.user.id : 'anon'}` } });
    },
    eventRanking(id) { return request(`/api/events/${id}/ranking`); },
    ranking(kind) { return request(`/api/rankings/${kind}`); },

    searchPlayers(q) { return request(`/api/players/search?q=${encodeURIComponent(q)}`); },
    player(id) { return request(`/api/players/${id}`); },
    visitCity(id) { return request(`/api/players/${id}/city`); },
    blockPlayer(id) { return request(`/api/players/${id}/block`, { method: 'POST', body: {} }); },
    unblockPlayer(id) { return request(`/api/players/${id}/block`, { method: 'DELETE', body: {} }); },
    reportPlayer(id, reason) { return request(`/api/players/${id}/report`, { method: 'POST', body: { reason } }); },
    friends() { return request('/api/friends'); },
    friendRequest(userId) { return request('/api/friends/request', { method: 'POST', body: { userId } }); },
    friendRespond(id, accept) { return request(`/api/friends/${id}/${accept ? 'accept' : 'decline'}`, { method: 'POST', body: {} }); },
    sendGift(receiverId) { return request('/api/gifts', { method: 'POST', body: { receiverId } }); },
    gifts() { return request('/api/gifts'); },
    claimGift(id) { return request(`/api/gifts/${id}/claim`, { method: 'POST', body: {} }); },

    news() { return request('/api/news'); },
    tickets() { return request('/api/tickets'); },
    createTicket(payload) { return request('/api/tickets', { method: 'POST', body: payload }); },
    ticket(id) { return request(`/api/tickets/${id}`); },
    replyTicket(id, body) { return request(`/api/tickets/${id}/messages`, { method: 'POST', body: { body } }); },
    notifications() { return request('/api/notifications'); },
    markNotificationsRead() { return request('/api/notifications/read', { method: 'POST', body: {} }); },
    notifPrefs() { return request('/api/notifications/prefs'); },
    saveNotifPrefs(prefs) { return request('/api/notifications/prefs', { method: 'PUT', body: prefs }); },
    // Fase 5.2 (alianças, marketplace, mensagens, ligas, diplomacia, comunidade)
    api(path, options) { return request(path, options); },
    alliances() { return request('/api/alliances'); },
    createAlliance(payload) { return request('/api/alliances', { method: 'POST', body: payload }); },
    alliance(id) { return request(`/api/alliances/${id}`); },
    allianceAction(id, action, payload = {}) {
      return request(`/api/alliances/${id}/${action}`, { method: 'POST', body: payload });
    },
    marketplace() { return request('/api/marketplace'); },
    createOffer(payload) { return request('/api/marketplace/offers', { method: 'POST', body: payload }); },
    buyOffer(id) { return request(`/api/marketplace/offers/${id}/buy`, { method: 'POST', body: {} }); },
    cancelOffer(id) { return request(`/api/marketplace/offers/${id}/cancel`, { method: 'POST', body: {} }); },
    messages(otherId) { return request(`/api/messages/${otherId}`); },
    sendMessage(receiverId, body) { return request('/api/messages', { method: 'POST', body: { receiverId, body } }); },
    leagues() { return request('/api/leagues'); },
    joinLeague() { return request('/api/leagues/join', { method: 'POST', body: {} }); },
    claimLeague() { return request('/api/leagues/claim', { method: 'POST', body: {} }); },
    diplomacy() { return request('/api/diplomacy'); },
    suggestions() { return request('/api/community/suggestions'); },
    createSuggestion(payload) { return request('/api/community/suggestions', { method: 'POST', body: payload }); },
    voteSuggestion(id) { return request(`/api/community/suggestions/${id}/vote`, { method: 'POST', body: { vote: 1 } }); },
    // Fase 6 (operação): satisfação, experimentos e apelações
    sendSatisfaction(payload) { return request('/api/satisfaction', { method: 'POST', body: payload }); },
    myExperiments() { return request('/api/experiments/mine'); },
    myPunishments() { return request('/api/me/punishments'); },
    appealPunishment(id, text) { return request(`/api/punishments/${id}/appeal`, { method: 'POST', body: { text } }); },
    // Fase 7: códigos promocionais, fidelidade e versão/compatibilidade
    redeemPromo(code) { return request('/api/promo/redeem', { method: 'POST', body: { code } }); },
    myPromos() { return request('/api/promo/mine'); },
    loyalty() { return request('/api/me/loyalty'); },
    equipLoyalty(payload) { return request('/api/me/loyalty', { method: 'PUT', body: payload }); },
    versionInfo() { return request('/api/version'); },
    publicStats() { return request('/api/public/stats'); },
    // Fase 10 (mundo vivo): o estado global é do servidor; o cliente só lê
    // e pede ações (trade/contribuição/resgate/preparo) com idempotencyKey
    // para nunca duplicar recompensa ou cobrança em retry.
    world(params = {}) {
      const query = new URLSearchParams();
      if (params.sinceRevision !== undefined && params.sinceRevision !== null && params.sinceRevision !== '') {
        query.set('sinceRevision', String(params.sinceRevision));
      }
      if (params.category) query.set('category', String(params.category));
      if (params.region) query.set('region', String(params.region));
      if (params.historyLimit !== undefined && params.historyLimit !== null && params.historyLimit !== '') {
        query.set('historyLimit', String(params.historyLimit));
      }
      const suffix = query.toString();
      return request(`/api/world${suffix ? `?${suffix}` : ''}`);
    },
    worldTrade(payload = {}) {
      return request('/api/world/trade', { method: 'POST', body: {
        resource: payload.resource,
        quantity: payload.quantity,
        side: payload.side,
        idempotencyKey: payload.idempotencyKey || makeIdempotencyKey('world-trade'),
      } });
    },
    worldContribute(id, payload = {}) {
      return request(`/api/world/projects/${encodeURIComponent(id)}/contribute`, {
        method: 'POST',
        body: {
          coins: payload.coins,
          idempotencyKey: payload.idempotencyKey || makeIdempotencyKey('world-contribute'),
        },
      });
    },
    worldClaim(id, payload = {}) {
      return request(`/api/world/projects/${encodeURIComponent(id)}/claim`, {
        method: 'POST',
        body: { idempotencyKey: payload.idempotencyKey || makeIdempotencyKey('world-claim') },
      });
    },
    worldPreparedness(payload = {}) {
      return request('/api/world/preparedness', { method: 'POST', body: {
        coins: payload.coins,
        idempotencyKey: payload.idempotencyKey || makeIdempotencyKey('world-preparedness'),
      } });
    },
    worldSeen(revision) {
      return request('/api/world/seen', { method: 'POST',
        body: { revision: Number(revision) || 0 } });
    },
    // Fase 11 (sociedade global): perfil, organizações, governança,
    // marketplace internacional, contratos, diplomacia, projetos,
    // competições, reputação, canais, eventos globais e mentoria.
    societyOverview() { return request('/api/society/overview'); },
    societyProfile() { return request('/api/society/profile/me'); },
    societyUpdateProfile(payload) {
      return request('/api/society/profile/me', { method: 'PUT', body: payload });
    },
    societyPlayer(id) { return request(`/api/society/players/${id}`); },
    societyOrgs() { return request('/api/society/orgs'); },
    societyMarket() { return request('/api/society/market'); },
    societyContracts() { return request('/api/society/contracts'); },
    societyProjects() { return request('/api/society/projects'); },
    societyTreaties() { return request('/api/society/treaties'); },
    societyCompetitions() { return request('/api/society/competitions'); },
    societyGlobalEvents() { return request('/api/society/global-events'); },
    societyChannels() { return request('/api/society/channels'); },
    societyMentors() { return request('/api/society/mentors'); },
    societyInfluence() { return request('/api/society/influence'); },
    societyReputation() { return request('/api/society/reputation/me'); },
    societyAct(path, payload = {}) {
      return request(path, { method: 'POST', body: {
        ...payload,
        idempotencyKey: payload.idempotencyKey || makeIdempotencyKey('society'),
      } });
    },
    // Fase 12 (geopolítica): territórios, disputas, conflitos abstratos,
    // pactos, assembleia, crises, corrida tecnológica e inteligência.
    // O servidor decide tudo; o cliente só lê o overview e pede ações.
    geoOverview() { return request('/api/geopolitics/overview'); },
    geoAct(path, payload = {}, method = 'POST') {
      return request(path, { method, body: {
        ...payload,
        idempotencyKey: payload.idempotencyKey || makeIdempotencyKey('geopolitics'),
      } });
    },
    geoPolicy(policy) {
      return this.geoAct('/api/geopolitics/policy', { policy }, 'PUT');
    },
    geoInfluenceOptIn(optIn) {
      return this.geoAct('/api/geopolitics/influence-opt-in', { optIn: !!optIn }, 'PUT');
    },
    // Espelho local usando o mesmo storage da sessão (injetável em teste).
    saveWorldMirror(data, now) { return saveWorldMirror(store, data, now); },
    loadWorldMirror() { return loadWorldMirror(store); },
  };
}
