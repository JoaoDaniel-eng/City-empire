// City Empire — entrada do backend (beta; operação contínua da Fase 6)
// Uso local:  npm run server        (http://localhost:8322)
// Variáveis:  PORT, DB_PATH, ADMIN_EMAIL, ADMIN_PASSWORD, CORS_ORIGIN,
//             BODY_LIMIT, AUTH_RATE_LIMIT, APP_ENV, BACKUP_*, ALERT_*,
//             FILTER_EXTRA_TERMS  (ver .env.example / docs/OPERACAO.md)
import { createApp, BETA_VERSION } from './app.mjs';

const port = Number(process.env.PORT || 8322);
const { server, db } = await createApp();
server.listen(port, () => {
  console.log(JSON.stringify({
    level: 'info',
    msg: `City Empire backend ${BETA_VERSION} ouvindo`,
    url: `http://localhost:${port}`,
    admin: `http://localhost:${port}/admin`,
    health: `http://localhost:${port}/health`,
    database: db.dialect === 'postgres' ? 'Postgres (DATABASE_URL)' : 'SQLite local',
  }));
});
