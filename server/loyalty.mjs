// City Empire — fidelidade saudável (Fase 7)
// Marcos por TEMPO DE CONTA (7/30/90/180/365 dias + aniversários anuais),
// com títulos/distintivos de veterano e cosméticos exclusivos de marco.
// Sem pagamento, sem streak diário punitivo e sem incentivo a sessão
// excessiva: o marco chega com o tempo, jogando no seu ritmo — faltar um
// dia (ou um mês) nunca tira nada de ninguém.
// Módulo puro e testável com datas simuladas; a persistência dos marcos
// conquistados fica em loyalty_unlocks (ver server/db.mjs, schema v5).

export const DAY_MS = 24 * 3600 * 1000;

export const LOYALTY_MILESTONES = [
  { key: '7d', days: 7, badge: '🌱', name: 'Primeira Semana', title: 'Prefeito Dedicado' },
  { key: '30d', days: 30, badge: '🏅', name: 'Um Mês de Cidade', title: 'Prefeito Experiente' },
  { key: '90d', days: 90, badge: '🎖️', name: 'Trimestre de Ouro', title: 'Prefeito Veterano',
    cosmetic: { type: 'theme', id: 'veterano', name: 'Tema Veterano Dourado' } },
  { key: '180d', days: 180, badge: '🏆', name: 'Meio Ano de Império', title: 'Guardião da Cidade' },
  { key: '365d', days: 365, badge: '👑', name: 'Um Ano de Império', title: 'Imperador Veterano',
    cosmetic: { type: 'theme', id: 'aniversario', name: 'Tema Aniversário Imperial' } },
];

function anniversaryMilestone(years) {
  return {
    key: `aniversario-${years}`,
    days: 365 * years,
    badge: '🎂',
    name: `${years} Anos de Império`,
    title: `Imperador Veterano · ${years} anos`,
  };
}

// Todos os marcos até um horizonte de dias (base + aniversários anuais).
function milestonesUpTo(daysHorizon) {
  const list = [...LOYALTY_MILESTONES];
  for (let years = 2; 365 * years <= daysHorizon + 365; years++) {
    list.push(anniversaryMilestone(years));
  }
  return list.sort((a, b) => a.days - b.days);
}

export function computeLoyalty(createdAt, nowMs = Date.now()) {
  const created = Number(createdAt) || nowMs;
  const ageMs = Math.max(0, nowMs - created);
  const ageDays = Math.floor(ageMs / DAY_MS);
  const all = milestonesUpTo(ageDays);
  const achieved = [];
  let next = null;
  for (const m of all) {
    const entry = {
      key: m.key, days: m.days, badge: m.badge, name: m.name, title: m.title,
      cosmetic: m.cosmetic || null,
      achievedAt: created + m.days * DAY_MS,
    };
    if (ageDays >= m.days) achieved.push(entry);
    else if (!next) next = { ...entry, daysRemaining: m.days - ageDays };
  }
  const current = achieved.length ? achieved[achieved.length - 1] : null;
  return {
    accountCreatedAt: created,
    ageDays,
    achieved,
    next,
    // Título/distintivo atuais = marco mais alto já conquistado (ou nenhum).
    currentTitle: current ? current.title : null,
    currentBadge: current ? current.badge : null,
    currentMilestoneKey: current ? current.key : null,
    cosmetics: achieved.filter((m) => m.cosmetic).map((m) => m.cosmetic),
    isAnniversary: ageDays > 0 && ageDays % 365 === 0,
    note: 'Marcos por tempo de conta: sem pagamento, sem sequência diária obrigatória e sem punição por ficar longe. Eles chegam com o tempo, no seu ritmo.',
  };
}

export function loyaltyTitleFor(createdAt, nowMs = Date.now()) {
  const loyalty = computeLoyalty(createdAt, nowMs);
  return { title: loyalty.currentTitle, badge: loyalty.currentBadge };
}
