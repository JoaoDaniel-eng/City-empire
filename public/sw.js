// City Empire — service worker (Fase 7, PWA instalável)
// Só entra em ação quando o jogo é servido por HTTP(S); o arquivo único
// city-empire.html aberto do disco (file:) não registra service worker.
//
// Estratégia de atualização segura (nova versão nunca fica presa):
//  - HTML/navegação: NETWORK-FIRST com teto de 3,5s — versão nova na
//    hora com internet rápida; servidor acordando/sem internet usa o
//    cache (jogo offline abre sem esperar o cold start).
//  - Ícones/manifest: stale-while-revalidate (rápido, mas se renova).
//  - API (/api/*), /health e /admin: NUNCA cacheia — sempre rede.
//  - Cache versionado pelo número da versão do jogo (__CE_VERSION__ é
//    substituído pelo servidor/build): ao ativar, caches antigos são
//    apagados, skipWaiting + clients.claim assumem sem esperar fechar abas.
const VERSION = '__CE_VERSION__';
const CACHE = `city-empire-shell-${VERSION}`;
const SHELL = [
  '/',
  '/sobre',
  '/manifest.webmanifest',
  '/assets/icon-192.png',
  '/assets/icon-512.png',
  '/assets/icon-maskable-512.png',
  '/assets/apple-touch-icon.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    // Individual com catch: um asset faltando não impede a instalação.
    await Promise.all(SHELL.map((url) => cache.add(url).catch(() => {})));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys
      .filter((key) => key.startsWith('city-empire-shell-') && key !== CACHE)
      .map((key) => caches.delete(key)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  // Nunca cachear API, saúde ou administração: dados sempre frescos.
  if (url.pathname.startsWith('/api/') || url.pathname === '/health'
      || url.pathname.startsWith('/admin')) return;

  const isNavigation = request.mode === 'navigate'
    || url.pathname === '/' || url.pathname === '/index.html'
    || url.pathname === '/city-empire.html' || url.pathname === '/sobre'
    || url.pathname === '/privacidade' || url.pathname === '/termos'
    || url.pathname === '/suporte';
  if (isNavigation) {
    // Network-first com teto de espera (1.25, servidor dormindo): com
    // internet rápida, a versão nova aparece na hora; se o servidor
    // gratuito estiver acordando (dezenas de segundos), o jogo em cache
    // abre em ~3,5s e a rede atualiza o cache em background p/ a
    // próxima visita. Sem cache, espera a rede (primeira visita).
    event.respondWith((async () => {
      const cached = await caches.match(request, { ignoreSearch: true })
        || await caches.match('/');
      const network = (async () => {
        const fresh = await fetch(request);
        if (fresh && fresh.ok) {
          const cache = await caches.open(CACHE);
          await cache.put(request, fresh.clone()).catch(() => {});
        }
        return fresh;
      })();
      if (!cached) return network;
      const timeout = new Promise((resolve) => {
        setTimeout(() => resolve(null), 3500);
      });
      try {
        const winner = await Promise.race([network, timeout]);
        if (winner) return winner;
      } catch {
        return cached; // rede falhou: cache já resolve
      }
      event.waitUntil(network.catch(() => {}));
      return cached;
    })());
    return;
  }
  // Demais assets do próprio site (ícones, capturas da landing):
  // stale-while-revalidate.
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const cached = await cache.match(request);
    const network = fetch(request).then((fresh) => {
      if (fresh && fresh.ok) cache.put(request, fresh.clone()).catch(() => {});
      return fresh;
    }).catch(() => cached);
    return cached || network;
  })());
});

// Permite à página pedir ativação imediata de uma versão esperando.
self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') self.skipWaiting();
});
