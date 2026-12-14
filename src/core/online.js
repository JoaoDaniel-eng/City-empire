// City Empire — cliente online puro (Fase 3, testável sem DOM)
// Fala com o backend real (server/). Sem servidor alcançável, devolve
// estado 'offline'/'unavailable' — nunca finge conexão nem sucesso.

export const ONLINE_STORAGE_KEY = 'cityEmpireOnlineV1';

// Fase 7 (cross-platform): versão deste cliente. O servidor expõe
// minClientVersion/latestClientVersion em /api/version e /health; o
// cliente compara e avisa o jogador quando precisa atualizar. Manter em
// sincronia com package.json e server/app.mjs (teste da Fase 7 confere).
export const CLIENT_VERSION = '1.3.0-beta';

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

export function createOnlineClient({ fetchFn, storage, getApiUrl } = {}) {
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

  async function request(path, options = {}) {
    const base = apiUrl();
    if (!base) return { ok: false, status: 0, offline: true, error: 'Servidor não configurado.' };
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
      return { ok: false, status: 0, offline: true, error: 'Servidor indisponível. O jogo offline continua normalmente.' };
    }
    let data = {};
    try { data = await res.json(); } catch { /* corpo vazio */ }
    if (res.status === 401 && session.token && !path.startsWith('/api/auth/')) {
      // Sessão expirada/revogada: limpa o token, mantém a cidade local.
      session.token = null; session.user = null; persist();
    }
    return { ok: res.ok, status: res.status, data, error: res.ok ? null : (data.error || `Erro ${res.status}`) };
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

    async health() {
      const base = apiUrl();
      if (!base) return { ok: false, state: 'unconfigured' };
      try {
        const res = await doFetch(`${base}/health`);
        if (!res.ok) return { ok: false, state: 'unavailable' };
        const data = await res.json().catch(() => ({}));
        return { ok: true, state: 'online', version: data.version, serverNow: data.serverNow,
          minClientVersion: data.minClientVersion,
          latestClientVersion: data.latestClientVersion || data.version,
          compatibility: checkCompatibility(CLIENT_VERSION, data) };
      } catch {
        return { ok: false, state: 'unavailable' };
      }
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
  };
}
