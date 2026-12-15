// City Empire — entrada do backend (beta; operação contínua da Fase 6)
// Uso local:  npm run server        (http://localhost:8322)
// Variáveis:  PORT, DB_PATH, ADMIN_EMAIL, ADMIN_PASSWORD, CORS_ORIGIN,
//             BODY_LIMIT, AUTH_RATE_LIMIT, APP_ENV, BACKUP_*,
//             FILTER_EXTRA_TERMS  (ver .env.example / docs/OPERACAO.md)
//
// 1.25 (servidor dormindo): listen-first — a porta abre na hora e o
// banco inicializa em background com retries. Enquanto acorda, o jogo
// offline já é servido e /health + /api/* respondem "waking" (503).
import { createApp, BETA_VERSION } from './app.mjs';

const port = Number(process.env.PORT || 8322);
const bootStartedAt = Date.now();
const { boot, ready } = await createApp({ listenFirst: true, port });
console.log(JSON.stringify({
  level: 'info',
  msg: `City Empire backend ${BETA_VERSION} ouvindo (listen-first)`,
  url: `http://localhost:${port}`,
  admin: `http://localhost:${port}/admin`,
  health: `http://localhost:${port}/health`,
  listenMs: Date.now() - bootStartedAt,
}));
ready.then((app) => {
  console.log(JSON.stringify({
    level: 'info',
    msg: 'City Empire backend pronto (banco inicializado)',
    database: app.db.dialect === 'postgres' ? 'Postgres (DATABASE_URL)' : 'SQLite local',
    bootMs: boot.readyAt - boot.startedAt,
    attempts: boot.attempts,
  }));
}).catch(() => {
  // createApp já registrou o erro; o shell offline segue servido.
});
