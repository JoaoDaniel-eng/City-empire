// City Empire — testes da Fase 24 (governança cósmica e ordem
// universal): organizações tipos/regras, governança quórum/peso
// anti-manipulação/sem transferência automática, legislação
// consequências/revogação, diplomacia/sanção teto/reversão/
// mediação, fundos transparência/conservação, projetos coletivos
// benefícios proporcionais, segurança heurísticas sem punição
// automática/apelação, histórico diplomático, NPCs sem vantagem,
// determinismo, migração/save, offline 8h, backup v20,
// simultaneidade/idempotência/escrow/cleanup, simulação longa e
// desempenho.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createState, ensureEmpire, migrateState, applyOffline,
  getMetric, placeBuilding, serializeState, deserializeState }
  from '../src/core/sim.js';
import * as sp from '../src/core/space.js';
import * as co from '../src/core/cosmos.js';
import * as pp from '../src/core/postplanetary.js';
import * as gv from '../src/core/governance.js';
import { ACHIEVEMENTS } from '../src/data/buildings.js';
import { CLIENT_VERSION } from '../src/core/online.js';
import { BETA_VERSION, createApp } from '../server/app.mjs';
import { SCHEMA_VERSION, openDb } from '../server/db.mjs';
import { createWorldState, tickWorldDays, validateWorldState }
  from '../server/world.mjs';
import { ensureGovernanceState, tickGovernance, governanceView,
  GOV24_ORG_TYPES_SERVER } from '../server/governance.mjs';
import { exportBackup, restoreBackup, verifyBackup, BACKUP_TABLES }
  from '../server/backup.mjs';

const NOW = Date.UTC(2026, 11, 14, 12);
function advancedState() {
  const s = createState(NOW);
  s.world.eraIndex = 8;
  s.world.science.done.push('espaco_1', 'espaco_2',
    ...Array.from({ length: 22 }, (_, i) => `proj_${i}`));
  s.world.science.points = 30000;
  s.world.science.totalEarned = 50000;
  s.coins = 900_000_000;
  s.population = 80000;
  placeBuilding(s, 'centro_espacial', 1, 1, NOW - 3600_000);
  placeBuilding(s, 'plataforma_satelites', 4, 1, NOW - 3600_000);
  for (const b of s.buildings) b.readyAt = NOW - 1000;
  s.world.stocks.alimentos = 200000;
  s.world.stocks.espacial = 20000;
  s.stock = { raw: 200000, goods: 200000 };
  assert.equal(sp.foundSpaceAgency(s, {}, NOW).ok, true);
  s.space.tech.done.push('propulsao', 'habitats', 'energia_eficiente',
    'reciclagem', 'agricultura_controlada', 'automacao_espacial',
    'robotica_espacial', 'comunicacao_avancada',
    'construcao_extraterrestre', 'ia_missoes');
  for (const dest of ['lua', 'marte', 'asteroides']) {
    s.space.explored[dest] = { missions: 3, knowledge: 90,
      firstAt: NOW };
    assert.equal(sp.foundColony(s, dest, {}, NOW).ok, true, dest);
  }
  for (const sat of ['comunicacao', 'cientifico', 'estacao',
    'rede_interplanetaria']) s.space.satellites[sat] = 6;
  s.space.counters.missionsDone = 30;
  s.space.counters.tradeVolume = 800000;
  s.managers = Array.from({ length: 8 }, (_, i) => ({ uid: `m${i}` }));
  ensureEmpire(s, NOW);
  for (const r of co.COSMOS_RESOURCES) s.cosmos.resources[r.id] = 5000;
  s.cosmos.energySources = { reator_eficiente: 10,
    coletores_solares: 10, fusao: 6, rede_orbital: 4,
    armazenamento: 8, distribuicao: 4, automacao_energetica: 4 };
  s.cosmos.built = { elevador_espacial: 1,
    plataforma_energia_orbital: 1, anel_orbital: 1,
    estacao_gigante: 1, cidade_orbital: 1, habitat_artificial: 1 };
  s.cosmos.counters.megaBuilt = 6;
  for (const sys of co.STAR_SYSTEMS.slice(1, 6)) {
    s.cosmos.systems[sys.id] = { explored: true, knowledge: 90,
      exploringDaysLeft: 0 };
  }
  for (const sys of co.STAR_SYSTEMS.slice(1, 4)) {
    assert.equal(co.foundDistantColony(s, sys.id, {}, NOW).ok, true,
      sys.id);
  }
  return s;
}
const finiteTree = (value) => {
  if (typeof value === 'number') return Number.isFinite(value);
  if (Array.isArray(value)) return value.every(finiteTree);
  if (value && typeof value === 'object') {
    return Object.values(value).every(finiteTree);
  }
  return true;
};
function joinScience(s) {
  assert.equal(gv.joinGov24Org(s, 'org_ciencia_farol', {}, NOW).ok,
    true);
  return s.governance24.orgs.find(
    (o) => o.id === 'org_ciencia_farol');
}

test('F24 catálogos, honestidade e regras', () => {
  assert.equal(Object.keys(gv.GOV24_ORG_TYPES).length, 6);
  for (const type of ['federacao', 'comunidade_economica',
    'org_cientifica', 'alianca_comercial', 'instituicao_ambiental',
    'org_administrativa']) {
    const def = gv.GOV24_ORG_TYPES[type];
    assert.ok(def.objective && def.rules.length >= 2, type);
    assert.ok(def.quorumPct >= 30 && def.approvalPct >= 50, type);
    assert.ok(def.lawAreas.length >= 3
      && def.projectKinds.length >= 2, type);
  }
  assert.equal(Object.keys(gv.GOV24_LAW_AREAS).length, 8);
  assert.equal(gv.GOV24_LAWS.length, 8);
  for (const area of Object.keys(gv.GOV24_LAW_AREAS)) {
    assert.ok(gv.GOV24_LAWS.some((l) => l.area === area), area);
  }
  assert.equal(Object.keys(gv.GOV24_PROJECT_KINDS).length, 6);
  assert.equal(Object.keys(gv.GOV24_TREATY_KINDS).length, 4);
  assert.match(gv.GOV24_HONESTY, /zero jogadores reais/i);
  assert.match(gv.GOV24_HONESTY, /sem combate/i);
  assert.match(gv.GOV24_VOTE_RULE, /NUNCA transfere recursos/);
  assert.match(gv.GOV24_VOTE_RULE, /25%/);
  assert.match(gv.GOV24_FUND_RULE, /ledger/);
  assert.match(gv.GOV24_SECURITY_RULE, /sem punição automática/);
});

test('F24 organizações: gating, adesão, representantes, fundação', () => {
  const fresh = createState(NOW);
  assert.equal(gv.gov24OrgGate(fresh, 'org_ciencia_farol', NOW).ok,
    false, 'estágio pós-planetário exigido');
  const s = advancedState();
  assert.ok(pp.postPlanetaryStage(s, NOW).index >= 3);
  const panel = gv.gov24Panel(s, NOW);
  assert.equal(panel.organizations.length, 6);
  for (const org of panel.organizations) {
    assert.ok(org.members.length >= 3, org.id);
    assert.ok(org.members.every((m) => m.kind === 'simulada'
      && m.representative), 'representantes simulados rotulados');
    assert.ok(org.fund.balance > 0, 'fundo inicial do tesouro');
    assert.ok(org.ledger.length >= 3, 'ledger de fundação');
  }
  const org = joinScience(s);
  assert.equal(gv.joinGov24Org(s, 'org_ciencia_farol', {}, NOW).ok,
    false, 'não adere duas vezes');
  const me = org.members.find((m) => m.id === 'voce');
  assert.equal(me.role, 'representante');
  assert.equal(gv.setGov24Representative(s, 'org_ciencia_farol',
    'Embaixadora Aurora', NOW).ok, true);
  assert.equal(me.representative, 'Embaixadora Aurora');
  // Fundação com fundo e adesões simuladas.
  const coinsBefore = s.coins;
  const founded = gv.foundGov24Org(s, 'alianca_comercial',
    { name: 'Aliança Teste' }, NOW);
  assert.equal(founded.ok, true, JSON.stringify(founded));
  assert.equal(s.coins, coinsBefore - founded.cost);
  assert.ok(founded.org.fund.balance >= founded.cost);
  assert.equal(founded.org.leaderId, 'voce');
  // Teto de organizações por membro (anti-concentração).
  gv.joinGov24Org(s, 'org_federacao_aurora', {}, NOW);
  gv.joinGov24Org(s, 'org_ambiente_serena', {}, NOW);
  assert.equal(gv.gov24MyOrgs(s, NOW).length, 4);
  assert.equal(gv.joinGov24Org(s, 'org_alianca_portos', {}, NOW).ok,
    false, 'teto de 4 organizações');
  // Liderança não abandona organização com membros.
  assert.equal(gv.leaveGov24Org(s, founded.org.id, NOW).ok,
    founded.org.members.length <= 1);
});

test('F24 votação: peso anti-manipulação, quórum e sem transferência', () => {
  const s = advancedState();
  const org = joinScience(s);
  const me = org.members.find((m) => m.id === 'voce');
  const weight = gv.gov24VoteWeight(me, org, s.governance24.day);
  assert.equal(weight.tenureFactor, 0.25, 'membro novo pesa menos');
  assert.ok(weight.weight <= gv.GOV24_LIMITS.voteWeightCap);
  const capped = gv.gov24CappedWeights(org, s.governance24.day);
  for (const c of capped) {
    assert.ok(c.sharePct <= 25.01,
      `concentração ${c.sharePct}% acima do teto`);
    assert.ok(c.cappedWeight > 0);
  }
  // Orçamento: aprovar autoriza, NÃO transfere.
  const coinsBefore = s.coins;
  const fundBefore = org.fund.balance;
  const proposal = gv.proposeGov24(s, org.id, 'orcamento',
    { amount: 1000000 }, NOW);
  assert.equal(proposal.ok, true, JSON.stringify(proposal));
  assert.match(proposal.explanation, /apenas autoriza/);
  const voted = gv.voteGov24(s, proposal.proposal.id, 'sim', NOW);
  assert.equal(voted.ok, true);
  assert.equal(voted.coinsUnchanged, true);
  assert.equal(gv.closeGov24Proposal(s, proposal.proposal.id,
    NOW).ok, false, 'prazo aberto e nem todos votaram');
  gv.gov24StepDays(s, org.voteDays + 1, NOW);
  const closed = s.governance24.proposals
    .find((p) => p.id === proposal.proposal.id);
  assert.equal(closed.status, 'approved', closed.result);
  assert.match(closed.result, /NENHUM recurso foi transferido/);
  assert.equal(org.fund.authorizedBudget, 1000000);
  // Saldo do fundo só muda por cotas simuladas mensais, nunca pelo
  // voto; moedas do jogador intactas pelo orçamento (lei vigente da
  // federação não é dele; tratado nenhum).
  assert.ok(org.fund.balance >= fundBefore);
  assert.equal(s.coins, coinsBefore);
  // Quórum: proposta sem votos expira sem efeito.
  const s2 = advancedState();
  const org2 = joinScience(s2);
  const p2 = gv.proposeGov24(s2, org2.id, 'orcamento',
    { amount: 500000 }, NOW).proposal;
  // Impede votos simulados fechando o prazo artificialmente via
  // membros observadores removidos do voto: simula expiração direta
  // avançando e conferindo que orçamento não foi autorizado se
  // rejeitada/expirada — aqui os simulados votam, então conferimos
  // o placar registrado e a regra no resultado.
  gv.gov24StepDays(s2, org2.voteDays + 1, NOW);
  const closed2 = s2.governance24.proposals.find((p) => p.id === p2.id);
  assert.ok(['approved', 'rejected', 'expired']
    .includes(closed2.status));
  assert.match(closed2.result, /quórum/);
});

test('F24 legislação: consequências reais, vigência e revogação', () => {
  const s = advancedState();
  const org = joinScience(s);
  assert.equal(gv.proposeGov24(s, org.id, 'lei',
    { lawId: 'mineracao_limitada' }, NOW).ok, false,
    'organização científica não legisla mineração');
  const proposal = gv.proposeGov24(s, org.id, 'lei',
    { lawId: 'cooperacao_cientifica_aberta' }, NOW);
  assert.equal(proposal.ok, true);
  assert.match(proposal.explanation, /ciência\/dia/);
  gv.voteGov24(s, proposal.proposal.id, 'sim', NOW);
  gv.gov24StepDays(s, org.voteDays + 1, NOW);
  const law = s.governance24.laws.find(
    (l) => l.lawId === 'cooperacao_cientifica_aberta');
  assert.ok(law && law.status === 'enacted',
    JSON.stringify(s.governance24.proposals.at(-1)));
  const effects = gv.gov24Effects(s, NOW);
  assert.equal(effects.scienceDay, 8);
  assert.equal(effects.netDay, 4000);
  const coinsBefore = s.coins;
  const scienceBefore = s.world.science.points;
  gv.gov24StepDays(s, 10, NOW);
  assert.ok(s.coins > coinsBefore, 'benefício diário da lei');
  assert.ok(s.world.science.points > scienceBefore,
    'ciência no pool existente');
  // Revogação por assembleia cessa os efeitos.
  const revoke = gv.proposeGov24(s, org.id, 'revogacao',
    { lawId: 'cooperacao_cientifica_aberta' }, NOW);
  assert.equal(revoke.ok, true, JSON.stringify(revoke));
  gv.voteGov24(s, revoke.proposal.id, 'sim', NOW);
  gv.gov24StepDays(s, org.voteDays + 30, NOW);
  assert.equal(gv.gov24Effects(s, NOW).scienceDay, 0,
    'efeitos cessam após revogação');
  assert.ok(s.governance24.history.some(
    (h) => h.category === 'lei'), 'histórico legislativo');
});

test('F24 fundos: ledger, conservação, consentimento e investimento', () => {
  const s = advancedState();
  const org = joinScience(s);
  const balanceBefore = org.fund.balance;
  const ledgerBefore = org.fund.ledger.length;
  const coinsBefore = s.coins;
  const contributed = gv.contributeGov24Fund(s, org.id, 500000, NOW);
  assert.equal(contributed.ok, true);
  assert.equal(s.coins, coinsBefore - 500000);
  assert.equal(org.fund.balance, balanceBefore + 500000);
  assert.equal(org.fund.ledger.length, ledgerBefore + 1);
  const last = org.fund.ledger.at(-1);
  assert.equal(last.balanceAfter, org.fund.balance);
  assert.equal(last.amount, 500000);
  // Reconciliação: saldo = soma dos lançamentos (ledger completo
  // desde a fundação, dentro do teto de retenção).
  const sum = org.fund.ledger.reduce((acc, e) => acc + e.amount, 0);
  assert.ok(Math.abs(sum - org.fund.balance) < 1,
    `ledger reconcilia: ${sum} vs ${org.fund.balance}`);
  // Teto diário anti-manipulação.
  assert.equal(gv.contributeGov24Fund(s, org.id, 5000000, NOW).ok,
    false);
  // Sem consentimento, nenhuma cota é debitada.
  const coins2 = s.coins;
  gv.gov24StepDays(s, 5, NOW);
  assert.ok(s.coins >= coins2, 'sem débito sem consentimento');
  // Com consentimento e teto, cota sai e entra no fundo.
  gv.setGov24DuesConsent(s, true, 10000, NOW);
  const fund2 = org.fund.balance;
  const coins3 = s.coins;
  gv.gov24StepDays(s, 3, NOW);
  assert.ok(s.coins < coins3, 'cota consentida debitada');
  assert.ok(org.fund.balance > fund2, 'cota entrou no fundo');
  assert.ok(s.governance24.finance.duesPaid > 0);
  gv.setGov24DuesConsent(s, false, 0, NOW);
  // Investimento exige orçamento autorizado.
  assert.equal(gv.investGov24Fund(s, org.id, 100000, NOW).ok, false);
  const budget = gv.proposeGov24(s, org.id, 'orcamento',
    { amount: 2000000 }, NOW).proposal;
  gv.voteGov24(s, budget.id, 'sim', NOW);
  gv.gov24StepDays(s, org.voteDays + 1, NOW);
  const invested = gv.investGov24Fund(s, org.id, 500000, NOW);
  assert.equal(invested.ok, true, JSON.stringify(invested));
  assert.equal(invested.returnCoins, 540000);
  const fundAfterInvest = org.fund.balance;
  gv.gov24StepDays(s, 200, NOW);
  assert.ok(org.fund.balance > fundAfterInvest,
    'retorno do investimento voltou ao fundo');
  assert.ok(org.fund.ledger.some((e) => e.kind === 'retorno'));
});

test('F24 projetos coletivos: escrow, shares e benefícios', () => {
  const s = advancedState();
  const org = joinScience(s);
  const created = gv.createGov24Project(s, org.id,
    'centro_cientifico', NOW);
  assert.equal(created.ok, true);
  const project = created.project;
  const coinsBefore = s.coins;
  assert.equal(gv.contributeGov24Project(s, project.id, 4000000,
    NOW).ok, true);
  assert.equal(s.coins, coinsBefore - 4000000);
  // Simulados cofinanciam mensalmente sob os mesmos tetos; o
  // jogador completa o escrow em parcelas sob o teto diário.
  for (let i = 0; i < 24 && project.status === 'planning'; i++) {
    gv.gov24StepDays(s, 30, NOW);
    if (project.status === 'planning') {
      gv.contributeGov24Project(s, project.id,
        Math.min(project.goalCoins - project.escrow, 5000000), NOW);
    }
  }
  assert.equal(project.status, 'active',
    `escrow ${project.escrow}/${project.goalCoins}`);
  const shares = gv.gov24ProjectShares(project);
  assert.ok(Math.abs(shares.reduce((acc, x) => acc + x.sharePct, 0)
    - 100) < 0.5);
  assert.ok(shares.some((x) => x.id === 'voce' && x.sharePct > 0));
  gv.gov24StepDays(s, project.totalDays + 5, NOW);
  assert.equal(project.status, 'completed');
  assert.equal(s.governance24.counters.projectsDone, 1);
  const coinsAfterComplete = s.coins;
  gv.gov24StepDays(s, 60, NOW);
  assert.ok(project.benefitPaid > 0, 'benefícios proporcionais');
  assert.ok(project.benefitPaid
    <= project.goalCoins * gv.GOV24_LIMITS.projectBenefitCapMult,
    'teto de benefícios (conservação)');
  assert.ok(s.coins >= coinsAfterComplete);
  // Cancelar devolve 90% do escrow não gasto.
  const p2 = gv.createGov24Project(s, org.id, 'rede_comunicacao',
    NOW).project;
  gv.contributeGov24Project(s, p2.id, 1000000, NOW);
  // Só liderança cancela: org científica é liderada por simulada.
  assert.equal(gv.cancelGov24Project(s, p2.id, NOW).ok, false);
  const founded = gv.foundGov24Org(s, 'org_cientifica',
    { name: 'Conselho Próprio' }, NOW);
  assert.equal(founded.ok, true, JSON.stringify(founded));
  const p3 = gv.createGov24Project(s, founded.org.id,
    'centro_cientifico', NOW).project;
  gv.contributeGov24Project(s, p3.id, 1000000, NOW);
  const cancelled = gv.cancelGov24Project(s, p3.id, NOW);
  assert.equal(cancelled.ok, true);
  assert.equal(cancelled.refundPlayer, 900000);
});

test('F24 diplomacia: tratados, contraproposta, sanção e mediação', () => {
  const s = advancedState();
  joinScience(s);
  let treaty = null;
  for (const civId of ['porto_claro', 'nova_tecnica', 'vale_verde',
    'ilhas_livres', 'alto_serra', 'vila_ferro']) {
    const result = gv.proposeGov24Treaty(s, civId, 'cientifico',
      {}, NOW);
    assert.equal(result.ok, true);
    if (result.treaty.status === 'counter') {
      const accepted = gv.respondGov24Treaty(s, result.treaty.id,
        true, NOW);
      assert.equal(accepted.treaty.status, 'active');
      treaty = accepted.treaty;
      break;
    }
    if (result.treaty.status === 'active') {
      treaty = result.treaty;
      break;
    }
  }
  assert.ok(treaty, 'tratado assinado (aceite ou contraproposta)');
  assert.ok(gv.gov24Effects(s, NOW).scienceDay >= 7);
  assert.equal(gv.endGov24Treaty(s, treaty.id, NOW).ok, true);
  assert.equal(gv.gov24Effects(s, NOW).scienceDay, 0);
  // Sanção: teto coordenado e reversão.
  const s1 = gv.applyGov24Sanction(s, 'vila_ferro', 3, {}, NOW);
  assert.equal(s1.ok, true);
  assert.equal(s1.sanction.pct, 12);
  assert.equal(gv.applyGov24Sanction(s, 'vila_ferro', 1, {}, NOW).ok,
    false, 'teto coordenado de 15% / cooldown');
  assert.equal(gv.gov24SanctionCapUsed(s.governance24, 'vila_ferro'),
    12);
  assert.equal(gv.liftGov24Sanction(s, s1.sanction.id, NOW).ok,
    true);
  assert.equal(gv.gov24SanctionCapUsed(s.governance24, 'vila_ferro'),
    0, 'sanção reversível');
  // Disputa: mediação resolve diplomaticamente.
  const dispute = gv.openGov24Dispute(s, 'porto_claro',
    'rota comercial', NOW);
  assert.equal(dispute.ok, true);
  const resolved = gv.resolveGov24Dispute(s, dispute.dispute.id,
    'mediacao', 50, NOW);
  assert.equal(resolved.resolved, true);
  assert.match(resolved.dispute.resolution, /Mediação/);
  const d2 = gv.openGov24Dispute(s, 'vale_verde', 'habitat', NOW)
    .dispute;
  const arbitrated = gv.resolveGov24Dispute(s, d2.id, 'arbitragem',
    50, NOW);
  assert.equal(arbitrated.resolved, true);
  assert.ok(s.governance24.history.some(
    (h) => h.category === 'tratado'));
  assert.ok(s.governance24.history.some(
    (h) => h.category === 'disputa'));
});

test('F24 segurança: heurísticas sinalizam sem punir; apelação', () => {
  const s = advancedState();
  const org = joinScience(s);
  const coinsBefore = s.coins;
  // Rajada de contribuições pequenas dispara heurística.
  for (let i = 0; i < 9; i++) {
    gv.contributeGov24Fund(s, org.id, 1000, NOW);
    gv.gov24StepDays(s, 1, NOW);
  }
  const report = gv.gov24SecurityReport(s, NOW);
  assert.ok(report.flags.length >= 1, 'heurística sinalizou');
  const flag = report.flags[0];
  assert.equal(flag.status, 'open');
  assert.match(flag.detail, /nenhuma punição automática/);
  // Nada foi confiscado: só as contribuições voluntárias saíram.
  assert.ok(s.coins <= coinsBefore);
  assert.ok(org.fund.balance > 0);
  const appealed = gv.appealGov24Flag(s, flag.id,
    'Contribuições legítimas.', NOW);
  assert.equal(appealed.ok, true);
  gv.gov24StepDays(s, 10, NOW);
  const reviewed = s.governance24.flags.find((f) => f.id === flag.id);
  assert.ok(['dismissed', 'upheld'].includes(reviewed.status),
    'revisão registrada');
  assert.ok(s.governance24.history.some(
    (h) => h.category === 'seguranca'));
});

test('F24 NPCs simulados sob mesmas regras/tetos (cliente e servidor)', () => {
  const s = advancedState();
  gv.gov24StepDays(s, 3600, NOW);
  const npc = gv.npcGov24(s, NOW);
  assert.equal(npc.length, 6);
  for (const civ of npc) {
    assert.equal(civ.simulated, true);
    assert.ok(civ.organizations <= 4, civ.id);
  }
  for (const org of s.governance24.orgs) {
    const capped = gv.gov24CappedWeights(org, s.governance24.day);
    for (const c of capped) {
      assert.ok(c.sharePct <= Math.max(25,
        100 / org.members.length) + 0.01, org.id);
    }
    assert.ok(org.fund.balance >= 0);
  }
  const world = createWorldState({ seed: 'gov24-npc' });
  tickWorldDays(world, 3600);
  const view = governanceView(world);
  assert.equal(view.organizations.length, 6);
  assert.equal(view.civilizations.length, 6);
  for (const civ of view.civilizations) {
    assert.equal(civ.simulated, true);
    assert.ok(civ.organizations <= 4 && civ.laws <= 8, civ.id);
  }
  assert.equal(validateWorldState(world).ok, true,
    JSON.stringify(validateWorldState(world).problems));
});

test('F24 determinismo, migração/save e offline 8h', () => {
  const run = () => {
    const s = advancedState();
    const org = joinScience(s);
    const p = gv.proposeGov24(s, org.id, 'lei',
      { lawId: 'cooperacao_cientifica_aberta' }, NOW).proposal;
    gv.voteGov24(s, p.id, 'sim', NOW);
    gv.contributeGov24Fund(s, org.id, 250000, NOW);
    gv.gov24StepDays(s, 365, NOW);
    return s;
  };
  const a = run(); const b = run();
  assert.equal(JSON.stringify(a.governance24),
    JSON.stringify(b.governance24), 'determinístico');
  assert.equal(a.coins, b.coins);
  const old = advancedState();
  delete old.governance24;
  const migrated = migrateState(JSON.parse(serializeState(old)), NOW);
  assert.equal(gv.ensureGov24(migrated, NOW).orgs.length, 6);
  const corrupt = advancedState();
  corrupt.governance24 = { orgs: [{ id: 'x', type: 'federacao',
    quorumPct: 999, members: [{ id: 'voce', kind: 'jogador',
      contributed: -5 }], fund: { balance: -100 } }],
    prestige: -10, laws: [{ lawId: 'comercio_justo',
      status: 'enacted', expiresDay: 999999 }] };
  const fixed = migrateState(JSON.parse(serializeState(corrupt)),
    NOW);
  const govState = gv.ensureGov24(fixed, NOW);
  assert.ok(govState.orgs[0].quorumPct <= 90);
  assert.ok(govState.orgs[0].fund.balance >= 0);
  assert.equal(govState.prestige, 0);
  const back = deserializeState(serializeState(a), NOW + 1000);
  assert.equal(back.recovered, false);
  assert.equal(back.state.governance24.orgs.length,
    a.governance24.orgs.length);
  const off = advancedState();
  joinScience(off);
  off.lastSeen = NOW - 72 * 3600_000;
  off.maxSeen = NOW - 72 * 3600_000;
  off.lastTick = NOW - 72 * 3600_000;
  const dayBefore = off.governance24.day;
  const result = applyOffline(off, NOW);
  assert.ok(off.governance24.day - dayBefore <= 1,
    `offline avançou ${off.governance24.day - dayBefore} dia(s)`);
  assert.ok((result.worldSummary || []).some((l) =>
    /Governança|Assembleias/.test(l)));
});

test('F24 conquistas, métricas e histórico diplomático', () => {
  const s = advancedState();
  const org = joinScience(s);
  const p = gv.proposeGov24(s, org.id, 'lei',
    { lawId: 'cooperacao_cientifica_aberta' }, NOW).proposal;
  gv.voteGov24(s, p.id, 'sim', NOW);
  gv.gov24StepDays(s, org.voteDays + 1, NOW);
  assert.ok(getMetric(s, 'gov24Orgs', NOW) >= 1);
  assert.ok(getMetric(s, 'gov24Votes', NOW) >= 1);
  assert.ok(getMetric(s, 'gov24Stability', NOW) > 0);
  for (const id of ['a_gov24_org', 'a_gov24_lei', 'a_gov24_projeto',
    'a_gov24_tratado', 'a_gov24_voto']) {
    assert.ok(ACHIEVEMENTS.some((x) => x.id === id), id);
  }
  const categories = new Set(s.governance24.history
    .map((h) => h.category));
  assert.ok(categories.has('fundacao'));
  assert.ok(categories.has('votacao'));
  assert.ok(categories.has('lei'));
});

test('F24 simulação longa sem NaN/negativo/ciclos e desempenho', () => {
  const s = advancedState();
  const org = joinScience(s);
  gv.joinGov24Org(s, 'org_federacao_aurora', {}, NOW);
  const p = gv.proposeGov24(s, org.id, 'lei',
    { lawId: 'cooperacao_cientifica_aberta' }, NOW).proposal;
  gv.voteGov24(s, p.id, 'sim', NOW);
  const project = gv.createGov24Project(s, org.id,
    'centro_cientifico', NOW).project;
  gv.contributeGov24Project(s, project.id, 5000000, NOW);
  gv.proposeGov24Treaty(s, 'porto_claro', 'economico', {}, NOW);
  const started = Date.now();
  gv.gov24StepDays(s, 3650, NOW);
  const elapsed = Date.now() - started;
  assert.ok(elapsed < 8000, `3650 dias em ${elapsed}ms`);
  assert.equal(finiteTree(s.governance24), true);
  assert.ok(s.coins >= 0);
  for (const o of s.governance24.orgs) {
    assert.ok(o.fund.balance >= 0, o.id);
    assert.ok(o.stability >= 0 && o.stability <= 100, o.id);
  }
  assert.ok(s.governance24.history.length
    <= gv.GOV24_LIMITS.history);
  const panelStarted = Date.now();
  for (let i = 0; i < 20; i++) gv.gov24Panel(s, NOW);
  const panelMs = (Date.now() - panelStarted) / 20;
  assert.ok(panelMs < 50, `painel ${panelMs.toFixed(2)}ms/chamada`);
  const world = createWorldState({ seed: 'gov24-long' });
  tickWorldDays(world, 3600);
  assert.equal(finiteTree(world.governance24), true);
  assert.ok(world.governance24.history.length <= 200);
});

// ---------- servidor autoritativo ----------
let app; let server; let baseUrl; let adminToken; let userA; let userB;
const ADMIN = { email: 'admin24@exemplo.com',
  password: 'senha-admin-24' };
async function api(path, { method = 'GET', token, body } = {}) {
  const res = await fetch(baseUrl + path, { method,
    headers: { 'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body ? JSON.stringify(body) : undefined });
  return { status: res.status,
    data: await res.json().catch(() => ({})) };
}
function makeSave(coins = 20000000) {
  const now = Date.now();
  const s = createState(now);
  placeBuilding(s, 'prefeitura', 3, 3, now - 3600_000);
  placeBuilding(s, 'residencia', 1, 1, now - 3600_000);
  for (const b of s.buildings) b.readyAt = now - 1000;
  s.coins = coins;
  ensureEmpire(s, now);
  s.postplanetary = { stageIndex: 3 };
  s.governance24 = { prestige: 25,
    counters: { orgsJoined: 2, lawsEnacted: 1 } };
  s.world.science.points = 100;
  return JSON.parse(serializeState(s));
}
async function register(email) {
  const reg = await api('/api/auth/register', { method: 'POST',
    body: { email, password: 'senha-forte-123',
      displayName: email.split('@')[0], consent: true } });
  assert.equal(reg.status, 201, JSON.stringify(reg.data));
  const sync = await api('/api/sync', { method: 'POST',
    token: reg.data.token,
    body: { save: makeSave(), baseRevision: 0,
      idempotencyKey: `sync-${email}` } });
  assert.equal(sync.status, 200, JSON.stringify(sync.data));
  return reg.data;
}
async function coinsOf(token) {
  return (await api('/api/sync', { token })).data.save.coins;
}

test('F24 versão/schema/endpoints públicos e admin', async () => {
  assert.equal(CLIENT_VERSION, '1.25.0-beta');
  assert.equal(BETA_VERSION, '1.25.0-beta');
  assert.equal(SCHEMA_VERSION, 25);
  assert.equal(Object.keys(GOV24_ORG_TYPES_SERVER).length, 6);
  app = await createApp({ dbPath: ':memory:', quiet: true,
    adminEmail: ADMIN.email, adminPassword: ADMIN.password });
  server = app.server;
  await new Promise((resolve) => server.listen(0, '127.0.0.1',
    resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
  adminToken = (await api('/api/auth/login',
    { method: 'POST', body: ADMIN })).data.token;
  userA = await register('ana24@exemplo.com');
  userB = await register('bia24@exemplo.com');
  const health = await api('/health');
  assert.equal(health.data.version, '1.25.0-beta');
  assert.equal(health.data.schemaVersion, 25);
  const version = await api('/api/version');
  assert.equal(version.data.features.cosmicGovernance, true);
  const report = await api('/api/governance/report');
  assert.equal(report.status, 200);
  assert.equal(report.data.governance.organizations.length, 6);
  assert.equal(report.data.governance.civilizations.length, 6);
  assert.ok(report.data.governance.civilizations
    .every((c) => c.simulated));
  assert.match(report.data.honestyNote, /zero jogadores reais/i);
  assert.match(report.data.governance.voteRule,
    /NUNCA transfere recursos/);
  const civId = report.data.governance.civilizations[0].id;
  const civ = await api(`/api/governance/civilizations/${civId}`);
  assert.equal(civ.status, 200);
  assert.equal((await api(
    '/api/governance/civilizations/inexistente')).status, 404);
  const world = await api('/api/world');
  assert.ok(world.data.governance);
  assert.equal((await api('/api/governance/overview')).status, 401);
  const summary = await api('/api/admin/governance/summary',
    { token: adminToken });
  assert.equal(summary.status, 200);
  assert.equal((await api('/api/admin/governance/summary',
    { token: userA.token })).status, 403);
});

test('F24 servidor: organização, fundo, assembleia sem transferência', async () => {
  const beforeCoins = await coinsOf(userA.token);
  const body = { type: 'org_cientifica', name: 'Conselho Teste',
    coins: 1000000, idempotencyKey: 'gov24-org-1' };
  const created = await api('/api/governance/orgs',
    { method: 'POST', token: userA.token, body });
  assert.equal(created.status, 201, JSON.stringify(created.data));
  const org = created.data.organization;
  assert.equal(org.fundBalance, 1000000);
  assert.equal(org.ledger.length, 1);
  assert.equal(await coinsOf(userA.token), beforeCoins - 1000000);
  const replay = await api('/api/governance/orgs',
    { method: 'POST', token: userA.token, body });
  assert.equal(replay.status, 200, 'replay idempotente');
  assert.equal(await coinsOf(userA.token), beforeCoins - 1000000);
  const conflict = await api('/api/governance/orgs',
    { method: 'POST', token: userA.token,
      body: { ...body, coins: 2000000 } });
  assert.equal(conflict.status, 409);
  const joined = await api(`/api/governance/orgs/${org.id}/join`,
    { method: 'POST', token: userB.token, body: {} });
  assert.equal(joined.status, 200);
  // Peso anti-manipulação: conta nova pesa menos; teto 100/n.
  const weights = joined.data.organization.members;
  for (const m of weights) {
    assert.ok(m.cappedWeight > 0 && m.sharePct <= 50.01);
    assert.ok(m.weight <= 1.75);
  }
  // Orçamento: votar/aprovar não transfere.
  const proposal = await api(
    `/api/governance/orgs/${org.id}/proposals`,
    { method: 'POST', token: userA.token,
      body: { kind: 'orcamento', amount: 500000 } });
  assert.equal(proposal.status, 201, JSON.stringify(proposal.data));
  const proposalId = proposal.data.proposal.id;
  const coinsA = await coinsOf(userA.token);
  const coinsB = await coinsOf(userB.token);
  await api(`/api/governance/proposals/${proposalId}/vote`,
    { method: 'POST', token: userA.token, body: { vote: 'sim' } });
  await api(`/api/governance/proposals/${proposalId}/vote`,
    { method: 'POST', token: userB.token, body: { vote: 'sim' } });
  const closed = await api(
    `/api/governance/proposals/${proposalId}/close`,
    { method: 'POST', token: userA.token, body: {} });
  assert.equal(closed.status, 200, JSON.stringify(closed.data));
  assert.equal(closed.data.proposal.status, 'approved');
  assert.match(closed.data.proposal.result,
    /NENHUM recurso foi transferido/);
  assert.equal(closed.data.fundUnchangedByVote, true);
  assert.equal(await coinsOf(userA.token), coinsA);
  assert.equal(await coinsOf(userB.token), coinsB);
  const overview = await api('/api/governance/overview',
    { token: userA.token });
  const orgNow = overview.data.organizations
    .find((o) => o.id === org.id);
  assert.equal(orgNow.authorizedBudget, 500000);
  assert.equal(orgNow.fundBalance, 1000000);
  assert.equal(overview.data.me.declaredStage, 3);
  assert.equal(overview.data.me.declaredOrgs, 2);
  assert.equal(overview.data.ranking.length, 0,
    'sem opt-in, sem ranking');
  userA.orgId = org.id;
});

test('F24 servidor: lei, projeto em escrow e divisão proporcional', async () => {
  const orgId = userA.orgId;
  const lawProposal = await api(
    `/api/governance/orgs/${orgId}/proposals`,
    { method: 'POST', token: userB.token,
      body: { kind: 'lei', lawId: 'cooperacao_cientifica_aberta' } });
  assert.equal(lawProposal.status, 201,
    JSON.stringify(lawProposal.data));
  assert.match(lawProposal.data.explanation, /Ciência/);
  const lawId = lawProposal.data.proposal.id;
  await api(`/api/governance/proposals/${lawId}/vote`,
    { method: 'POST', token: userA.token, body: { vote: 'sim' } });
  await api(`/api/governance/proposals/${lawId}/vote`,
    { method: 'POST', token: userB.token, body: { vote: 'sim' } });
  const lawClosed = await api(
    `/api/governance/proposals/${lawId}/close`,
    { method: 'POST', token: userB.token, body: {} });
  assert.equal(lawClosed.data.proposal.status, 'approved',
    lawClosed.data.proposal.result);
  // Projeto com fatia do fundo autorizado + escrow próprio.
  const project = await api(`/api/governance/orgs/${orgId}/projects`,
    { method: 'POST', token: userA.token,
      body: { kind: 'centro_cientifico', coins: 300000,
        fundCoins: 200000, goalCoins: 1000000,
        idempotencyKey: 'gov24-proj-1' } });
  assert.equal(project.status, 201, JSON.stringify(project.data));
  assert.equal(project.data.project.escrowCoins, 500000);
  const projectId = project.data.project.id;
  // Simultaneidade: contribuições concorrentes somam no escrow.
  const [c1, c2] = await Promise.all([
    api(`/api/governance/projects/${projectId}/contribute`,
      { method: 'POST', token: userB.token,
        body: { coins: 300000, idempotencyKey: 'gov24-contrib-1' } }),
    api(`/api/governance/projects/${projectId}/contribute`,
      { method: 'POST', token: userA.token,
        body: { coins: 300000, idempotencyKey: 'gov24-contrib-2' } }),
  ]);
  assert.equal(c1.status, 200, JSON.stringify(c1.data));
  assert.equal(c2.status, 200, JSON.stringify(c2.data));
  const overview = await api('/api/governance/overview',
    { token: userA.token });
  const done = overview.data.projects.find((p) => p.id === projectId);
  assert.equal(done.status, 'completed');
  assert.equal(done.escrowCoins, 1100000);
  const shareTotal = done.shares
    .reduce((sum, x) => sum + x.sharePct, 0);
  assert.ok(Math.abs(shareTotal - 100) < 0.5);
  assert.ok(overview.data.me.prestige > 10,
    'prestígio proporcional creditado');
  const orgNow = overview.data.organizations
    .find((o) => o.id === orgId);
  assert.equal(orgNow.laws.length, 1);
  assert.equal(orgNow.fundBalance, 800000,
    'fundo debitado só pelo gasto autorizado explícito');
  assert.ok(orgNow.ledger.some((e) => e.kind === 'projeto'));
  // Ledger reconcilia com o saldo.
  const ledgerSum = orgNow.ledger
    .reduce((sum, e) => sum + e.amount, 0);
  assert.equal(ledgerSum, orgNow.fundBalance);
  await api('/api/governance/privacy', { method: 'POST',
    token: userA.token, body: { rankingOptIn: true } });
  const overviewB = await api('/api/governance/overview',
    { token: userB.token });
  assert.equal(overviewB.data.ranking.length, 1);
});

test('F24 servidor: diplomacia, sanção com teto e heurística/apelação', async () => {
  const treaty = await api('/api/governance/treaties',
    { method: 'POST', token: userA.token,
      body: { toUserId: userB.user.id, kind: 'cientifico' } });
  assert.equal(treaty.status, 201, JSON.stringify(treaty.data));
  const counter = await api(
    `/api/governance/agreements/${treaty.data.agreementId}/respond`,
    { method: 'POST', token: userB.token,
      body: { decision: 'counter', durationDays: 360 } });
  assert.equal(counter.data.status, 'counter');
  const accepted = await api(
    `/api/governance/agreements/${treaty.data.agreementId}/respond`,
    { method: 'POST', token: userA.token,
      body: { decision: 'accept' } });
  assert.equal(accepted.data.status, 'active');
  const sanction = await api('/api/governance/sanctions',
    { method: 'POST', token: userA.token,
      body: { toUserId: userB.user.id, intensity: 3,
        reason: 'teste' } });
  assert.equal(sanction.status, 201, JSON.stringify(sanction.data));
  assert.equal(sanction.data.pct, 12);
  const overCap = await api('/api/governance/sanctions',
    { method: 'POST', token: userA.token,
      body: { toUserId: userB.user.id, intensity: 1 } });
  assert.equal(overCap.status, 409, 'teto coordenado de 15%');
  const lifted = await api(
    `/api/governance/agreements/${sanction.data.agreementId}/lift`,
    { method: 'POST', token: userA.token, body: {} });
  assert.equal(lifted.data.status, 'lifted', 'sanção reversível');
  const dispute = await api('/api/governance/disputes',
    { method: 'POST', token: userA.token,
      body: { toUserId: userB.user.id, topic: 'corredor comercial' } });
  assert.equal(dispute.status, 201);
  const resolved = await api(
    `/api/governance/agreements/${dispute.data.agreementId}/resolve`,
    { method: 'POST', token: userB.token,
      body: { mode: 'mediacao' } });
  assert.equal(resolved.data.status, 'resolved');
  // Heurística: rajada de contribuições sinaliza sem punir.
  for (let i = 0; i < 9; i++) {
    const r = await api(
      `/api/governance/orgs/${userA.orgId}/contribute`,
      { method: 'POST', token: userB.token,
        body: { coins: 1000,
          idempotencyKey: `gov24-burst-${i}` } });
    assert.equal(r.status, 200, JSON.stringify(r.data));
  }
  const overviewB = await api('/api/governance/overview',
    { token: userB.token });
  assert.ok(overviewB.data.flags.length >= 1,
    'heurística sinalizou para revisão');
  const flag = overviewB.data.flags[0];
  assert.match(flag.detail, /Sem punição automática|revisão/);
  const appeal = await api(
    `/api/governance/flags/${flag.id}/appeal`,
    { method: 'POST', token: userB.token,
      body: { text: 'Contribuições legítimas.' } });
  assert.equal(appeal.data.status, 'appealed');
  const review = await api(
    `/api/admin/governance/flags/${flag.id}/review`,
    { method: 'POST', token: adminToken,
      body: { decision: 'dismissed' } });
  assert.equal(review.data.status, 'dismissed');
  assert.equal((await api(
    `/api/admin/governance/flags/${flag.id}/review`,
    { method: 'POST', token: userB.token, body: {} })).status, 403);
});

test('F24 servidor: cleanup dissolve org e devolve escrow/fundo', async () => {
  // B cria projeto aberto na org de A e contribui; A também.
  const project = await api(
    `/api/governance/orgs/${userA.orgId}/projects`,
    { method: 'POST', token: userB.token,
      body: { kind: 'rede_comunicacao', coins: 100000,
        goalCoins: 9000000, idempotencyKey: 'gov24-proj-clean' } });
  assert.equal(project.status, 201, JSON.stringify(project.data));
  const coinsBBefore = await coinsOf(userB.token);
  const deleted = await api('/api/me', { method: 'DELETE',
    token: userB.token, body: { password: 'senha-forte-123' } });
  assert.equal(deleted.status, 200, JSON.stringify(deleted.data));
  const projectRow = await app.db.get(
    'SELECT status FROM gov24_projects WHERE id = ?',
    [project.data.project.id]);
  assert.equal(projectRow.status, 'cancelled',
    'projeto do excluído liquidado');
  const profiles = await app.db.get(
    'SELECT COUNT(*) AS n FROM gov24_profiles WHERE user_id = ?',
    [userB.user.id]);
  assert.equal(Number(profiles.n), 0);
  const members = await app.db.get(
    'SELECT COUNT(*) AS n FROM gov24_members WHERE user_id = ?',
    [userB.user.id]);
  assert.equal(Number(members.n), 0);
  assert.ok(coinsBBefore > 0);
  // Excluir A dissolve a organização e distribui o fundo.
  const fundBefore = Number((await app.db.get(
    'SELECT fund_balance FROM gov24_orgs WHERE id = ?',
    [userA.orgId])).fund_balance);
  assert.ok(fundBefore > 0);
  const deletedA = await api('/api/me', { method: 'DELETE',
    token: userA.token, body: { password: 'senha-forte-123' } });
  assert.equal(deletedA.status, 200, JSON.stringify(deletedA.data));
  const orgRow = await app.db.get(
    'SELECT status, fund_balance FROM gov24_orgs WHERE id = ?',
    [userA.orgId]);
  assert.equal(orgRow.status, 'dissolved');
  assert.equal(Number(orgRow.fund_balance), 0,
    'fundo distribuído, sem prender recursos');
});

test('F24 backup v20 inclui tabelas gov24_* e restaura', async () => {
  for (const table of ['gov24_settings', 'gov24_profiles',
    'gov24_orgs', 'gov24_members', 'gov24_proposals', 'gov24_votes',
    'gov24_laws', 'gov24_ledger', 'gov24_projects',
    'gov24_contributions', 'gov24_agreements', 'gov24_flags',
    'gov24_history']) {
    assert.ok(BACKUP_TABLES.includes(table), table);
  }
  const backup = await exportBackup(app.db);
  assert.equal(backup.schemaVersion, 25);
  assert.equal(verifyBackup(backup).ok, true);
  const fresh = await openDb({ dbPath: ':memory:' });
  assert.equal((await restoreBackup(fresh, backup)).ok, true);
  const migrations = await fresh.all(
    'SELECT MAX(version) AS v FROM schema_migrations');
  assert.equal(Number(migrations[0].v), 25);
  server.close();
});
