// City Empire — Fase 9: civilizações, eras históricas e mundo dinâmico.
// Tudo offline e determinístico, sem serviço externo, custo R$ 0.
// Civilizações NPC são SIMULADAS (rotuladas como simuladas, nunca jogadores
// reais) e evoluem sob as mesmas regras-base do jogador, sem vantagem
// artificial. Guerras são apenas comerciais/abstratas: nenhuma cidade é
// destruída e nenhum progresso é roubado. Simulação agregada por intervalos
// (passo horário), nunca habitante a habitante.
import { BALANCE, BUILDINGS, TRADE_RESOURCES } from '../data/buildings.js';
import { computeStats, addLedger, syncActiveCity } from './sim.js';

const clampW = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const roundW = (v) => Math.round(v * 100) / 100;
const numW = (v, fallback = 0) => (typeof v === 'number' && Number.isFinite(v) ? v : fallback);
function hashW(s) {
  let h = 2166136261; const t = String(s || '');
  for (let i = 0; i < t.length; i++) { h ^= t.charCodeAt(i); h = Math.imul(h, 16777619); }
  return (h >>> 0) / 4294967296;
}

// ---------- Eras históricas (9) ----------
// Transição por condições combinadas (econômicas/científicas/sociais/
// tecnológicas), nunca só por tempo. `req` é avaliado sobre métricas reais
// do império (ver worldMetrics/eraConditions).
export const WORLD_ERAS = [
  { id: 'industrial_avancada', name: 'Era Industrial Avançada', emoji: '🏭',
    desc: 'Fábricas, ferrovias e cidades que crescem em volta da produção.',
    unlocks: 'Civilizações simuladas, identidade civilizacional, cultura e linha do tempo histórica.' },
  { id: 'moderna', name: 'Era Moderna', emoji: '🏙️',
    desc: 'Serviços, educação em massa e diplomacia organizada.',
    unlocks: 'Embaixadas, tratados, organização internacional, blocos econômicos e políticas sociais avançadas.',
    req: { population: 150, buildings: 18, satisfaction: 55, education: 40 } },
  { id: 'digital', name: 'Era Digital', emoji: '💻',
    desc: 'Redes, dados e comércio conectado entre civilizações.',
    unlocks: 'Torre de Telecomunicações, mercado mundial completo e câmbio entre moedas.',
    req: { population: 350, projects: 2, idh: 45, commerceBuildings: 4 } },
  { id: 'automacao', name: 'Era da Automação', emoji: '🦾',
    desc: 'Robôs e linhas inteligentes multiplicam a produção.',
    unlocks: 'Fábrica Robótica e megaprojetos continentais.',
    req: { population: 600, projects: 4, employment: 60, industrialBuildings: 4 } },
  { id: 'ia', name: 'Era da Inteligência Artificial', emoji: '🤖',
    desc: 'IA municipal coordena serviços, ciência e logística.',
    unlocks: 'Centro de IA e centro científico internacional.',
    req: { population: 900, projects: 6, education: 60, culture: 35 } },
  { id: 'biotecnologica', name: 'Era Biotecnológica', emoji: '🧬',
    desc: 'Saúde, alimentos e ecossistemas redesenhados pela ciência.',
    unlocks: 'Laboratório de Biotecnologia e recuperação ambiental em larga escala.',
    req: { population: 1200, projects: 8, health: 60, environment: 50 } },
  { id: 'exploracao_espacial', name: 'Era da Exploração Espacial', emoji: '🚀',
    desc: 'Satélites, estações orbitais e os primeiros passos fora do planeta.',
    unlocks: 'Centro Espacial, Plataforma de Satélites e programa espacial expandido.',
    req: { population: 1600, projects: 10, patrimony: 150000, satisfaction: 60 } },
  { id: 'interplanetaria', name: 'Era Interplanetária', emoji: '🪐',
    desc: 'Bases em outros mundos e mineração de recursos extraterrestres.',
    unlocks: 'Usina de Fusão, bases planetárias, mineração espacial e infraestrutura interplanetária.',
    req: { population: 2200, projects: 13, spaceStages: 2, idh: 65 } },
  { id: 'futurista_avancada', name: 'Era Futurista Avançada', emoji: '🌌',
    desc: 'Colônias, comércio interplanetário e uma civilização madura.',
    unlocks: 'Colônias espaciais, comércio interplanetário e legado civilizacional completo.',
    req: { population: 3000, projects: 16, megaprojects: 2, environment: 55, culture: 60 } },
];
// Catálogo futurista existente reaproveitado como desbloqueio de era.
// Edifício já construído nunca é afetado; projeto científico específico
// também pode desbloquear (ver RESEARCH_PROJECTS.unlockBuilding).
export const ERA_BUILDING_REQ = {
  torre_telecom: 2, fabrica_robotica: 3, centro_ia: 4,
  laboratorio_bio: 5, centro_espacial: 6, plataforma_satelites: 6,
  usina_fusao: 7,
};
export const ERA_PALETTES = [
  { skyTop: '#9db8c9', skyMid: '#cfdde3', skyBot: '#e3e8d8', groundA: '#7fae56', groundB: '#74a24e', window: 'rgba(70,130,190,0.85)' },
  { skyTop: '#8fd3f4', skyMid: '#cdeffd', skyBot: '#e8f9e3', groundA: '#7ed957', groundB: '#71cf4e', window: 'rgba(70,130,190,0.85)' },
  { skyTop: '#7ec8f7', skyMid: '#c4e9ff', skyBot: '#e2f7e8', groundA: '#74d65e', groundB: '#68c653', window: 'rgba(30,160,220,0.9)' },
  { skyTop: '#74bdf2', skyMid: '#bfe4ff', skyBot: '#dff5ea', groundA: '#6ccf66', groundB: '#60c25a', window: 'rgba(0,180,200,0.9)' },
  { skyTop: '#6a9fe8', skyMid: '#bcd6ff', skyBot: '#e0e9ff', groundA: '#63c96e', groundB: '#57bc62', window: 'rgba(120,90,255,0.9)' },
  { skyTop: '#5fb8d8', skyMid: '#bfeef2', skyBot: '#e4f9e2', groundA: '#57c96a', groundB: '#4bb95e', window: 'rgba(0,180,160,0.9)' },
  { skyTop: '#4a6fc4', skyMid: '#a8c4f0', skyBot: '#dfe9f7', groundA: '#5cb85e', groundB: '#50a854', window: 'rgba(255,210,90,0.95)' },
  { skyTop: '#3b4a9e', skyMid: '#8fa3e0', skyBot: '#d5dcf2', groundA: '#54ad63', groundB: '#499e58', window: 'rgba(255,190,80,0.95)' },
  { skyTop: '#2b2a6e', skyMid: '#6a6fc0', skyBot: '#c9cdea', groundA: '#4da362', groundB: '#429356', window: 'rgba(140,240,255,0.95)' },
];

// ---------- Identidade civilizacional do jogador ----------
// Efeitos pequenos e equilibrados, sempre com trade-off e tetos somados.
export const CIV_VALUE_OPTIONS = [
  { id: 'trabalho', name: '⚒️ Trabalho', desc: 'Produtividade +1%, cultura −1.' },
  { id: 'liberdade', name: '🕊️ Liberdade', desc: 'Satisfação +1, impostos −1%.' },
  { id: 'natureza', name: '🌿 Natureza', desc: 'Ambiente +2, produção −1%.' },
  { id: 'inovacao', name: '🔭 Inovação', desc: 'Pesquisa +4%, satisfação −1.' },
  { id: 'tradicao', name: '🏺 Tradição', desc: 'Cultura +3, pesquisa −2%.' },
  { id: 'comercio', name: '⚓ Comércio', desc: 'Comércio externo +2%, ambiente −1.' },
  { id: 'igualdade', name: '⚖️ Igualdade', desc: 'IDH +2, impostos −1%.' },
  { id: 'conhecimento', name: '📚 Conhecimento', desc: 'Pesquisa +3%, cultura +1.' },
];
export const CIV_POLITICAL = [
  { id: 'republica', name: '🏛️ República', desc: 'Satisfação +1, arrecadação −1%.' },
  { id: 'monarquia_constitucional', name: '👑 Monarquia constitucional', desc: 'Aprovação e estabilidade, cultura +1, pesquisa −2%.' },
  { id: 'federacao', name: '🧩 Federação de cidades', desc: 'Comércio interno/externo +2%, manutenção +1%.' },
  { id: 'tecnocracia', name: '🤖 Tecnocracia', desc: 'Pesquisa +5%, satisfação −2.' },
  { id: 'democracia_participativa', name: '🗳️ Democracia participativa', desc: 'IDH +2, satisfação +1, produtividade −1%.' },
  { id: 'conselho_cidades', name: '🏙️ Conselho das Cidades', desc: 'Cultura +2, impostos −1%.' },
];
export const CIV_ECON_SPEC = [
  { id: 'equilibrada', name: '⚖️ Equilibrada', desc: 'Sem bônus nem penalidade.' },
  { id: 'industrial', name: '🏭 Industrial', desc: 'Produtividade +2%, ambiente −2.' },
  { id: 'comercial', name: '🛍️ Comercial', desc: 'Demanda comercial +3%, manutenção +1%.' },
  { id: 'agricola', name: '🌾 Agrícola', desc: 'Alimentos e ambiente +2, pesquisa −2%.' },
  { id: 'tecnologica', name: '🚀 Tecnológica', desc: 'Pesquisa +5%, satisfação −1.' },
  { id: 'cultural', name: '🎭 Cultural', desc: 'Cultura e turismo +4%, produtividade −1%.' },
  { id: 'verde', name: '🌿 Verde', desc: 'Ambiente +3, produtividade −1%.' },
  { id: 'servicos', name: '🏥 Serviços', desc: 'IDH +2, impostos −1%.' },
];
export const CIV_TRADITIONS = [
  { id: 'festivais', name: '🎪 Festivais populares', desc: 'Cultura +2, manutenção +1%.' },
  { id: 'feiras', name: '🧺 Feiras e mercados', desc: 'Comércio +2%, cultura +1.' },
  { id: 'bibliotecas', name: '📖 Bibliotecas públicas', desc: 'Pesquisa +2%, cultura +1.' },
  { id: 'esporte', name: '⚽ Esporte de bairro', desc: 'Satisfação +1, IDH +1.' },
  { id: 'culinaria', name: '🍲 Culinária regional', desc: 'Turismo +2%, satisfação +1.' },
  { id: 'mutirao', name: '🤝 Mutirão comunitário', desc: 'Manutenção −1%, satisfação +1.' },
];
export const CIV_ARCHITECTURES = [
  { id: 'classica', name: '🏛️ Clássica', desc: 'Colunas e praças; cultura +1.' },
  { id: 'colonial', name: '🏺 Colonial', desc: 'Casarios coloridos; turismo +1%.' },
  { id: 'moderna', name: '🏙️ Moderna', desc: 'Vidro e concreto; produtividade +1%.' },
  { id: 'verde', name: '🌿 Verde', desc: 'Telhados vivos; ambiente +2.' },
  { id: 'futurista', name: '🌌 Futurista', desc: 'Formas curvas e luz; pesquisa +2%.' },
  { id: 'vernacular', name: '🛖 Vernacular', desc: 'Materiais locais; manutenção −1%.' },
];
export const CIV_LANGUAGES = [
  { id: 'aurorano', name: 'Aurorano' }, { id: 'portugues', name: 'Português' },
  { id: 'ferrico', name: 'Férrico' }, { id: 'maritimo', name: 'Marítimo' },
  { id: 'tecnico', name: 'Técnico Comum' }, { id: 'serrano', name: 'Serrano' },
  { id: 'insular', name: 'Insular' }, { id: 'verde', name: 'Língua do Vale' },
];

// ---------- Civilizações NPC (simuladas) ----------
// Ligadas às cidades simuladas da Fase 8 (mesmas regras-base). Identidade,
// história, valores, especialização, tecnologia, geografia e relações são
// próprias; nenhum multiplicador escondido a favor ou contra.
export const NPC_CIVILIZATIONS = [
  { id: 'vila_ferro', name: 'Confederação Ferrífera', emoji: '🏭', capital: 'Vila do Ferro',
    values: ['trabalho', 'tradicao'], political: 'federacao', econSpec: 'industrial',
    tradition: 'mutirao', architecture: 'moderna', language: 'ferrico',
    geography: 'Planalto mineral, rios de fundição e minas profundas.',
    history: 'Nasceu de vilas de mineiros que se uniram para negociar o preço do ferro; hoje suas forjas abastecem meio continente.',
    color: '#e8590c', mapX: 24, mapY: 30, currency: { name: 'Ferro', symbol: '⛓️' }, bloc: 'tecnologica' },
  { id: 'porto_claro', name: 'Liga dos Portos Claros', emoji: '⚓', capital: 'Porto Claro',
    values: ['comercio', 'liberdade'], political: 'republica', econSpec: 'comercial',
    tradition: 'feiras', architecture: 'colonial', language: 'maritimo',
    geography: 'Baía abrigada, faróis e rotas marítimas para todos os lados.',
    history: 'Mercadores de três portos assinaram um pacto de livre comércio que virou uma civilização de feiras e navios.',
    color: '#1971c2', mapX: 70, mapY: 62, currency: { name: 'Concha', symbol: '🐚' }, bloc: 'comercial' },
  { id: 'vale_verde', name: 'Reino do Vale Verde', emoji: '🌿', capital: 'Vale Verde',
    values: ['natureza', 'igualdade'], political: 'monarquia_constitucional', econSpec: 'verde',
    tradition: 'festivais', architecture: 'verde', language: 'verde',
    geography: 'Vale fértil cercado de florestas antigas e nascentes protegidas.',
    history: 'Um reino que trocou exércitos por guardas florestais; sua lei mais antiga protege cada nascente do vale.',
    color: '#2b8a3e', mapX: 38, mapY: 68, currency: { name: 'Folha', symbol: '🍃' }, bloc: 'verde' },
  { id: 'nova_tecnica', name: 'Tecnocracia de Nova Técnica', emoji: '🤖', capital: 'Nova Técnica',
    values: ['inovacao', 'conhecimento'], political: 'tecnocracia', econSpec: 'tecnologica',
    tradition: 'bibliotecas', architecture: 'futurista', language: 'tecnico',
    geography: 'Planície de laboratórios, antenas e campi universitários.',
    history: 'Fundada por engenheiros e professores que decidiram governar por evidências; publica tudo o que descobre.',
    color: '#7048e8', mapX: 78, mapY: 28, currency: { name: 'Bit', symbol: '💠' }, bloc: 'tecnologica' },
  { id: 'alto_serra', name: 'Principado Alto da Serra', emoji: '⛰️', capital: 'Alto da Serra',
    values: ['tradicao', 'natureza'], political: 'monarquia_constitucional', econSpec: 'cultural',
    tradition: 'culinaria', architecture: 'vernacular', language: 'serrano',
    geography: 'Montanhas frias, trilhas antigas e vilas de pedra.',
    history: 'Clãs serranos unificados por um festival de inverno; recebem visitantes há séculos sem perder os costumes.',
    color: '#a61e4d', mapX: 52, mapY: 18, currency: { name: 'Serra', symbol: '🏔️' }, bloc: 'verde' },
  { id: 'ilhas_livres', name: 'Confederação das Ilhas Livres', emoji: '🏝️', capital: 'Ilha Serena',
    values: ['liberdade', 'comercio'], political: 'democracia_participativa', econSpec: 'comercial',
    tradition: 'esporte', architecture: 'vernacular', language: 'insular',
    geography: 'Arquipélago ensolarado de ilhas ligadas por pontes e barcos.',
    history: 'Ilhas que recusaram reis e criaram assembleias de praia; vivem de pesca, turismo e acordos bem negociados.',
    color: '#0ca678', mapX: 86, mapY: 78, currency: { name: 'Brisa', symbol: '🌬️' }, bloc: 'comercial' },
];
export const WORLD_BLOCS = [
  { id: 'comercial', name: '⚓ Liga Comercial', desc: 'Comércio externo +4% com membros, ambiente −1.', trade: 0.04, research: 0, env: -1 },
  { id: 'verde', name: '🌿 Pacto Verde', desc: 'Ambiente +3 e recuperação de ecossistemas, comércio −1%.', trade: -0.01, research: 0, env: 3 },
  { id: 'tecnologica', name: '🤖 Aliança Tecnológica', desc: 'Pesquisa +5% com membros, satisfação −1.', trade: 0, research: 0.05, env: 0 },
];

// ---------- Cultura e identidade ----------
export const CULTURE_AREAS = [
  { id: 'artes', name: '🎨 Artes', buildings: ['museu', 'cinema', 'estatua_cidade'] },
  { id: 'musica', name: '🎵 Música', buildings: ['cinema', 'estadio', 'praca'] },
  { id: 'arquitetura', name: '🏛️ Arquitetura', buildings: ['monumento_fundadores', 'torre_relogio', 'arco_triunfo', 'prefeitura'] },
  { id: 'literatura', name: '📚 Literatura', buildings: ['universidade', 'escola', 'museu'] },
  { id: 'gastronomia', name: '🍽️ Gastronomia', buildings: ['restaurante', 'padaria', 'mercado'] },
  { id: 'esportes', name: '⚽ Esportes', buildings: ['estadio', 'parque_aquatico', 'parque'] },
  { id: 'festividades', name: '🎪 Festividades', buildings: ['praca', 'parque', 'shopping'] },
  { id: 'educacao', name: '🎓 Educação', buildings: ['escola', 'universidade'] },
  { id: 'tradicoes', name: '🏺 Tradições', buildings: ['museu', 'monumento_fundadores', 'centro_social'] },
  { id: 'patrimonio', name: '🗿 Patrimônio', buildings: ['monumento_fundadores', 'estatua_cidade', 'arco_triunfo', 'torre_relogio'] },
  { id: 'turismo_cultural', name: '🧳 Turismo cultural', buildings: ['hotel', 'museu', 'estatua_cidade', 'parque_aquatico'] },
];
export const CULTURE_FOCI = [
  { id: 'festivais', name: '🎪 Cidade dos festivais', desc: 'Satisfação +2 e turismo +3%, manutenção +2%.', satisfaction: 2, tourism: 0.03, maintenance: 0.02, research: 0, env: 0 },
  { id: 'museus', name: '🏺 Cidade-museu', desc: 'Cultura +6 e turismo +2%, produtividade −1%.', satisfaction: 1, tourism: 0.02, maintenance: 0.01, research: 0, env: 0, culture: 6 },
  { id: 'esporte', name: '🏟️ Capital do esporte', desc: 'Satisfação +2 e IDH +1, manutenção +2%.', satisfaction: 2, tourism: 0.01, maintenance: 0.02, research: 0, env: 0 },
  { id: 'gastronomia', name: '🍲 Rota gastronômica', desc: 'Turismo +4% e satisfação +1, ambiente −1.', satisfaction: 1, tourism: 0.04, maintenance: 0.01, research: 0, env: -1 },
  { id: 'universitaria', name: '🎓 Cidade universitária', desc: 'Pesquisa +5% e cultura +3, impostos −1%.', satisfaction: 0, tourism: 0, maintenance: 0.01, research: 0.05, env: 0, culture: 3 },
  { id: 'patrimonio_vivo', name: '🌿 Patrimônio vivo', desc: 'Ambiente +3 e cultura +3, produtividade −1%.', satisfaction: 1, tourism: 0.01, maintenance: 0.01, research: 0, env: 3, culture: 3 },
];

// ---------- Ciência e inovação ----------
// Pontos de pesquisa nascem de educação/prédios (nunca de tempo sozinho sem
// estrutura). Projetos têm custo em pontos + moedas, era mínima, pré-requisito
// e tempo de execução; desbloqueiam construções, serviços/políticas,
// megaprojetos e etapas espaciais. Conforme o GDD §9, a árvore não é
// obrigatória para o básico: ela acelera e abre o avançado.
export const SCIENCE_AREAS = [
  { id: 'engenharia', name: '🏗️ Engenharia' }, { id: 'medicina', name: '🩺 Medicina' },
  { id: 'ia', name: '🤖 Inteligência artificial' }, { id: 'robotica', name: '🦾 Robótica' },
  { id: 'energia', name: '⚡ Energia' }, { id: 'biotecnologia', name: '🧬 Biotecnologia' },
  { id: 'nanotecnologia', name: '🔬 Nanotecnologia' }, { id: 'computacao', name: '💻 Computação' },
  { id: 'materiais', name: '🧱 Materiais' }, { id: 'espaco', name: '🚀 Espaço' },
];
export const RESEARCH_PROJECTS = [
  { id: 'engenharia_1', area: 'engenharia', name: 'Engenharia municipal', points: 30, coins: 1500, era: 0, hours: 3, effect: 'Manutenção −3%.', fx: { maintenance: -0.03 } },
  { id: 'engenharia_2', area: 'engenharia', name: 'Infraestrutura continental', points: 220, coins: 20000, era: 3, hours: 24, requires: 'engenharia_1', effect: 'Desbloqueia o Transporte Continental; manutenção −3%.', fx: { maintenance: -0.03 } },
  { id: 'medicina_1', area: 'medicina', name: 'Saúde pública moderna', points: 40, coins: 2000, era: 0, hours: 4, effect: 'IDH +3 e expectativa de vida maior; libera Saúde universal.', fx: { idh: 3 } },
  { id: 'medicina_2', area: 'medicina', name: 'Medicina personalizada', points: 300, coins: 30000, era: 5, hours: 36, requires: 'medicina_1', effect: 'IDH +4 e satisfação +1.', fx: { idh: 4, satisfaction: 1 } },
  { id: 'computacao_1', area: 'computacao', name: 'Redes municipais', points: 50, coins: 2500, era: 1, hours: 5, effect: 'Desbloqueia a Torre de Telecomunicações; comércio +2%.', fx: { trade: 0.02 }, unlockBuilding: 'torre_telecom' },
  { id: 'computacao_2', area: 'computacao', name: 'Nuvem civilizacional', points: 260, coins: 25000, era: 4, hours: 30, requires: 'computacao_1', effect: 'Desbloqueia a Rede Global de Comunicação; pesquisa +5%.', fx: { research: 0.05 } },
  { id: 'robotica_1', area: 'robotica', name: 'Automação industrial', points: 90, coins: 6000, era: 2, hours: 9, effect: 'Desbloqueia a Fábrica Robótica; produtividade +2%.', fx: { productivity: 0.02 }, unlockBuilding: 'fabrica_robotica' },
  { id: 'robotica_2', area: 'robotica', name: 'Robôs de serviço público', points: 320, coins: 35000, era: 4, hours: 36, requires: 'robotica_1', effect: 'Manutenção −4% e IDH +2.', fx: { maintenance: -0.04, idh: 2 } },
  { id: 'ia_1', area: 'ia', name: 'IA aplicada à cidade', points: 140, coins: 12000, era: 3, hours: 15, requires: 'computacao_1', effect: 'Desbloqueia o Centro de IA; produtividade +2%.', fx: { productivity: 0.02 }, unlockBuilding: 'centro_ia' },
  { id: 'ia_2', area: 'ia', name: 'IA científica colaborativa', points: 420, coins: 60000, era: 5, hours: 48, requires: 'ia_1', effect: 'Pesquisa +8% e desbloqueia o Centro Científico Internacional.', fx: { research: 0.08 } },
  { id: 'energia_1', area: 'energia', name: 'Rede renovável inteligente', points: 70, coins: 4000, era: 1, hours: 7, effect: 'Ambiente +3 e participação renovável maior.', fx: { env: 3 } },
  { id: 'energia_2', area: 'energia', name: 'Fusão controlada', points: 480, coins: 80000, era: 6, hours: 60, requires: 'energia_1', effect: 'Desbloqueia a Usina de Fusão e o Complexo Energético; ambiente +2.', fx: { env: 2 }, unlockBuilding: 'usina_fusao' },
  { id: 'biotec_1', area: 'biotecnologia', name: 'Biotecnologia urbana', points: 160, coins: 15000, era: 4, hours: 18, requires: 'medicina_1', effect: 'Desbloqueia o Laboratório de Biotecnologia; IDH +2.', fx: { idh: 2 }, unlockBuilding: 'laboratorio_bio' },
  { id: 'biotec_2', area: 'biotecnologia', name: 'Restauração de ecossistemas', points: 380, coins: 50000, era: 5, hours: 48, requires: 'biotec_1', effect: 'Desbloqueia a Recuperação Ambiental; biodiversidade se recupera.', fx: { env: 4 } },
  { id: 'nano_1', area: 'nanotecnologia', name: 'Nanomateriais', points: 200, coins: 20000, era: 4, hours: 24, requires: 'materiais_1', effect: 'Produtividade +3%.', fx: { productivity: 0.03 } },
  { id: 'nano_2', area: 'nanotecnologia', name: 'Nanofabricação', points: 520, coins: 90000, era: 7, hours: 60, requires: 'nano_1', effect: 'Produtividade +3% e tecnologia exportável +50%.', fx: { productivity: 0.03, techStock: 0.5 } },
  { id: 'materiais_1', area: 'materiais', name: 'Materiais avançados', points: 80, coins: 5000, era: 2, hours: 8, effect: 'Construções −3% de custo.', fx: { buildCost: -0.03 } },
  { id: 'materiais_2', area: 'materiais', name: 'Materiais orbitais', points: 400, coins: 55000, era: 6, hours: 48, requires: 'materiais_1', effect: 'Construções −3% e pré-requisito de bases planetárias.', fx: { buildCost: -0.03 } },
  { id: 'espaco_1', area: 'espaco', name: 'Programa orbital', points: 180, coins: 18000, era: 5, hours: 21, requires: 'computacao_1', effect: 'Desbloqueia Centro Espacial e Plataforma de Satélites.', fx: { research: 0.02 }, unlockBuilding: 'centro_espacial' },
  { id: 'espaco_2', area: 'espaco', name: 'Propulsão interplanetária', points: 560, coins: 100000, era: 7, hours: 72, requires: 'espaco_1', effect: 'Desbloqueia infraestrutura interplanetária e colônias.', fx: { trade: 0.03 } },
];

// ---------- Desenvolvimento social (IDH) ----------
export const SOCIAL_POLICIES = [
  { id: 'educacao_publica', name: '🎓 Educação pública forte', desc: 'Educação/IDH sobem; manutenção +2%.', era: 0, fx: { idh: 3, maintenance: 0.02 } },
  { id: 'saude_universal', name: '🏥 Saúde universal', desc: 'Saúde/expectativa de vida sobem; manutenção +3%. Requer Saúde pública moderna ou Era Digital.', era: 0, project: 'medicina_1', projectAltEra: 2, fx: { idh: 4, maintenance: 0.03 } },
  { id: 'habitacao_social', name: '🏠 Habitação social', desc: 'Habitação/desigualdade melhoram; impostos −2%.', era: 1, fx: { idh: 3, tax: -0.02 } },
  { id: 'renda_minima', name: '🤝 Renda mínima', desc: 'Desigualdade cai e satisfação +2; impostos −3%.', era: 1, fx: { idh: 4, satisfaction: 2, tax: -0.03 } },
  { id: 'seguranca_comunitaria', name: '🛡️ Segurança comunitária', desc: 'Segurança/IDH sobem; manutenção +2%.', era: 0, fx: { idh: 2, maintenance: 0.02 } },
  { id: 'mobilidade_urbana', name: '🚌 Mobilidade urbana', desc: 'Mobilidade social e ambiente sobem; manutenção +2%.', era: 1, fx: { idh: 2, env: 2, maintenance: 0.02 } },
];
export const ENV_STANCES = [
  { id: 'equilibrio', name: '⚖️ Equilíbrio', desc: 'Desenvolvimento e preservação em ritmo parecido.' },
  { id: 'preservacao', name: '🌿 Preservação', desc: 'Ambiente e biodiversidade sobem; produtividade −1%, manutenção +1%.' },
  { id: 'exploracao', name: '⛏️ Exploração', desc: 'Produtividade +2%; poluição acumulada e desmatamento sobem.' },
];

// ---------- Economia mundial ----------
export const WORLD_PRODUCTS = {
  raw: { id: 'raw', name: 'Matéria-prima', emoji: '🪵', basePrice: 2, strategic: false },
  goods: { id: 'goods', name: 'Produtos', emoji: '📦', basePrice: 5, strategic: false },
  alimentos: { id: 'alimentos', name: 'Alimentos', emoji: '🌾', basePrice: 4, strategic: false },
  tech: { id: 'tech', name: 'Tecnologia', emoji: '💠', basePrice: 40, strategic: true },
  espacial: { id: 'espacial', name: 'Recursos extraterrestres', emoji: '☄️', basePrice: 900, strategic: true },
};

// ---------- Megaprojetos ----------
export const MEGAPROJECTS = [
  { id: 'transporte_continental', name: '🚄 Transporte Continental', era: 3, project: 'engenharia_2',
    desc: 'Ferrovias e corredores ligando suas cidades e civilizações vizinhas.',
    stages: [ { name: 'Estudos e traçado', coins: 20000, materials: { raw: 200, goods: 100 }, hours: 48 },
      { name: 'Trilhos e terminais', coins: 45000, materials: { raw: 500, goods: 300 }, hours: 96 },
      { name: 'Rede em operação', coins: 70000, materials: { goods: 500, tech: 20 }, hours: 120 } ],
    benefit: 'Comércio +5%, satisfação +2 (permanente).', fx: { trade: 0.05, satisfaction: 2 } },
  { id: 'centro_cientifico', name: '🔭 Centro Científico Internacional', era: 4, project: 'ia_2',
    desc: 'Laboratórios abertos com as civilizações simuladas aliadas.',
    stages: [ { name: 'Consórcio científico', coins: 30000, materials: { goods: 200, tech: 10 }, hours: 60 },
      { name: 'Campus e observatório', coins: 60000, materials: { goods: 400, tech: 30 }, hours: 120 },
      { name: 'Programas conjuntos', coins: 90000, materials: { tech: 60 }, hours: 144 } ],
    benefit: 'Pesquisa +10%, cultura +4 (permanente).', fx: { research: 0.10, culture: 4 } },
  { id: 'complexo_energetico', name: '☀️ Complexo Energético Limpo', era: 5, project: 'energia_2',
    desc: 'Geração renovável e fusão em escala civilizacional.',
    stages: [ { name: 'Parques renováveis', coins: 35000, materials: { raw: 300, goods: 300 }, hours: 72 },
      { name: 'Rede e armazenamento', coins: 65000, materials: { goods: 500, tech: 40 }, hours: 120 },
      { name: 'Fusão integrada', coins: 110000, materials: { tech: 80 }, hours: 168 } ],
    benefit: 'Ambiente +5, manutenção −4% (permanente).', fx: { env: 5, maintenance: -0.04 } },
  { id: 'rede_global', name: '📡 Rede Global de Comunicação', era: 3, project: 'computacao_2',
    desc: 'Fibra, satélites e dados abertos entre civilizações.',
    stages: [ { name: 'Backbone terrestre', coins: 25000, materials: { goods: 300, tech: 15 }, hours: 60 },
      { name: 'Constelação civil', coins: 55000, materials: { tech: 50 }, hours: 120 },
      { name: 'Acesso universal', coins: 80000, materials: { tech: 70 }, hours: 144 } ],
    benefit: 'Comércio +4%, pesquisa +5%, IDH +2 (permanente).', fx: { trade: 0.04, research: 0.05, idh: 2 } },
  { id: 'recuperacao_ambiental', name: '🌳 Recuperação Ambiental Global', era: 4, project: 'biotec_2',
    desc: 'Reflorestamento, rios limpos e corredores de biodiversidade.',
    stages: [ { name: 'Mapeamento e viveiros', coins: 20000, materials: { raw: 200, alimentos: 100 }, hours: 60 },
      { name: 'Reflorestamento em escala', coins: 45000, materials: { raw: 400, alimentos: 200 }, hours: 120 },
      { name: 'Ecossistemas restaurados', coins: 70000, materials: { alimentos: 300, tech: 20 }, hours: 168 } ],
    benefit: 'Ambiente +8, biodiversidade se recupera, satisfação +2 (permanente).', fx: { env: 8, satisfaction: 2 } },
  { id: 'estacao_espacial_mega', name: '🛰️ Estação Espacial Civilizacional', era: 6, project: 'espaco_1',
    desc: 'Porto orbital permanente da sua civilização.',
    stages: [ { name: 'Módulos orbitais', coins: 60000, materials: { goods: 500, tech: 60 }, hours: 120 },
      { name: 'Habitat e docas', coins: 100000, materials: { tech: 100 }, hours: 168 },
      { name: 'Operação plena', coins: 150000, materials: { tech: 140, espacial: 2 }, hours: 216 } ],
    benefit: 'Pesquisa +6%, comércio +3%, recursos espaciais periódicos (permanente).', fx: { research: 0.06, trade: 0.03 } },
  { id: 'infra_interplanetaria', name: '🪐 Infraestrutura Interplanetária', era: 7, project: 'espaco_2',
    desc: 'Rotas, bases e logística entre mundos.',
    stages: [ { name: 'Rotas e sondas', coins: 90000, materials: { tech: 100, espacial: 2 }, hours: 168 },
      { name: 'Bases de apoio', coins: 160000, materials: { tech: 160, espacial: 4 }, hours: 240 },
      { name: 'Rede interplanetária', coins: 240000, materials: { tech: 220, espacial: 8 }, hours: 336 } ],
    benefit: 'Comércio +6%, produtividade +3% (permanente).', fx: { trade: 0.06, productivity: 0.03 } },
];

// ---------- Exploração espacial expandida (tardia e gated) ----------
export const SPACE_STAGES = [
  { id: 'rede_satelites', name: '🛰️ Rede de satélites', era: 6, project: 'espaco_1', coins: 40000, hours: 72, yieldEspacial: 1, desc: 'Comunicação e observação orbital permanentes.', fx: { trade: 0.02 } },
  { id: 'estacao_orbital', name: '🌌 Estação orbital', era: 6, project: 'espaco_1', coins: 80000, hours: 144, yieldEspacial: 2, desc: 'Presença humana contínua em órbita.', fx: { research: 0.04 } },
  { id: 'base_lunar', name: '🌙 Base lunar', era: 6, project: 'materiais_2', coins: 140000, hours: 216, yieldEspacial: 4, desc: 'Primeiro posto permanente fora do planeta.', fx: { research: 0.04 } },
  { id: 'bases_planetarias', name: '🪐 Bases planetárias', era: 7, project: 'espaco_2', coins: 220000, hours: 288, yieldEspacial: 8, desc: 'Bases de pesquisa e apoio em outros mundos.', fx: { productivity: 0.02 } },
  { id: 'mineracao_espacial', name: '☄️ Mineração espacial', era: 7, project: 'materiais_2', coins: 260000, hours: 288, yieldEspacial: 16, desc: 'Recursos extraterrestres entram na economia.', fx: { trade: 0.03 } },
  { id: 'colonias', name: '🏙️ Colônias espaciais', era: 8, project: 'espaco_2', coins: 400000, hours: 432, yieldEspacial: 24, desc: 'Cidades fora do planeta, ligadas à sua civilização.', fx: { satisfaction: 2, culture: 4 } },
  { id: 'comercio_interplanetario', name: '🚀 Transporte e comércio interplanetário', era: 8, project: 'espaco_2', coins: 550000, hours: 504, yieldEspacial: 40, desc: 'Rotas regulares de carga e passageiros entre mundos.', fx: { trade: 0.06, productivity: 0.02 } },
];

// ---------- Modos de simulação / objetivos / legado ----------
export const WORLD_MODES = [
  { id: 'equilibrada', name: '⚖️ Equilibrada', desc: 'Crescer em tudo, sem abandonar nenhum pilar.',
    goals: [ { metric: 'idh', target: 60, label: 'IDH 60' }, { metric: 'era', target: 3, label: 'Era da Automação' }, { metric: 'culture', target: 50, label: 'Cultura 50' } ] },
  { id: 'potencia_economica', name: '💰 Potência econômica', desc: 'Patrimônio, comércio e tesouro no topo.',
    goals: [ { metric: 'patrimony', target: 250000, label: 'Patrimônio 🪙 250 mil' }, { metric: 'tradeVolume', target: 20000, label: 'Comércio mundial 🪙 20 mil' }, { metric: 'population', target: 1500, label: '1.500 habitantes' } ] },
  { id: 'cientifica', name: '🔬 Potência científica', desc: 'Pesquisa e descobertas como identidade.',
    goals: [ { metric: 'projects', target: 8, label: '8 projetos científicos' }, { metric: 'era', target: 5, label: 'Era Biotecnológica' }, { metric: 'projects', target: 16, label: '16 projetos científicos' } ] },
  { id: 'sustentavel', name: '🌿 Sustentável', desc: 'Prosperidade sem destruir o planeta.',
    goals: [ { metric: 'environment', target: 75, label: 'Ambiente 75' }, { metric: 'biodiversity', target: 70, label: 'Biodiversidade 70' }, { metric: 'idh', target: 70, label: 'IDH 70' } ] },
  { id: 'expansao', name: '🏙️ Expansão', desc: 'Mais cidades, mais gente, mais território.',
    goals: [ { metric: 'cities', target: 3, label: '3 cidades' }, { metric: 'population', target: 2000, label: '2.000 habitantes' }, { metric: 'buildings', target: 160, label: '160 edifícios no império' } ] },
  { id: 'cultural', name: '🎭 Cultural', desc: 'Arte, patrimônio e identidade como legado.',
    goals: [ { metric: 'culture', target: 60, label: 'Cultura 60' }, { metric: 'tourism', target: 60, label: 'Turismo cultural 60' }, { metric: 'idh', target: 65, label: 'IDH 65' } ] },
  { id: 'desafio_historico', name: '🏺 Desafio histórico', desc: 'Avançar de era mantendo sociedade e planeta saudáveis.',
    goals: [ { metric: 'era', target: 4, label: 'Era da IA' }, { metric: 'idh', target: 75, label: 'IDH 75' }, { metric: 'environment', target: 65, label: 'Ambiente 65 na Era Interplanetária ou além' } ] },
  { id: 'personalizada', name: '🎯 Personalizada', desc: 'Você escolhe dois focos; o legado registra os dois.',
    goals: [ { metric: 'population', target: 1000, label: '1.000 habitantes' }, { metric: 'culture', target: 55, label: 'Cultura 55' }, { metric: 'projects', target: 10, label: '10 projetos científicos' } ] },
];
export const HISTORY_KINDS = {
  fundacao: '🌱 Fundação', construcao: '🏗️ Grandes construções', crise: '⚠️ Crises',
  descoberta: '🔭 Descobertas', guerra_comercial: '⚔️ Guerras comerciais (abstratas)',
  tratado: '📜 Tratados', reforma: '🏛️ Reformas', tecnologia: '🔬 Conquistas tecnológicas',
  era: '🌅 Mudanças de era', diplomacia: '🤝 Diplomacia', mercado: '🌐 Mercado mundial',
  ambiente: '🌿 Meio ambiente', megaprojeto: '🏗️ Megaprojetos', espaco: '🚀 Espaço',
  cultura: '🎭 Cultura', objetivo: '🏆 Objetivos e legado', civilizacao: '👑 Civilização',
  sociedade: '👥 Sociedade',
};

// ---------- Estado persistido (aditivo no save v3) ----------
function neutralDerived() {
  return { satisfactionDelta: 0, productivityMult: 1, taxMult: 1, maintenanceMult: 1,
    demandMult: 1, populationTargetFactor: 1, envDelta: 0, researchMult: 1,
    cultureBonus: 0, tourismMult: 1, tradeMult: 1, buildCostMult: 1, idhBonus: 0, computedAt: 0 };
}
function defaultIdentity(state) {
  return {
    name: `Império de ${state.cityName || BALANCE.defaultCityName}`,
    values: ['trabalho', 'conhecimento'], political: 'republica', econSpec: 'equilibrada',
    tradition: 'festivais', architecture: 'classica', language: 'aurorano',
    currencyName: 'Moeda Imperial',
  };
}
function inferEraFromSave(state) {
  // Quem já construiu o catálogo futurista entra na era correspondente:
  // nada é removido nem bloqueado retroativamente na migração.
  let era = 0;
  const snaps = state.empire && Array.isArray(state.empire.cities) ? state.empire.cities : [];
  const all = [...(state.buildings || []), ...snaps.flatMap((c) => c.buildings || [])];
  for (const b of all) {
    if (ERA_BUILDING_REQ[b.type] !== undefined) era = Math.max(era, ERA_BUILDING_REQ[b.type]);
  }
  if ((state.spaceResources || 0) > 0) era = Math.max(era, 6);
  return era;
}
function seedHistoryFromRealEvents(state, world, now) {
  // Somente eventos reais já registrados no save: fundações, grandes
  // construções existentes (com data de colocação) e acordos ativos.
  const events = [];
  const snaps = state.empire && Array.isArray(state.empire.cities) ? state.empire.cities : [];
  for (const snap of snaps) {
    events.push({ t: snap.foundedAt || state.createdAt || now, kind: 'fundacao',
      title: `Fundação de ${snap.name}`, detail: 'Cidade fundada no seu império.', era: 0 });
    for (const b of snap.buildings || []) {
      const def = BUILDINGS[b.type];
      if (def && (def.cost >= 9000 || def.category === 'Futurista' || def.category === 'Monumentos')) {
        events.push({ t: b.placedAt || snap.foundedAt || now, kind: 'construcao',
          title: `${def.emoji} ${def.name} em ${snap.name}`,
          detail: 'Grande construção registrada no arquivo histórico.', era: world.eraIndex });
      }
    }
  }
  const comps = state.intel && Array.isArray(state.intel.competitors) ? state.intel.competitors : [];
  for (const c of comps) {
    if (c.agreement) {
      events.push({ t: now, kind: 'tratado', title: `Acordo comercial com ${c.name} (simulada)`,
        detail: 'Acordo já ativo antes da Fase 9, incorporado ao arquivo.', era: world.eraIndex });
    }
  }
  if (!events.length) {
    events.push({ t: state.createdAt || now, kind: 'fundacao',
      title: `Fundação de ${state.cityName || BALANCE.defaultCityName}`,
      detail: 'O começo da sua civilização.', era: 0 });
  }
  return events.sort((a, b) => a.t - b.t).slice(-300);
}
export function worldRecordHistory(state, kind, title, detail, now) {
  if (!state.world || typeof state.world !== 'object') return null;
  if (!Array.isArray(state.world.history)) state.world.history = [];
  const entry = { t: now || state.lastTick || 0, kind: HISTORY_KINDS[kind] ? kind : 'civilizacao',
    title: String(title || '').slice(0, 120), detail: String(detail || '').slice(0, 240),
    era: state.world.eraIndex || 0 };
  const last = state.world.history[state.world.history.length - 1];
  if (last && last.kind === entry.kind && last.title === entry.title
      && Math.abs(last.t - entry.t) < 60000) return last; // sem duplicar o mesmo evento
  state.world.history.push(entry);
  if (state.world.history.length > 300) {
    state.world.history = state.world.history.slice(-300);
  }
  return entry;
}
function worldNews(state, text, now) {
  const w = state.world;
  if (!Array.isArray(w.news)) w.news = [];
  w.news.push({ t: now || state.lastTick || 0, text: String(text).slice(0, 200) });
  if (w.news.length > 40) w.news = w.news.slice(-40);
}
const validId = (list, id, fallback) => (list.some((x) => x.id === id) ? id : fallback);

export function ensureWorld(state, now) {
  // Caminho rápido: já normalizado nesta sessão (migração limpa a marca,
  // então save adulterado sempre passa pela normalização completa).
  if (state.world && state.world._v9 === 1 && state.world.identity
      && state.world.diplomacy && state.world.derived) return state.world;
  const clock = now || state.lastTick || 0;
  const fresh = !state.world || typeof state.world !== 'object';
  if (fresh) state.world = {};
  const w = state.world;
  if (fresh) {
    w.eraIndex = inferEraFromSave(state);
    w.eraSince = clock;
    w.identity = defaultIdentity(state);
    w.history = seedHistoryFromRealEvents(state, w, clock);
    w.lastWorldAt = clock;
  }
  w.eraIndex = clampW(Math.floor(numW(w.eraIndex, 0)), 0, WORLD_ERAS.length - 1);
  w.eraSince = numW(w.eraSince, clock);
  w.eraReady = !!w.eraReady;
  w.visualTheme = w.visualTheme === 'classico' ? 'classico' : 'era';
  const identity = { ...defaultIdentity(state), ...(w.identity || {}) };
  identity.name = String(identity.name || '').trim().slice(0, 40) || defaultIdentity(state).name;
  identity.values = (Array.isArray(identity.values) ? identity.values : [])
    .filter((v) => CIV_VALUE_OPTIONS.some((o) => o.id === v)).slice(0, 2);
  if (!identity.values.length) identity.values = ['trabalho', 'conhecimento'];
  identity.political = validId(CIV_POLITICAL, identity.political, 'republica');
  identity.econSpec = validId(CIV_ECON_SPEC, identity.econSpec, 'equilibrada');
  identity.tradition = validId(CIV_TRADITIONS, identity.tradition, 'festivais');
  identity.architecture = validId(CIV_ARCHITECTURES, identity.architecture, 'classica');
  identity.language = validId(CIV_LANGUAGES, identity.language, 'aurorano');
  identity.currencyName = String(identity.currencyName || 'Moeda Imperial').slice(0, 30);
  w.identity = identity;
  w.history = (Array.isArray(w.history) ? w.history : [])
    .filter((h) => h && typeof h.title === 'string' && HISTORY_KINDS[h.kind]);
  if (w.history.length > 300) w.history = w.history.slice(-300);
  w.news = (Array.isArray(w.news) ? w.news : []).slice(-40);
  // Cultura
  w.culture = w.culture && typeof w.culture === 'object' ? w.culture : {};
  w.culture.focus = (Array.isArray(w.culture.focus) ? w.culture.focus : [])
    .filter((f) => CULTURE_FOCI.some((x) => x.id === f)).slice(0, 2);
  w.culture.investments = w.culture.investments && typeof w.culture.investments === 'object'
    ? w.culture.investments : {};
  for (const area of CULTURE_AREAS) {
    w.culture.investments[area.id] = clampW(numW(w.culture.investments[area.id]), 0, 60);
  }
  w.culture.areas = w.culture.areas && typeof w.culture.areas === 'object' ? w.culture.areas : {};
  w.culture.index = clampW(numW(w.culture.index), 0, 100);
  // Ciência
  w.science = w.science && typeof w.science === 'object' ? w.science : {};
  w.science.points = clampW(numW(w.science.points), 0, 100000);
  w.science.totalEarned = clampW(numW(w.science.totalEarned), 0, 10000000);
  w.science.done = (Array.isArray(w.science.done) ? w.science.done : [])
    .filter((id) => RESEARCH_PROJECTS.some((p) => p.id === id));
  w.science.active = w.science.active && RESEARCH_PROJECTS.some((p) => p.id === w.science.active.id)
    && !w.science.done.includes(w.science.active.id)
    ? { id: w.science.active.id, progressHours: clampW(numW(w.science.active.progressHours), 0, 10000),
        startedAt: numW(w.science.active.startedAt, clock) }
    : null;
  // Sociedade / ambiente
  w.social = w.social && typeof w.social === 'object' ? w.social : {};
  w.social.policies = w.social.policies && typeof w.social.policies === 'object' ? w.social.policies : {};
  for (const p of SOCIAL_POLICIES) w.social.policies[p.id] = !!w.social.policies[p.id];
  w.env = w.env && typeof w.env === 'object' ? w.env : {};
  const envDefaults = { climate: 0.4, biodiversity: 72, naturalResources: 80,
    accumulatedPollution: 12, preservation: 45, renewableShare: 18, deforestation: 22,
    water: 74, sustainability: 52, ecosystemRecovery: 30, stance: 'equilibrio' };
  for (const [k, v] of Object.entries(envDefaults)) {
    if (k === 'stance') w.env.stance = validId(ENV_STANCES, w.env.stance, 'equilibrio');
    else if (k === 'climate') w.env.climate = clampW(numW(w.env.climate, v), -0.5, 4);
    else w.env[k] = clampW(numW(w.env[k], v), 0, 100);
  }
  // Diplomacia + civilizações NPC
  w.diplomacy = w.diplomacy && typeof w.diplomacy === 'object' ? w.diplomacy : {};
  w.civs = w.civs && typeof w.civs === 'object' ? w.civs : {};
  const comps = state.intel && Array.isArray(state.intel.competitors) ? state.intel.competitors : [];
  for (const civ of NPC_CIVILIZATIONS) {
    const comp = comps.find((c) => c.id === civ.id);
    const d = w.diplomacy[civ.id] && typeof w.diplomacy[civ.id] === 'object' ? w.diplomacy[civ.id] : {};
    d.relation = clampW(numW(d.relation, (comp ? comp.relation * 5 : 0)
      + valuesAffinity(identity.values, civ.values)), -100, 100);
    d.embassy = !!d.embassy;
    d.treaties = d.treaties && typeof d.treaties === 'object' ? d.treaties : {};
    for (const kind of ['comercial', 'cientifico', 'ambiental']) d.treaties[kind] = !!d.treaties[kind];
    d.alliance = !!d.alliance;
    d.sanctions = !!d.sanctions;
    d.exchange = !!d.exchange;
    d.dispute = d.dispute && typeof d.dispute === 'object' ? d.dispute : null;
    d.lastNegotiationAt = numW(d.lastNegotiationAt);
    w.diplomacy[civ.id] = d;
    const c = w.civs[civ.id] && typeof w.civs[civ.id] === 'object' ? w.civs[civ.id] : {};
    const seed = hashW(`${state.citySeed || state.cityName}|civ|${civ.id}`);
    c.tech = clampW(numW(c.tech, 18 + seed * 22), 0, 100);
    c.culture = clampW(numW(c.culture, 30 + seed * 30), 0, 100);
    c.idh = clampW(numW(c.idh, 42 + seed * 24), 0, 100);
    c.env = clampW(numW(c.env, 45 + seed * 30), 0, 100);
    c.eraIndex = clampW(Math.floor(numW(c.eraIndex, seed > 0.7 ? 1 : 0)), 0, WORLD_ERAS.length - 1);
    c.crisis = c.crisis && typeof c.crisis === 'object' ? c.crisis : null;
    w.civs[civ.id] = c;
  }
  w.civRelations = w.civRelations && typeof w.civRelations === 'object' ? w.civRelations : {};
  for (let i = 0; i < NPC_CIVILIZATIONS.length; i++) {
    for (let j = i + 1; j < NPC_CIVILIZATIONS.length; j++) {
      const a = NPC_CIVILIZATIONS[i]; const b = NPC_CIVILIZATIONS[j];
      const key = `${a.id}|${b.id}`;
      if (typeof w.civRelations[key] !== 'number') {
        w.civRelations[key] = clampW(valuesAffinity(a.values, b.values) * 4
          + (a.bloc === b.bloc ? 18 : -4), -100, 100);
      } else w.civRelations[key] = clampW(w.civRelations[key], -100, 100);
    }
  }
  w.org = w.org && typeof w.org === 'object' ? w.org : {};
  w.org.member = !!w.org.member;
  w.org.lastResolutionAt = numW(w.org.lastResolutionAt);
  w.org.resolutions = (Array.isArray(w.org.resolutions) ? w.org.resolutions : []).slice(-20);
  // Mercado mundial
  w.market = w.market && typeof w.market === 'object' ? w.market : {};
  w.market.prices = w.market.prices && typeof w.market.prices === 'object' ? w.market.prices : {};
  for (const p of Object.values(WORLD_PRODUCTS)) {
    w.market.prices[p.id] = clampW(numW(w.market.prices[p.id], 1), 0.45, 2.4);
  }
  w.market.crisis = w.market.crisis && typeof w.market.crisis === 'object' ? w.market.crisis : null;
  w.market.lastCrisisAt = numW(w.market.lastCrisisAt);
  w.market.tradeVolume = clampW(numW(w.market.tradeVolume), 0, 1e12);
  w.market.exports = clampW(numW(w.market.exports), 0, 1e12);
  w.market.imports = clampW(numW(w.market.imports), 0, 1e12);
  w.market.investments = (Array.isArray(w.market.investments) ? w.market.investments : [])
    .filter((x) => x && typeof x.principal === 'number').slice(-10);
  w.market.bloc = WORLD_BLOCS.some((b) => b.id === w.market.bloc) ? w.market.bloc : null;
  w.market.blocJoinedAt = numW(w.market.blocJoinedAt);
  w.market.lastInvestmentAt = numW(w.market.lastInvestmentAt);
  w.stocks = w.stocks && typeof w.stocks === 'object' ? w.stocks : {};
  for (const k of ['tech', 'alimentos', 'espacial']) {
    w.stocks[k] = clampW(numW(w.stocks[k]), 0, 1000000);
  }
  // Megaprojetos e espaço
  w.mega = w.mega && typeof w.mega === 'object' ? w.mega : {};
  w.mega.projects = w.mega.projects && typeof w.mega.projects === 'object' ? w.mega.projects : {};
  for (const mega of MEGAPROJECTS) {
    const p = w.mega.projects[mega.id];
    if (p && typeof p === 'object') {
      p.stage = clampW(Math.floor(numW(p.stage)), 0, mega.stages.length);
      p.done = !!p.done || p.stage >= mega.stages.length;
      p.stageEndsAt = numW(p.stageEndsAt);
      p.cooperating = NPC_CIVILIZATIONS.some((c) => c.id === p.cooperating) ? p.cooperating : null;
    }
  }
  w.space = w.space && typeof w.space === 'object' ? w.space : {};
  w.space.done = (Array.isArray(w.space.done) ? w.space.done : [])
    .filter((id) => SPACE_STAGES.some((s) => s.id === id));
  w.space.active = w.space.active && SPACE_STAGES.some((s) => s.id === w.space.active.id)
    && !w.space.done.includes(w.space.active.id)
    ? { id: w.space.active.id, endsAt: numW(w.space.active.endsAt, clock) } : null;
  // Modo/objetivos/legado
  w.mode = w.mode && typeof w.mode === 'object' ? w.mode : {};
  w.mode.id = validId(WORLD_MODES, w.mode.id, 'equilibrada');
  w.mode.legacyPoints = clampW(Math.floor(numW(w.mode.legacyPoints)), 0, 100000);
  w.mode.completedGoals = (Array.isArray(w.mode.completedGoals) ? w.mode.completedGoals : []).slice(-60);
  w.mode.customGoals = (Array.isArray(w.mode.customGoals) ? w.mode.customGoals : [])
    .filter((g) => g && typeof g.metric === 'string').slice(0, 2);
  w.derived = { ...neutralDerived(), ...(w.derived || {}) };
  w.lastWorldAt = numW(w.lastWorldAt, clock);
  w._v9 = 1;
  return w;
}
function valuesAffinity(a, b) {
  const shared = (a || []).filter((v) => (b || []).includes(v)).length;
  const opposed = [['natureza', 'trabalho'], ['liberdade', 'tradicao'], ['inovacao', 'tradicao']]
    .filter(([x, y]) => ((a || []).includes(x) && (b || []).includes(y))
      || ((a || []).includes(y) && (b || []).includes(x))).length;
  return shared * 6 - opposed * 4;
}
export function worldEra(state) {
  const idx = state.world ? clampW(state.world.eraIndex || 0, 0, WORLD_ERAS.length - 1) : 0;
  return { index: idx, ...WORLD_ERAS[idx] };
}
export function worldFactors(state, population) {
  if (!state.world || !state.world.derived || (population || 0) < 30) return neutralDerived();
  return state.world.derived;
}
export function worldBuildCostMult(state) {
  if (!state.world || !state.world.derived) return 1;
  return clampW(numW(state.world.derived.buildCostMult, 1), 0.85, 1.1);
}
export function worldBuildingGate(state, type) {
  const reqEra = ERA_BUILDING_REQ[type];
  if (reqEra === undefined) return { ok: true };
  const w = state.world;
  const eraIndex = w ? w.eraIndex || 0 : 0;
  if (eraIndex >= reqEra) return { ok: true };
  const done = w && w.science ? w.science.done || [] : [];
  const project = RESEARCH_PROJECTS.find((p) => p.unlockBuilding === type && done.includes(p.id));
  if (project) return { ok: true, viaProject: project.id };
  // Já existe um igual construído (save antigo): ampliar é permitido.
  const snaps = state.empire && Array.isArray(state.empire.cities) ? state.empire.cities : [];
  const exists = (state.buildings || []).some((b) => b.type === type)
    || snaps.some((c) => (c.buildings || []).some((b) => b.type === type));
  if (exists) return { ok: true, grandfathered: true };
  return { ok: false, reqEra,
    error: `${BUILDINGS[type].name} é da ${WORLD_ERAS[reqEra].name} ${WORLD_ERAS[reqEra].emoji} `
      + `(você está na ${WORLD_ERAS[eraIndex].name}). Avance de era no Painel Global 🌍 `
      + 'ou conclua o projeto científico que o desbloqueia.' };
}

// ---------- Métricas agregadas do império (sob demanda / passo horário) ----------
// Nunca por quadro e nunca habitante a habitante: agrega as até 4 cidades.
export function worldMetrics(state, now) {
  ensureWorld(state, now);
  syncActiveCity(state);
  const snaps = state.empire && Array.isArray(state.empire.cities) && state.empire.cities.length
    ? state.empire.cities : [null];
  let population = 0, housing = 0, jobs = 0, buildings = 0, patrimony = state.coins || 0;
  let satWeighted = 0, envWeighted = 0, needsWeighted = 0, weight = 0;
  let education = 0, health = 0, security = 0, transport = 0, sanitation = 0, leisure = 0;
  let employmentWeighted = 0, pollution = 0, green = 0, processRate = 0, rawRate = 0;
  let commerceBuildings = 0, industrialBuildings = 0, futuristaBuildings = 0;
  let renewable = 0, energyBuildings = 0, maxLevel = 1;
  const byType = {};
  const classPop = { baixa: 0, media: 0, alta: 0 };
  for (const snap of snaps) {
    const temp = snap ? { ...state, ...snap, world: state.world, intel: state.intel,
      empire: state.empire, coins: state.coins, gems: state.gems } : state;
    const st = computeStats(temp, now);
    const pop = st.population;
    population += pop; housing += st.housing; jobs += st.jobs;
    satWeighted += st.satisfaction * Math.max(1, pop);
    envWeighted += st.environmentQuality * Math.max(1, pop);
    needsWeighted += st.needsAvg * Math.max(1, pop);
    employmentWeighted += (1 - st.unemploymentRate) * Math.max(1, pop);
    weight += Math.max(1, pop);
    education = Math.max(education, st.needs.educacao);
    health = Math.max(health, st.needs.saude);
    security = Math.max(security, st.needs.seguranca);
    transport = Math.max(transport, st.needs.transporte);
    sanitation = Math.max(sanitation, st.serviceCoverage.saneamento || 0);
    leisure = Math.max(leisure, st.needs.lazer);
    pollution += st.pollution; green += st.green;
    processRate += st.processRate; rawRate += st.rawRate;
    maxLevel = Math.max(maxLevel, st.cityLevel);
    for (const k of Object.keys(classPop)) classPop[k] += st.populationByClass[k] || 0;
    const list = snap ? snap.buildings || [] : state.buildings || [];
    buildings += list.length;
    for (const b of list) {
      const def = BUILDINGS[b.type];
      if (!def) continue;
      patrimony += b.invested || 0;
      if (b.readyAt > now) continue;
      byType[b.type] = (byType[b.type] || 0) + (0.7 + 0.3 * (b.level || 1));
      if (def.category === 'Comercial') commerceBuildings++;
      if (def.category === 'Industrial') industrialBuildings++;
      if (def.category === 'Futurista') futuristaBuildings++;
      if (def.energy) { energyBuildings++; if (['usina_solar', 'usina_fusao'].includes(b.type)) renewable++; }
    }
  }
  const w = state.world;
  // Cultura por área: prédios reais + investimento acumulado (com teto).
  const areas = {};
  for (const area of CULTURE_AREAS) {
    const score = area.buildings.reduce((sum, type) => sum + (byType[type] || 0) * 14, 0)
      + (w.culture.investments[area.id] || 0);
    areas[area.id] = Math.round(clampW(100 * (1 - Math.exp(-score / 55)), 0, 100));
  }
  const focusCulture = w.culture.focus.reduce((sum, id) => {
    const f = CULTURE_FOCI.find((x) => x.id === id);
    return sum + (f && f.culture ? f.culture : 0);
  }, 0);
  const cultureIndex = Math.round(clampW(
    Object.values(areas).reduce((a, v) => a + v, 0) / CULTURE_AREAS.length
    + focusCulture + (w.derived.cultureBonus || 0), 0, 100));
  const tourism = Math.round(clampW(areas.turismo_cultural * 0.7 + areas.patrimonio * 0.2
    + areas.gastronomia * 0.1, 0, 100));
  if (population < 10) { // sem moradores, cobertura não é conquista
    education = Math.min(education, 25); health = Math.min(health, 25);
    security = Math.min(security, 25); transport = Math.min(transport, 25);
    sanitation = Math.min(sanitation, 25); leisure = Math.min(leisure, 25);
  }
  const satisfaction = weight ? Math.round(satWeighted / weight) : 50;
  const environment = weight ? Math.round(envWeighted / weight) : 70;
  const needsAvg = weight ? needsWeighted / weight : 50;
  const employment = weight ? Math.round((employmentWeighted / weight) * 100) : 0;
  // IDH composto: 10 componentes com fonte real (0–100 cada).
  const classTotal = Math.max(1, classPop.baixa + classPop.media + classPop.alta);
  const inequality = population < 30 ? 55 : Math.round(clampW(
    100 - Math.abs(classPop.baixa / classTotal - 0.45) * 90
    - Math.abs(classPop.alta / classTotal - 0.15) * 70
    + (w.social.policies.renda_minima ? 8 : 0)
    + (w.social.policies.habitacao_social ? 5 : 0), 5, 100));
  const idhComponents = {
    educacao: Math.round(education), saude: Math.round(health),
    igualdade: inequality,
    mobilidadeSocial: Math.round(clampW(education * 0.45 + employment * 0.35 + transport * 0.2, 0, 100)),
    qualidadeVida: Math.round(clampW(satisfaction * 0.6 + needsAvg * 0.4, 0, 100)),
    seguranca: Math.round(security),
    habitacao: housing === 0 ? 20 : Math.round(clampW((housing / Math.max(1, population)) * 85, 0, 100)),
    cultura: cultureIndex, emprego: employment,
    expectativaVida: Math.round(clampW(health * 0.5 + environment * 0.3 + sanitation * 0.2, 0, 100)),
  };
  const idhRaw = Object.values(idhComponents).reduce((a, v) => a + v, 0)
    / Object.keys(idhComponents).length;
  const idh = Math.round(clampW(idhRaw + (w.derived.idhBonus || 0) * (100 - idhRaw) / 100, 0, 100));
  const researchRate = ((byType.escola || 0) * 0.4 + (byType.universidade || 0) * 2.5
    + (byType.centro_ia || 0) * 4 + (byType.laboratorio_bio || 0) * 3
    + (byType.torre_telecom || 0) * 1 + population / 2000)
    * (w.derived.researchMult || 1);
  return {
    population, housing, jobs, buildings, cities: snaps.length, patrimony: Math.round(patrimony),
    satisfaction, environment, needsAvg: Math.round(needsAvg), employment, maxLevel,
    education: Math.round(education), health: Math.round(health), security: Math.round(security),
    transport: Math.round(transport), sanitation: Math.round(sanitation), leisure: Math.round(leisure),
    pollution: Math.round(pollution), green: Math.round(green),
    processRate: roundW(processRate), rawRate: roundW(rawRate),
    commerceBuildings, industrialBuildings, futuristaBuildings,
    renewableShare: energyBuildings ? Math.round((renewable / energyBuildings) * 100) : 0,
    byType, classPop, cultureAreas: areas, culture: cultureIndex, tourism,
    idh, idhComponents, researchRatePerHour: roundW(researchRate),
    projects: w.science.done.length,
    megaprojects: MEGAPROJECTS.filter((m) => w.mega.projects[m.id] && w.mega.projects[m.id].done).length,
    spaceStages: w.space.done.length,
    spaceResources: (state.spaceResources || 0) + Math.floor(w.stocks.espacial),
    tradeVolume: Math.round(w.market.tradeVolume),
    biodiversity: Math.round(w.env.biodiversity),
    era: w.eraIndex,
  };
}
function identityFx(identity) {
  const fx = { satisfaction: 0, productivity: 0, tax: 0, maintenance: 0, env: 0,
    research: 0, culture: 0, trade: 0, idh: 0, tourism: 0 };
  const add = (patch) => { for (const [k, v] of Object.entries(patch)) fx[k] = (fx[k] || 0) + v; };
  for (const v of identity.values) {
    if (v === 'trabalho') add({ productivity: 0.01, culture: -1 });
    if (v === 'liberdade') add({ satisfaction: 1, tax: -0.01 });
    if (v === 'natureza') add({ env: 2, productivity: -0.01 });
    if (v === 'inovacao') add({ research: 0.04, satisfaction: -1 });
    if (v === 'tradicao') add({ culture: 3, research: -0.02 });
    if (v === 'comercio') add({ trade: 0.02, env: -1 });
    if (v === 'igualdade') add({ idh: 2, tax: -0.01 });
    if (v === 'conhecimento') add({ research: 0.03, culture: 1 });
  }
  if (identity.political === 'republica') add({ satisfaction: 1, tax: -0.01 });
  if (identity.political === 'monarquia_constitucional') add({ culture: 1, research: -0.02, satisfaction: 1 });
  if (identity.political === 'federacao') add({ trade: 0.02, maintenance: 0.01 });
  if (identity.political === 'tecnocracia') add({ research: 0.05, satisfaction: -2 });
  if (identity.political === 'democracia_participativa') add({ idh: 2, satisfaction: 1, productivity: -0.01 });
  if (identity.political === 'conselho_cidades') add({ culture: 2, tax: -0.01 });
  if (identity.econSpec === 'industrial') add({ productivity: 0.02, env: -2 });
  if (identity.econSpec === 'comercial') add({ trade: 0.03, maintenance: 0.01 });
  if (identity.econSpec === 'agricola') add({ env: 2, research: -0.02 });
  if (identity.econSpec === 'tecnologica') add({ research: 0.05, satisfaction: -1 });
  if (identity.econSpec === 'cultural') add({ culture: 2, tourism: 0.04, productivity: -0.01 });
  if (identity.econSpec === 'verde') add({ env: 3, productivity: -0.01 });
  if (identity.econSpec === 'servicos') add({ idh: 2, tax: -0.01 });
  if (identity.tradition === 'festivais') add({ culture: 2, maintenance: 0.01 });
  if (identity.tradition === 'feiras') add({ trade: 0.02, culture: 1 });
  if (identity.tradition === 'bibliotecas') add({ research: 0.02, culture: 1 });
  if (identity.tradition === 'esporte') add({ satisfaction: 1, idh: 1 });
  if (identity.tradition === 'culinaria') add({ tourism: 0.02, satisfaction: 1 });
  if (identity.tradition === 'mutirao') add({ maintenance: -0.01, satisfaction: 1 });
  if (identity.architecture === 'classica') add({ culture: 1 });
  if (identity.architecture === 'colonial') add({ tourism: 0.01 });
  if (identity.architecture === 'moderna') add({ productivity: 0.01 });
  if (identity.architecture === 'verde') add({ env: 2 });
  if (identity.architecture === 'futurista') add({ research: 0.02 });
  if (identity.architecture === 'vernacular') add({ maintenance: -0.01 });
  return fx;
}
// Recalcula os fatores limitados aplicados em computeStats. Chamado no passo
// horário e nas ações do jogador — nunca por quadro.
export function refreshWorldDerived(state, now, knownMetrics) {
  const w = ensureWorld(state, now);
  const fx = identityFx(w.identity);
  const addFx = (patch) => {
    if (!patch) return;
    for (const [k, v] of Object.entries(patch)) fx[k] = (fx[k] || 0) + v;
  };
  for (const id of w.culture.focus) {
    const f = CULTURE_FOCI.find((x) => x.id === id);
    if (f) addFx({ satisfaction: f.satisfaction, tourism: f.tourism,
      maintenance: f.maintenance, research: f.research, env: f.env });
  }
  for (const policy of SOCIAL_POLICIES) {
    if (w.social.policies[policy.id]) addFx(policy.fx);
  }
  if (w.env.stance === 'preservacao') addFx({ env: 3, productivity: -0.01, maintenance: 0.01 });
  if (w.env.stance === 'exploracao') addFx({ productivity: 0.02, env: -3 });
  for (const id of w.science.done) {
    const p = RESEARCH_PROJECTS.find((x) => x.id === id);
    if (p) addFx(p.fx);
  }
  for (const mega of MEGAPROJECTS) {
    if (w.mega.projects[mega.id] && w.mega.projects[mega.id].done) addFx(mega.fx);
  }
  for (const id of w.space.done) {
    const s = SPACE_STAGES.find((x) => x.id === id);
    if (s) addFx(s.fx);
  }
  // Fase 13: benefícios orbitais/coloniais limitados (cache calculado em
  // space.js; lido aqui sem import p/ não criar ciclo novo).
  // Fase 16: consequências ambientais limitadas (cache de ecosystems.js;
  // lido aqui sem import p/ não criar ciclo novo — padrão da Fase 13).
  const ecoFx = state.ecosystems && state.ecosystems.derivedCache;
  if (ecoFx && typeof ecoFx === 'object') {
    addFx({ satisfaction: clampW(numW(ecoFx.satisfaction), -3, 3),
      env: clampW(numW(ecoFx.env), -3, 4),
      productivity: clampW(numW(ecoFx.productivity), -0.03, 0.03),
      maintenance: clampW(numW(ecoFx.maintenance), -0.02, 0.04),
      tourism: clampW(numW(ecoFx.demand), -0.03, 0.05) });
  }
  // Fase 17: desenvolvimento humano limitado (cache de human.js; lido
  // aqui sem import p/ não criar ciclo novo — padrão das Fases 13/16).
  const humanFx = state.human && state.human.derivedCache;
  if (humanFx && typeof humanFx === 'object') {
    addFx({ satisfaction: clampW(numW(humanFx.satisfaction), -3, 3),
      productivity: clampW(numW(humanFx.productivity), -0.03, 0.04),
      research: clampW(numW(humanFx.research), 0, 0.05),
      tourism: clampW(numW(humanFx.tourism), -0.02, 0.04),
      idh: clampW(numW(humanFx.idh), -2, 4),
      trade: clampW(numW(humanFx.demand), -0.02, 0.04) });
  }
  // Fase 18: tecnologias do futuro limitadas (cache de future.js; lido
  // aqui sem import p/ não criar ciclo novo — padrão das Fases 13/16/17).
  const futureFx = state.future && state.future.derivedCache;
  if (futureFx && typeof futureFx === 'object') {
    addFx({ satisfaction: clampW(numW(futureFx.satisfaction), -2.5, 3),
      productivity: clampW(numW(futureFx.productivity), -0.02, 0.05),
      research: clampW(numW(futureFx.research), 0, 0.05),
      maintenance: clampW(numW(futureFx.maintenance), -0.03, 0.02),
      trade: clampW(numW(futureFx.trade), -0.01, 0.04),
      env: clampW(numW(futureFx.env), -2, 4),
      idh: clampW(numW(futureFx.idh), -2, 4),
      tourism: clampW(numW(futureFx.tourism), -0.01, 0.03) });
  }
  const spaceFx = state.space && state.space.derivedCache;
  if (spaceFx && typeof spaceFx === 'object') {
    addFx({ trade: clampW(numW(spaceFx.trade), 0, 0.07),
      research: clampW(numW(spaceFx.research), 0, 0.08),
      satisfaction: clampW(numW(spaceFx.satisfaction), 0, 3),
      env: clampW(numW(spaceFx.env), 0, 3) });
  }
  // Diplomacia: tratados/bloco/organização com efeitos pequenos e tetos.
  let tradeTreaties = 0, scienceTreaties = 0, envTreaties = 0, alliances = 0, exchanges = 0;
  for (const civ of NPC_CIVILIZATIONS) {
    const d = w.diplomacy[civ.id];
    if (d.treaties.comercial && !d.sanctions) tradeTreaties++;
    if (d.treaties.cientifico) scienceTreaties++;
    if (d.treaties.ambiental) envTreaties++;
    if (d.alliance) alliances++;
    if (d.exchange) exchanges++;
  }
  addFx({ trade: Math.min(0.08, tradeTreaties * 0.015 + alliances * 0.01),
    research: Math.min(0.06, scienceTreaties * 0.015),
    env: Math.min(4, envTreaties * 1), culture: Math.min(4, exchanges * 1) });
  const bloc = WORLD_BLOCS.find((b) => b.id === w.market.bloc);
  if (bloc) addFx({ trade: bloc.trade, research: bloc.research, env: bloc.env });
  if (w.org.member) addFx({ trade: 0.01, env: 1, idh: 1 });
  if (w.market.crisis) addFx(w.market.crisis.fx || {});
  const metrics = knownMetrics || null;
  const cultureIndex = metrics ? metrics.culture : w.culture.index;
  const idh = metrics ? metrics.idh : 50;
  const foodSecurity = clampW(w.stocks.alimentos / 400, 0, 1);
  w.derived = {
    satisfactionDelta: clampW(Math.round((fx.satisfaction || 0)
      + clampW((cultureIndex - 45) / 18, -2, 3)
      + clampW((idh - 55) / 22, -2, 2) + (foodSecurity > 0.5 ? 1 : 0)), -6, 8),
    productivityMult: roundW(clampW(1 + (fx.productivity || 0), 0.92, 1.12)),
    taxMult: roundW(clampW(1 + (fx.tax || 0), 0.9, 1.1)),
    maintenanceMult: roundW(clampW(1 + (fx.maintenance || 0), 0.85, 1.15)),
    demandMult: roundW(clampW(1 + (fx.trade || 0) * 0.6 + (fx.tourism || 0), 0.9, 1.15)),
    populationTargetFactor: roundW(clampW(1 + clampW((idh - 55) / 900, -0.04, 0.05)
      + clampW((cultureIndex - 45) / 1500, -0.02, 0.03), 0.95, 1.06)),
    envDelta: clampW(Math.round(fx.env || 0), -6, 8),
    researchMult: roundW(clampW(1 + (fx.research || 0), 0.85, 1.35)),
    cultureBonus: clampW(Math.round(fx.culture || 0), -4, 10),
    tourismMult: roundW(clampW(1 + (fx.tourism || 0), 0.9, 1.2)),
    tradeMult: roundW(clampW(1 + (fx.trade || 0), 0.88, 1.18)),
    buildCostMult: roundW(clampW(1 + (fx.buildCost || 0), 0.85, 1.1)),
    idhBonus: clampW(Math.round(fx.idh || 0), -4, 12),
    computedAt: now || state.lastTick || 0,
  };
  if (metrics) {
    w.culture.areas = metrics.cultureAreas;
    w.culture.index = metrics.culture;
  }
  return w.derived;
}
// ---------- Eras: condições e transição ----------
const ERA_REQ_LABELS = {
  population: '👥 População do império', buildings: '🏗️ Edifícios no império',
  satisfaction: '😊 Satisfação média', education: '🎓 Cobertura de educação',
  projects: '🔬 Projetos científicos concluídos', idh: '📈 IDH composto',
  commerceBuildings: '🛍️ Edifícios comerciais', employment: '💼 Emprego',
  industrialBuildings: '🏭 Edifícios industriais', culture: '🎭 Índice de cultura',
  health: '🏥 Cobertura de saúde', environment: '🌿 Qualidade ambiental',
  patrimony: '💰 Patrimônio do império', spaceStages: '🚀 Etapas espaciais concluídas',
  megaprojects: '🏗️ Megaprojetos concluídos',
};
export function eraConditions(state, now, knownMetrics) {
  const w = ensureWorld(state, now);
  const next = WORLD_ERAS[w.eraIndex + 1] || null;
  if (!next) return { current: worldEra(state), next: null, conditions: [], ready: false };
  const metrics = knownMetrics || worldMetrics(state, now);
  const conditions = Object.entries(next.req).map(([key, target]) => ({
    key, label: ERA_REQ_LABELS[key] || key, current: Math.floor(metrics[key] || 0),
    target, ok: (metrics[key] || 0) >= target,
  }));
  return { current: worldEra(state), next: { index: w.eraIndex + 1, ...next },
    conditions, ready: conditions.every((c) => c.ok), metrics };
}
export function advanceEra(state, now) {
  const w = ensureWorld(state, now);
  const check = eraConditions(state, now);
  if (!check.next) return { ok: false, error: 'Sua civilização já está na era final.' };
  if (!check.ready) {
    const missing = check.conditions.filter((c) => !c.ok)
      .map((c) => `${c.label}: ${c.current}/${c.target}`).join(' · ');
    return { ok: false, error: `Ainda faltam condições para a ${check.next.name}: ${missing}. `
      + 'Era não avança só com o tempo — precisa de economia, ciência, sociedade e tecnologia juntas.' };
  }
  w.eraIndex++;
  w.eraSince = now;
  w.eraReady = false;
  const era = WORLD_ERAS[w.eraIndex];
  worldRecordHistory(state, 'era', `🌅 ${w.identity.name} entrou na ${era.name}`,
    `Cerimônia de transição de era. Desbloqueios: ${era.unlocks}`, now);
  addLedger(state, 'era', `Nova era: ${era.name} ${era.emoji}`, 0, 0, now);
  refreshWorldDerived(state, now, check.metrics);
  return { ok: true, era: { index: w.eraIndex, ...era } };
}

// ---------- Ações do jogador: identidade, cultura, ciência, sociedade ----------
export function setCivilizationIdentity(state, patch, now) {
  const w = ensureWorld(state, now);
  const before = { ...w.identity };
  const next = { ...w.identity, ...(patch || {}) };
  w.identity = next;
  delete w._v9;
  ensureWorld(state, now); // normaliza/valida as escolhas
  const changed = JSON.stringify(before) !== JSON.stringify(w.identity);
  if (changed) {
    worldRecordHistory(state, 'civilizacao',
      `👑 Identidade de ${w.identity.name} reformulada`,
      `Valores: ${w.identity.values.join(', ')} · estrutura política e especialização atualizadas pelo jogador.`, now);
    refreshWorldDerived(state, now);
  }
  return { ok: true, identity: { ...w.identity }, changed };
}
export function setCultureFocus(state, focusIds, now) {
  const w = ensureWorld(state, now);
  const clean = (Array.isArray(focusIds) ? focusIds : [])
    .filter((id) => CULTURE_FOCI.some((f) => f.id === id)).slice(0, 2);
  w.culture.focus = clean;
  worldRecordHistory(state, 'cultura', '🎭 Focos culturais definidos',
    clean.length ? clean.map((id) => CULTURE_FOCI.find((f) => f.id === id).name).join(' + ')
      : 'Sem foco cultural no momento.', now);
  refreshWorldDerived(state, now);
  return { ok: true, focus: clean };
}
export function investCulture(state, areaId, coins, now) {
  const w = ensureWorld(state, now);
  const area = CULTURE_AREAS.find((a) => a.id === areaId);
  if (!area) return { ok: false, error: 'Área cultural desconhecida.' };
  const amount = clampW(Math.floor(numW(coins)), 0, 100000);
  if (amount < 200) return { ok: false, error: 'Investimento cultural mínimo: 🪙 200.' };
  if (state.coins < amount) return { ok: false, error: 'Moedas insuficientes.' };
  state.coins -= amount;
  const gain = Math.min(12, amount / 400);
  w.culture.investments[areaId] = clampW((w.culture.investments[areaId] || 0) + gain, 0, 60);
  addLedger(state, 'culture', `Investimento cultural: ${area.name}`, -amount, 0, now);
  worldRecordHistory(state, 'cultura', `🎭 Investimento em ${area.name}`,
    `🪙 ${amount} aplicados; o efeito dura e decai aos poucos se não houver prédios da área.`, now);
  refreshWorldDerived(state, now, worldMetrics(state, now));
  return { ok: true, area: areaId, amount, stock: roundW(w.culture.investments[areaId]) };
}
export function startResearch(state, projectId, now) {
  const w = ensureWorld(state, now);
  const project = RESEARCH_PROJECTS.find((p) => p.id === projectId);
  if (!project) return { ok: false, error: 'Projeto científico desconhecido.' };
  if (w.science.done.includes(projectId)) return { ok: false, error: 'Projeto já concluído.' };
  if (w.science.active) {
    return { ok: false, error: `Já há um projeto em andamento: ${RESEARCH_PROJECTS.find((p) => p.id === w.science.active.id).name}.` };
  }
  if (w.eraIndex < project.era) {
    return { ok: false, error: `${project.name} exige a ${WORLD_ERAS[project.era].name} ${WORLD_ERAS[project.era].emoji}.` };
  }
  if (project.requires && !w.science.done.includes(project.requires)) {
    return { ok: false, error: `Requer antes: ${RESEARCH_PROJECTS.find((p) => p.id === project.requires).name}.` };
  }
  if (w.science.points < project.points) {
    return { ok: false, error: `Pontos de pesquisa insuficientes: ${Math.floor(w.science.points)}/${project.points}. `
      + 'Escolas, universidade e laboratórios geram pontos com o tempo de jogo.' };
  }
  if (state.coins < project.coins) return { ok: false, error: 'Moedas insuficientes para o projeto.' };
  w.science.points -= project.points;
  state.coins -= project.coins;
  w.science.active = { id: projectId, progressHours: 0, startedAt: now };
  addLedger(state, 'science', `Projeto científico iniciado: ${project.name}`, -project.coins, 0, now);
  worldRecordHistory(state, 'tecnologia', `🔬 Projeto iniciado: ${project.name}`,
    `${project.effect} Tempo estimado: ${project.hours}h de jogo.`, now);
  return { ok: true, project };
}
export function setSocialPolicy(state, policyId, enabled, now) {
  const w = ensureWorld(state, now);
  const policy = SOCIAL_POLICIES.find((p) => p.id === policyId);
  if (!policy) return { ok: false, error: 'Política social desconhecida.' };
  if (enabled) {
    if (w.eraIndex < policy.era) {
      return { ok: false, error: `${policy.name} exige a ${WORLD_ERAS[policy.era].name}.` };
    }
    if (policy.project && !w.science.done.includes(policy.project)
        && w.eraIndex < (policy.projectAltEra ?? 99)) {
      return { ok: false, error: `${policy.name} requer o projeto `
        + `${RESEARCH_PROJECTS.find((p) => p.id === policy.project).name} ou a ${WORLD_ERAS[policy.projectAltEra].name}.` };
    }
  }
  w.social.policies[policyId] = !!enabled;
  worldRecordHistory(state, 'reforma',
    `🏛️ ${policy.name} ${enabled ? 'adotada' : 'revogada'}`,
    policy.desc, now);
  refreshWorldDerived(state, now);
  return { ok: true, policy: policyId, enabled: !!enabled };
}
export function setEnvStance(state, stanceId, now) {
  const w = ensureWorld(state, now);
  if (!ENV_STANCES.some((s) => s.id === stanceId)) return { ok: false, error: 'Postura ambiental inválida.' };
  w.env.stance = stanceId;
  worldRecordHistory(state, 'ambiente', `🌿 Postura ambiental: ${ENV_STANCES.find((s) => s.id === stanceId).name}`,
    ENV_STANCES.find((s) => s.id === stanceId).desc, now);
  refreshWorldDerived(state, now);
  return { ok: true, stance: stanceId };
}
export function investEnvironment(state, actionId, now) {
  const w = ensureWorld(state, now);
  const actions = {
    reflorestar: { name: '🌳 Reflorestamento', coins: 3000,
      apply: () => { w.env.deforestation = clampW(w.env.deforestation - 6, 0, 100);
        w.env.biodiversity = clampW(w.env.biodiversity + 3, 0, 100);
        w.env.preservation = clampW(w.env.preservation + 4, 0, 100); } },
    limpar_rios: { name: '💧 Limpeza de rios e água', coins: 2500,
      apply: () => { w.env.water = clampW(w.env.water + 6, 0, 100);
        w.env.accumulatedPollution = clampW(w.env.accumulatedPollution - 3, 0, 100); } },
    energia_limpa: { name: '☀️ Transição para renováveis', coins: 5000,
      apply: () => { w.env.renewableShare = clampW(w.env.renewableShare + 6, 0, 100);
        w.env.climate = clampW(w.env.climate - 0.05, -0.5, 4); } },
    recuperar_ecossistema: { name: '🦋 Recuperação de ecossistemas', coins: 6000,
      apply: () => { w.env.ecosystemRecovery = clampW(w.env.ecosystemRecovery + 8, 0, 100);
        w.env.biodiversity = clampW(w.env.biodiversity + 4, 0, 100); } },
  };
  const action = actions[actionId];
  if (!action) return { ok: false, error: 'Ação ambiental desconhecida.' };
  if (state.coins < action.coins) return { ok: false, error: 'Moedas insuficientes.' };
  state.coins -= action.coins;
  action.apply();
  addLedger(state, 'environment', action.name, -action.coins, 0, now);
  worldRecordHistory(state, 'ambiente', action.name,
    'Investimento ambiental com efeito de longo prazo compartilhado com as civilizações simuladas.', now);
  refreshWorldDerived(state, now);
  return { ok: true, action: actionId, cost: action.coins };
}
export function setWorldMode(state, modeId, customGoals, now) {
  const w = ensureWorld(state, now);
  if (!WORLD_MODES.some((m) => m.id === modeId)) return { ok: false, error: 'Modo desconhecido.' };
  w.mode.id = modeId;
  if (Array.isArray(customGoals)) {
    const allowed = ['population', 'culture', 'projects', 'idh', 'environment', 'patrimony', 'era'];
    w.mode.customGoals = customGoals.filter((g) => g && allowed.includes(g.metric))
      .slice(0, 2).map((g) => ({ metric: g.metric,
        target: clampW(Math.floor(numW(g.target, 1)), 1, 1000000),
        label: String(g.label || `${g.metric} ${g.target}`).slice(0, 60) }));
  }
  worldRecordHistory(state, 'objetivo',
    `🎯 Modo de simulação: ${WORLD_MODES.find((m) => m.id === modeId).name}`,
    'Trocar de modo não apaga progresso nem legado.', now);
  return { ok: true, mode: modeId };
}
export function setWorldVisualTheme(state, themeId, now) {
  const w = ensureWorld(state, now);
  if (!['era', 'classico'].includes(themeId)) return { ok: false, error: 'Tema visual inválido.' };
  w.visualTheme = themeId;
  return { ok: true, visualTheme: themeId };
}
export function worldModeGoals(state, now, knownMetrics) {
  const w = ensureWorld(state, now);
  const mode = WORLD_MODES.find((m) => m.id === w.mode.id) || WORLD_MODES[0];
  const metrics = knownMetrics || worldMetrics(state, now);
  const goals = (mode.id === 'personalizada' && w.mode.customGoals.length
    ? w.mode.customGoals : mode.goals).map((goal) => {
    const current = Math.floor(metrics[goal.metric] || 0);
    const key = `${mode.id}:${goal.metric}:${goal.target}`;
    return { ...goal, current, done: current >= goal.target,
      recorded: w.mode.completedGoals.includes(key), key };
  });
  return { mode, goals, legacyPoints: w.mode.legacyPoints, metrics };
}
function checkModeGoals(state, now, metrics) {
  const w = state.world;
  const { mode, goals } = worldModeGoals(state, now, metrics);
  const lines = [];
  for (const goal of goals) {
    if (goal.done && !goal.recorded) {
      w.mode.completedGoals.push(goal.key);
      w.mode.legacyPoints += 10;
      worldRecordHistory(state, 'objetivo', `🏆 Objetivo alcançado: ${goal.label}`,
        `Modo ${mode.name}: +10 pontos de legado (total ${w.mode.legacyPoints}). Progresso preservado.`, now);
      lines.push(`🏆 Objetivo do modo ${mode.name} alcançado: ${goal.label} (+10 de legado).`);
    }
  }
  return lines;
}

// ---------- Diplomacia global (civilizações simuladas) ----------
export function civRelationLabel(relation) {
  if (relation >= 70) return '💚 Aliada natural';
  if (relation >= 40) return '🙂 Amigável';
  if (relation >= 10) return '🤝 Cordial';
  if (relation > -10) return '😐 Neutra';
  if (relation > -40) return '😒 Tensa';
  if (relation > -70) return '⚔️ Guerra comercial (abstrata)';
  return '🚫 Hostil (só no comércio; nenhuma cidade é atacada)';
}
function civById(civId) { return NPC_CIVILIZATIONS.find((c) => c.id === civId) || null; }
function competitorOf(state, civId) {
  return state.intel && Array.isArray(state.intel.competitors)
    ? state.intel.competitors.find((c) => c.id === civId) : null;
}
export function openEmbassy(state, civId, now) {
  const w = ensureWorld(state, now);
  const civ = civById(civId);
  if (!civ) return { ok: false, error: 'Civilização simulada desconhecida.' };
  if (w.eraIndex < 1) return { ok: false, error: 'Embaixadas abrem na Era Moderna 🏙️.' };
  const d = w.diplomacy[civId];
  if (d.embassy) return { ok: false, error: 'Embaixada já aberta nesta civilização simulada.' };
  const cost = 2500;
  if (state.coins < cost) return { ok: false, error: `Embaixada custa 🪙 ${cost}.` };
  state.coins -= cost;
  d.embassy = true;
  d.relation = clampW(d.relation + 8, -100, 100);
  addLedger(state, 'diplomacy', `Embaixada em ${civ.name} (simulada)`, -cost, 0, now);
  worldRecordHistory(state, 'diplomacia', `🏛️ Embaixada aberta: ${civ.name} (simulada)`,
    'Canal diplomático permanente; relações tendem a melhorar com o tempo.', now);
  refreshWorldDerived(state, now);
  return { ok: true, cost, relation: d.relation };
}
const TREATY_RULES = {
  comercial: { name: '📜 Tratado comercial', minRelation: 15, cost: 1500, era: 1,
    desc: 'Comércio externo mais barato e demanda maior.' },
  cientifico: { name: '🔬 Tratado científico', minRelation: 25, cost: 2000, era: 2,
    desc: 'Pesquisa conjunta: pontos de pesquisa mais rápidos.' },
  ambiental: { name: '🌿 Tratado ambiental', minRelation: 20, cost: 1200, era: 1,
    desc: 'Preservação compartilhada melhora o ambiente global.' },
};
export function negotiateTreaty(state, civId, kind, offerCoins, now) {
  const w = ensureWorld(state, now);
  const civ = civById(civId);
  const rule = TREATY_RULES[kind];
  if (!civ || !rule) return { ok: false, error: 'Tratado ou civilização desconhecidos.' };
  const d = w.diplomacy[civId];
  if (d.treaties[kind]) return { ok: false, error: 'Tratado já ativo.' };
  if (d.sanctions) return { ok: false, error: 'Levante as sanções antes de negociar.' };
  if (w.eraIndex < rule.era) {
    return { ok: false, error: `${rule.name} exige a ${WORLD_ERAS[rule.era].name}.` };
  }
  if (!d.embassy && kind !== 'comercial') {
    return { ok: false, error: 'Abra uma embaixada antes deste tratado.' };
  }
  const offer = clampW(Math.floor(numW(offerCoins)), 0, 100000);
  const totalCost = rule.cost + offer;
  if (state.coins < totalCost) return { ok: false, error: `Negociação custa 🪙 ${totalCost} (base + oferta).` };
  // Negociação por regras transparentes: relação + afinidade de valores +
  // oferta pesam; sem sorteio escondido.
  const affinity = valuesAffinity(w.identity.values, civ.values);
  const score = d.relation + affinity + Math.min(25, offer / 200);
  d.lastNegotiationAt = now;
  if (score < rule.minRelation) {
    d.relation = clampW(d.relation - 2, -100, 100);
    return { ok: false, rejected: true, score: Math.round(score), needed: rule.minRelation,
      error: `${civ.name} (simulada) recusou por enquanto (pontuação ${Math.round(score)}/${rule.minRelation}: `
        + 'relação + afinidade de valores + oferta). Melhore a relação comerciando ou com intercâmbio.' };
  }
  state.coins -= totalCost;
  d.treaties[kind] = true;
  d.relation = clampW(d.relation + 10, -100, 100);
  if (kind === 'comercial') {
    const comp = competitorOf(state, civId);
    if (comp) { comp.agreement = true; comp.relation = clampW(comp.relation + 2, -10, 20); }
  }
  addLedger(state, 'diplomacy', `${rule.name} com ${civ.name} (simulada)`, -totalCost, 0, now);
  worldRecordHistory(state, 'tratado', `${rule.name}: ${civ.name} (simulada)`,
    `${rule.desc} Negociação por regras (pontuação ${Math.round(score)}).`, now);
  refreshWorldDerived(state, now);
  return { ok: true, cost: totalCost, relation: d.relation, score: Math.round(score) };
}
export function proposeAlliance(state, civId, now) {
  const w = ensureWorld(state, now);
  const civ = civById(civId);
  if (!civ) return { ok: false, error: 'Civilização simulada desconhecida.' };
  const d = w.diplomacy[civId];
  if (d.alliance) return { ok: false, error: 'Aliança já ativa.' };
  if (!d.embassy) return { ok: false, error: 'Aliança exige embaixada aberta.' };
  if (d.relation < 60) {
    return { ok: false, error: `Aliança exige relação ≥ 60 (atual ${Math.round(d.relation)}).` };
  }
  d.alliance = true;
  d.relation = clampW(d.relation + 5, -100, 100);
  worldRecordHistory(state, 'diplomacia', `🤝 Aliança com ${civ.name} (simulada)`,
    'Cooperação comercial, científica e em megaprojetos. Nenhuma guerra destrutiva existe neste jogo.', now);
  refreshWorldDerived(state, now);
  return { ok: true, relation: d.relation };
}
export function setSanctions(state, civId, enabled, now) {
  const w = ensureWorld(state, now);
  const civ = civById(civId);
  if (!civ) return { ok: false, error: 'Civilização simulada desconhecida.' };
  const d = w.diplomacy[civId];
  d.sanctions = !!enabled;
  if (enabled) {
    d.relation = clampW(d.relation - 15, -100, 100);
    worldRecordHistory(state, 'guerra_comercial',
      `🚫 Sanções comerciais contra ${civ.name} (simulada)`,
      'Guerra comercial abstrata: o comércio com ela para; nenhuma cidade é destruída nem progresso roubado.', now);
  } else {
    d.relation = clampW(d.relation + 5, -100, 100);
    worldRecordHistory(state, 'diplomacia', `🕊️ Sanções levantadas: ${civ.name} (simulada)`,
      'O comércio volta a fluir.', now);
  }
  refreshWorldDerived(state, now);
  return { ok: true, sanctions: d.sanctions, relation: d.relation };
}
export function setCulturalExchange(state, civId, enabled, now) {
  const w = ensureWorld(state, now);
  const civ = civById(civId);
  if (!civ) return { ok: false, error: 'Civilização simulada desconhecida.' };
  const d = w.diplomacy[civId];
  if (enabled && d.relation < 0) return { ok: false, error: 'Intercâmbio exige relação pelo menos neutra.' };
  if (enabled && !d.exchange) {
    const cost = 800;
    if (state.coins < cost) return { ok: false, error: `Intercâmbio cultural custa 🪙 ${cost} para começar.` };
    state.coins -= cost;
    addLedger(state, 'diplomacy', `Intercâmbio cultural com ${civ.name} (simulada)`, -cost, 0, now);
  }
  d.exchange = !!enabled;
  if (enabled) {
    d.relation = clampW(d.relation + 4, -100, 100);
    worldRecordHistory(state, 'cultura', `🎭 Intercâmbio cultural: ${civ.name} (simulada)`,
      'Artistas, estudantes e festivais compartilhados; cultura e relação sobem.', now);
  }
  refreshWorldDerived(state, now);
  return { ok: true, exchange: d.exchange, relation: d.relation };
}
export function resolveTerritorialDispute(state, civId, optionId, now) {
  const w = ensureWorld(state, now);
  const civ = civById(civId);
  if (!civ) return { ok: false, error: 'Civilização simulada desconhecida.' };
  const d = w.diplomacy[civId];
  if (!d.dispute) return { ok: false, error: 'Nenhuma disputa territorial abstrata ativa.' };
  if (optionId === 'negociar') {
    const cost = 2000;
    if (state.coins < cost) return { ok: false, error: `Negociar a fronteira custa 🪙 ${cost}.` };
    state.coins -= cost;
    d.relation = clampW(d.relation + 12, -100, 100);
    addLedger(state, 'diplomacy', `Acordo de fronteira com ${civ.name} (simulada)`, -cost, 0, now);
    worldRecordHistory(state, 'tratado', `🗺️ Disputa de fronteira resolvida: ${civ.name} (simulada)`,
      'Fronteira redesenhada no papel. Nenhuma cidade mudou de dono.', now);
  } else if (optionId === 'ignorar') {
    d.relation = clampW(d.relation - 8, -100, 100);
    worldRecordHistory(state, 'guerra_comercial', `🗺️ Disputa ignorada: ${civ.name} (simulada)`,
      'A tensão comercial continua, sem nenhum dano às cidades.', now);
  } else return { ok: false, error: 'Opção inválida.' };
  d.dispute = null;
  refreshWorldDerived(state, now);
  return { ok: true, relation: d.relation };
}
export function joinInternationalOrg(state, now) {
  const w = ensureWorld(state, now);
  if (w.org.member) return { ok: false, error: 'Você já faz parte da Liga das Civilizações.' };
  if (w.eraIndex < 1) return { ok: false, error: 'A Liga das Civilizações abre na Era Moderna 🏙️.' };
  const cost = 4000;
  if (state.coins < cost) return { ok: false, error: `Entrar na Liga custa 🪙 ${cost}.` };
  state.coins -= cost;
  w.org.member = true;
  for (const civ of NPC_CIVILIZATIONS) {
    w.diplomacy[civ.id].relation = clampW(w.diplomacy[civ.id].relation + 4, -100, 100);
  }
  addLedger(state, 'diplomacy', 'Liga das Civilizações (organização internacional)', -cost, 0, now);
  worldRecordHistory(state, 'diplomacia', '🌐 Entrada na Liga das Civilizações',
    'Organização internacional das civilizações simuladas e da sua: resoluções de clima, comércio e ciência.', now);
  refreshWorldDerived(state, now);
  return { ok: true, cost };
}
export function proposeOrgResolution(state, kind, now) {
  const w = ensureWorld(state, now);
  if (!w.org.member) return { ok: false, error: 'Entre na Liga das Civilizações primeiro.' };
  const kinds = {
    clima: { name: '🌿 Resolução pelo clima', supportValues: ['natureza', 'igualdade'],
      apply: () => { w.env.preservation = clampW(w.env.preservation + 5, 0, 100);
        w.env.climate = clampW(w.env.climate - 0.04, -0.5, 4); } },
    comercio: { name: '⚓ Resolução de livre comércio', supportValues: ['comercio', 'liberdade'],
      apply: () => { w.market.prices.goods = clampW(w.market.prices.goods * 0.97, 0.45, 2.4); } },
    ciencia: { name: '🔬 Resolução de ciência aberta', supportValues: ['inovacao', 'conhecimento'],
      apply: () => { w.science.points = clampW(w.science.points + 25, 0, 100000); } },
  };
  const resolution = kinds[kind];
  if (!resolution) return { ok: false, error: 'Resolução desconhecida.' };
  if (now - w.org.lastResolutionAt < 7 * 24 * 3600 * 1000) {
    return { ok: false, error: 'A Liga vota no máximo uma resolução sua por semana de jogo.' };
  }
  const supporters = NPC_CIVILIZATIONS.filter((civ) =>
    civ.values.some((v) => resolution.supportValues.includes(v))
    && w.diplomacy[civ.id].relation > -20);
  const passed = supporters.length >= 3;
  w.org.lastResolutionAt = now;
  w.org.resolutions.push({ kind, passed, supporters: supporters.map((c) => c.id), at: now });
  if (passed) resolution.apply();
  worldRecordHistory(state, 'diplomacia',
    `${resolution.name} ${passed ? 'aprovada' : 'rejeitada'} na Liga`,
    `Apoio de ${supporters.length} civilizações simuladas (${supporters.map((c) => c.name).join(', ') || 'nenhuma'}).`, now);
  refreshWorldDerived(state, now);
  return { ok: true, passed, supporters: supporters.map((c) => c.id) };
}
export function joinEconomicBloc(state, blocId, now) {
  const w = ensureWorld(state, now);
  const bloc = WORLD_BLOCS.find((b) => b.id === blocId);
  if (!bloc) return { ok: false, error: 'Bloco econômico desconhecido.' };
  if (w.eraIndex < 1) return { ok: false, error: 'Blocos econômicos abrem na Era Moderna 🏙️.' };
  if (w.market.bloc === blocId) return { ok: false, error: 'Você já está neste bloco.' };
  if (w.market.bloc && now - w.market.blocJoinedAt < 7 * 24 * 3600 * 1000) {
    return { ok: false, error: 'Trocar de bloco exige uma semana de jogo no bloco atual.' };
  }
  w.market.bloc = blocId;
  w.market.blocJoinedAt = now;
  for (const civ of NPC_CIVILIZATIONS) {
    if (civ.bloc === blocId) {
      w.diplomacy[civ.id].relation = clampW(w.diplomacy[civ.id].relation + 6, -100, 100);
    }
  }
  worldRecordHistory(state, 'mercado', `🧩 Entrada no bloco ${bloc.name}`,
    `${bloc.desc} Membros simulados: ${NPC_CIVILIZATIONS.filter((c) => c.bloc === blocId).map((c) => c.name).join(', ')}.`, now);
  refreshWorldDerived(state, now);
  return { ok: true, bloc: blocId };
}

// ---------- Economia mundial: mercados, câmbio, importação/exportação ----------
export function civCurrencyRate(state, civId) {
  // Câmbio transparente: moeda forte = civilização rica, populosa e
  // tecnológica. Fórmula exibida no Painel Global; limites rígidos.
  const comp = competitorOf(state, civId);
  const civState = state.world && state.world.civs ? state.world.civs[civId] : null;
  if (!comp) return 1;
  const wealth = clampW(comp.coins / Math.max(1, comp.population) / 60, 0, 1.2);
  const tech = (civState ? civState.tech : 30) / 100;
  const satisfaction = comp.satisfaction / 100;
  return roundW(clampW(0.55 + wealth * 0.35 + tech * 0.35 + satisfaction * 0.25, 0.6, 1.6));
}
export function worldMarketPrices(state, now) {
  const w = ensureWorld(state, now);
  return Object.values(WORLD_PRODUCTS).map((p) => ({
    ...p, index: roundW(w.market.prices[p.id]),
    price: roundW(p.basePrice * w.market.prices[p.id]),
    stock: Math.floor(productStock(state, p.id)),
  }));
}
function productStock(state, productId) {
  if (productId === 'raw') return state.stock ? state.stock.raw || 0 : 0;
  if (productId === 'goods') return state.stock ? state.stock.goods || 0 : 0;
  return state.world && state.world.stocks ? state.world.stocks[productId] || 0 : 0;
}
function addProductStock(state, productId, delta) {
  if (productId === 'raw' || productId === 'goods') {
    if (!state.stock) state.stock = { raw: 0, goods: 0 };
    state.stock[productId] = Math.max(0, (state.stock[productId] || 0) + delta);
    syncActiveCity(state);
  } else {
    state.world.stocks[productId] = clampW((state.world.stocks[productId] || 0) + delta, 0, 1000000);
  }
}
export function worldTradeQuote(state, civId, productId, qty, direction, now) {
  const w = ensureWorld(state, now);
  const civ = civById(civId);
  const product = WORLD_PRODUCTS[productId];
  if (!civ || !product) return { ok: false, error: 'Civilização ou produto desconhecidos.' };
  const amount = clampW(Math.floor(numW(qty)), 0, 100000);
  if (amount <= 0) return { ok: false, error: 'Quantidade precisa ser maior que zero.' };
  const d = w.diplomacy[civId];
  const rate = civCurrencyRate(state, civId);
  const fxFactor = clampW(rate, 0.85, 1.2); // moeda forte paga mais / cobra mais
  const treatyDiscount = d.treaties.comercial ? 0.94 : 1;
  const blocDiscount = w.market.bloc && civ.bloc === w.market.bloc ? 0.96 : 1;
  const marketPrice = product.basePrice * w.market.prices[productId];
  const unit = direction === 'export'
    ? marketPrice * fxFactor * (w.derived.tradeMult || 1) / treatyDiscount
    : marketPrice * fxFactor * treatyDiscount * blocDiscount;
  return { ok: true, civ, product, qty: amount, direction,
    unitPrice: roundW(unit), total: Math.round(unit * amount),
    marketIndex: roundW(w.market.prices[productId]), exchangeRate: rate,
    treatyDiscount, blocDiscount };
}
export function tradeWorld(state, opts, now) {
  const w = ensureWorld(state, now);
  const { civId, productId, direction } = opts || {};
  const quote = worldTradeQuote(state, civId, productId, opts && opts.qty, direction, now);
  if (!quote.ok) return quote;
  if (w.eraIndex < 1 && productId !== 'raw' && productId !== 'goods') {
    return { ok: false, error: 'Mercado mundial completo (alimentos/tecnologia/espaço) abre na Era Moderna 🏙️.' };
  }
  const d = w.diplomacy[civId];
  if (d.sanctions) {
    return { ok: false, error: `Sanções ativas contra ${quote.civ.name} (simulada): comércio bloqueado por sua decisão.` };
  }
  const comp = competitorOf(state, civId);
  if (direction === 'export') {
    if (productStock(state, productId) < quote.qty) {
      return { ok: false, error: `Estoque insuficiente de ${quote.product.name} na cidade ativa/império.` };
    }
    if (comp && comp.coins < quote.total) {
      return { ok: false, error: `${quote.civ.name} (simulada) não tem caixa para esta compra agora.` };
    }
    addProductStock(state, productId, -quote.qty);
    state.coins += quote.total;
    if (comp) {
      comp.coins = Math.max(0, comp.coins - quote.total);
      if (productId === 'goods') comp.goods = clampW(comp.goods + quote.qty, 0, 1000000);
      if (productId === 'raw') comp.raw = clampW(comp.raw + quote.qty, 0, 1000000);
    }
    w.market.exports += quote.total;
  } else if (direction === 'import') {
    if (state.coins < quote.total) return { ok: false, error: 'Moedas insuficientes para importar.' };
    if (productId === 'goods' || productId === 'raw') {
      const stats = computeStats(state, now);
      if (productStock(state, productId) + quote.qty > stats.storageCap) {
        return { ok: false, error: 'Depósito da cidade ativa sem espaço para a importação.' };
      }
    }
    if (comp && (productId === 'goods' || productId === 'raw')
        && (productId === 'goods' ? comp.goods : comp.raw) < quote.qty) {
      return { ok: false, error: `${quote.civ.name} (simulada) não tem esse estoque agora.` };
    }
    state.coins -= quote.total;
    addProductStock(state, productId, quote.qty);
    if (comp) {
      comp.coins = clampW(comp.coins + quote.total, 0, 50000000);
      if (productId === 'goods') comp.goods = Math.max(0, comp.goods - quote.qty);
      if (productId === 'raw') comp.raw = Math.max(0, comp.raw - quote.qty);
    }
    w.market.imports += quote.total;
  } else return { ok: false, error: 'Direção inválida (export/import).' };
  w.market.tradeVolume += quote.total;
  d.relation = clampW(d.relation + 1, -100, 100);
  addLedger(state, 'world-trade',
    `${direction === 'export' ? 'Exportação' : 'Importação'}: ${quote.qty} ${quote.product.name} `
    + `${direction === 'export' ? 'para' : 'de'} ${quote.civ.name} (simulada)`,
    direction === 'export' ? quote.total : -quote.total, 0, now);
  if (quote.total >= 5000) {
    worldRecordHistory(state, 'mercado',
      `🌐 ${direction === 'export' ? 'Grande exportação' : 'Grande importação'}: ${quote.product.name}`,
      `${quote.qty} unidades com ${quote.civ.name} (simulada) por 🪙 ${quote.total} `
      + `(índice mundial ${quote.marketIndex}, câmbio ${quote.exchangeRate}).`, now);
  }
  return { ok: true, ...quote };
}
export function seekForeignInvestment(state, now) {
  const w = ensureWorld(state, now);
  if (w.eraIndex < 1) return { ok: false, error: 'Investimento estrangeiro abre na Era Moderna 🏙️.' };
  if (now - w.market.lastInvestmentAt < 14 * 24 * 3600 * 1000) {
    return { ok: false, error: 'Investidores simulados avaliam no máximo uma rodada a cada 14 dias de jogo.' };
  }
  const metrics = worldMetrics(state, now);
  if (metrics.population < 200 || metrics.idh < 40) {
    return { ok: false, error: 'Investidores pedem população ≥ 200 e IDH ≥ 40 para confiar na sua civilização.' };
  }
  const principal = Math.round(clampW(metrics.population * 18 + metrics.idh * 120, 3000, 90000));
  const deal = { principal, dailyDividendPct: 0.35, daysLeft: 30, startedAt: now };
  w.market.investments.push(deal);
  w.market.lastInvestmentAt = now;
  state.coins += principal;
  addLedger(state, 'investment', 'Investimento estrangeiro (civilizações simuladas)', principal, 0, now);
  worldRecordHistory(state, 'mercado', '💼 Investimento estrangeiro recebido',
    `🪙 ${principal} por 30 dias, dividendo de ${deal.dailyDividendPct}%/dia. Sem dinheiro real.`, now);
  return { ok: true, deal };
}

// ---------- Megaprojetos e espaço expandido ----------
export function startMegaprojectStage(state, megaId, opts, now) {
  const w = ensureWorld(state, now);
  const mega = MEGAPROJECTS.find((m) => m.id === megaId);
  if (!mega) return { ok: false, error: 'Megaprojeto desconhecido.' };
  const progress = w.mega.projects[megaId] || { stage: 0, done: false, stageEndsAt: 0, cooperating: null };
  w.mega.projects[megaId] = progress;
  if (progress.done) return { ok: false, error: 'Megaprojeto já concluído.' };
  if (progress.stageEndsAt > now) return { ok: false, error: 'Etapa atual ainda em construção.' };
  if (w.eraIndex < mega.era) {
    return { ok: false, error: `${mega.name} exige a ${WORLD_ERAS[mega.era].name} ${WORLD_ERAS[mega.era].emoji}.` };
  }
  if (mega.project && !w.science.done.includes(mega.project)) {
    return { ok: false, error: `Requer o projeto científico ${RESEARCH_PROJECTS.find((p) => p.id === mega.project).name}.` };
  }
  const stage = mega.stages[progress.stage];
  // Cooperação diplomática opcional: aliada/tratado científico contribui
  // com parte do custo — nunca é obrigatória para desenvolver solo.
  let coopDiscount = 0;
  let cooperating = null;
  if (opts && opts.cooperateWith) {
    const civ = civById(opts.cooperateWith);
    const d = civ && w.diplomacy[civ.id];
    if (!civ || !d || !(d.alliance || d.treaties.cientifico) || d.relation < 40) {
      return { ok: false, error: 'Cooperação exige aliança ou tratado científico e relação ≥ 40.' };
    }
    cooperating = civ.id;
    coopDiscount = 0.2;
  }
  const coinCost = Math.round(stage.coins * (1 - coopDiscount));
  if (state.coins < coinCost) return { ok: false, error: `Etapa custa 🪙 ${coinCost}.` };
  for (const [productId, qty] of Object.entries(stage.materials)) {
    const needed = Math.ceil(qty * (1 - coopDiscount));
    if (productStock(state, productId) < needed) {
      return { ok: false, error: `Materiais insuficientes: ${WORLD_PRODUCTS[productId].name} `
        + `${Math.floor(productStock(state, productId))}/${needed} (estoque da cidade ativa + império).` };
    }
  }
  state.coins -= coinCost;
  for (const [productId, qty] of Object.entries(stage.materials)) {
    addProductStock(state, productId, -Math.ceil(qty * (1 - coopDiscount)));
  }
  progress.stageEndsAt = now + stage.hours * 3600 * 1000;
  progress.cooperating = cooperating;
  addLedger(state, 'megaproject', `${mega.name} — etapa ${progress.stage + 1}: ${stage.name}`, -coinCost, 0, now);
  worldRecordHistory(state, 'megaprojeto',
    `🏗️ ${mega.name}: etapa ${progress.stage + 1}/${mega.stages.length} iniciada`,
    `${stage.name}. Contribuição das suas cidades${cooperating
      ? ` + cooperação de ${civById(cooperating).name} (simulada, −20% do custo)` : ''}.`, now);
  return { ok: true, mega, stage: progress.stage + 1, coinCost, endsAt: progress.stageEndsAt, cooperating };
}
export function startSpaceStage(state, stageId, now) {
  const w = ensureWorld(state, now);
  const stage = SPACE_STAGES.find((s) => s.id === stageId);
  if (!stage) return { ok: false, error: 'Etapa espacial desconhecida.' };
  if (w.space.done.includes(stageId)) return { ok: false, error: 'Etapa espacial já concluída.' };
  if (w.space.active) return { ok: false, error: 'Já há uma etapa espacial em andamento.' };
  const index = SPACE_STAGES.indexOf(stage);
  if (index > 0 && !w.space.done.includes(SPACE_STAGES[index - 1].id)) {
    return { ok: false, error: `Conclua antes: ${SPACE_STAGES[index - 1].name}.` };
  }
  if (w.eraIndex < stage.era) {
    return { ok: false, error: `${stage.name} exige a ${WORLD_ERAS[stage.era].name} ${WORLD_ERAS[stage.era].emoji}. `
      + 'Exploração espacial é conteúdo tardio: nada disso aparece no começo do jogo.' };
  }
  if (stage.project && !w.science.done.includes(stage.project)) {
    return { ok: false, error: `Requer o projeto científico ${RESEARCH_PROJECTS.find((p) => p.id === stage.project).name}.` };
  }
  const hasBase = (state.buildings || []).some((b) =>
    ['centro_espacial', 'plataforma_satelites'].includes(b.type) && b.readyAt <= now)
    || (state.empire && state.empire.cities || []).some((c) =>
      (c.buildings || []).some((b) => ['centro_espacial', 'plataforma_satelites'].includes(b.type)));
  if (!hasBase) {
    return { ok: false, error: 'Requer Centro Espacial ou Plataforma de Satélites construído em alguma cidade.' };
  }
  if (state.coins < stage.coins) return { ok: false, error: `Etapa custa 🪙 ${stage.coins}.` };
  state.coins -= stage.coins;
  w.space.active = { id: stageId, endsAt: now + stage.hours * 3600 * 1000 };
  addLedger(state, 'space', `Programa espacial expandido: ${stage.name}`, -stage.coins, 0, now);
  worldRecordHistory(state, 'espaco', `🚀 Etapa espacial iniciada: ${stage.name}`,
    `${stage.desc} Investimento alto, retorno de longo prazo.`, now);
  return { ok: true, stage, endsAt: w.space.active.endsAt };
}
export function worldHistory(state, filterKind) {
  const w = ensureWorld(state, state.lastTick || 0);
  const list = [...w.history].sort((a, b) => b.t - a.t);
  return filterKind && filterKind !== 'todas' ? list.filter((h) => h.kind === filterKind) : list;
}
export function npcCivilizationsView(state, now) {
  const w = ensureWorld(state, now);
  return NPC_CIVILIZATIONS.map((civ) => {
    const comp = competitorOf(state, civ.id);
    const d = w.diplomacy[civ.id];
    const c = w.civs[civ.id];
    const relations = NPC_CIVILIZATIONS.filter((o) => o.id !== civ.id).map((o) => {
      const key = [civ.id, o.id].sort((a, b) => NPC_CIVILIZATIONS.findIndex((x) => x.id === a)
        - NPC_CIVILIZATIONS.findIndex((x) => x.id === b)).join('|');
      const value = Math.round(w.civRelations[key] || 0);
      return { id: o.id, name: o.name, value,
        label: value >= 60 ? '🤝 aliadas' : value <= -40 ? '⚔️ guerra comercial' : value >= 20 ? '🙂 próximas' : '😐 neutras' };
    });
    return { ...civ, simulated: true,
      population: comp ? comp.population : 0, buildings: comp ? comp.buildings : 0,
      coins: comp ? Math.round(comp.coins) : 0, satisfaction: comp ? comp.satisfaction : 0,
      goods: comp ? Math.round(comp.goods) : 0, raw: comp ? Math.round(comp.raw) : 0,
      agreement: comp ? !!comp.agreement : false, offer: comp ? comp.offer : null,
      tech: Math.round(c.tech), culture: Math.round(c.culture), idh: Math.round(c.idh),
      env: Math.round(c.env), eraIndex: c.eraIndex, era: WORLD_ERAS[c.eraIndex],
      crisis: c.crisis, diplomacy: { ...d, treaties: { ...d.treaties } },
      relationLabel: civRelationLabel(d.relation),
      exchangeRate: civCurrencyRate(state, civ.id), relations };
  });
}
export function worldPanel(state, now) {
  const w = ensureWorld(state, now);
  const metrics = worldMetrics(state, now);
  refreshWorldDerived(state, now, metrics);
  const eraCheck = eraConditions(state, now, metrics);
  return {
    identity: { ...w.identity }, era: worldEra(state), eraCheck, metrics,
    derived: { ...w.derived }, culture: { focus: [...w.culture.focus],
      investments: { ...w.culture.investments }, areas: metrics.cultureAreas, index: metrics.culture },
    science: { points: Math.floor(w.science.points), totalEarned: Math.floor(w.science.totalEarned),
      done: [...w.science.done], active: w.science.active ? { ...w.science.active } : null,
      ratePerHour: metrics.researchRatePerHour },
    social: { policies: { ...w.social.policies } },
    env: { ...w.env }, civs: npcCivilizationsView(state, now),
    market: { prices: worldMarketPrices(state, now), crisis: w.market.crisis,
      bloc: w.market.bloc, tradeVolume: Math.round(w.market.tradeVolume),
      exports: Math.round(w.market.exports), imports: Math.round(w.market.imports),
      investments: w.market.investments.map((x) => ({ ...x })) },
    stocks: { ...w.stocks }, org: { member: w.org.member, resolutions: [...w.org.resolutions] },
    mega: MEGAPROJECTS.map((mega) => ({ ...mega,
      progress: w.mega.projects[mega.id] ? { ...w.mega.projects[mega.id] }
        : { stage: 0, done: false, stageEndsAt: 0, cooperating: null } })),
    space: { done: [...w.space.done], active: w.space.active ? { ...w.space.active } : null },
    mode: worldModeGoals(state, now, metrics),
    history: worldHistory(state), news: [...w.news].reverse(),
    visualTheme: w.visualTheme,
  };
}

// ---------- Passo do mundo (agregado, estrangulado, determinístico) ----------
function stepWorldHours(state, hours, now) {
  const w = ensureWorld(state, now);
  const lines = [];
  if (hours <= 0) return lines;
  const metrics = worldMetrics(state, now);
  // Ciência: pontos nascem da estrutura educacional/tecnológica real.
  const gained = metrics.researchRatePerHour * hours;
  w.science.points = clampW(w.science.points + gained, 0, 100000);
  w.science.totalEarned = clampW(w.science.totalEarned + gained, 0, 10000000);
  if (w.science.active) {
    const project = RESEARCH_PROJECTS.find((p) => p.id === w.science.active.id);
    w.science.active.progressHours += hours;
    if (project && w.science.active.progressHours >= project.hours) {
      w.science.done.push(project.id);
      w.science.active = null;
      worldRecordHistory(state, 'descoberta', `🔭 Descoberta concluída: ${project.name}`,
        project.effect, now);
      lines.push(`🔬 Projeto científico concluído: ${project.name}. ${project.effect}`);
    }
  }
  // Cultura: investimento decai devagar; prédios sustentam a área.
  for (const area of CULTURE_AREAS) {
    w.culture.investments[area.id] *= Math.exp(-hours / 1440);
  }
  // Estoques mundiais gerados pela estrutura real.
  const techFx = w.science.done.includes('nano_2') ? 1.5 : 1;
  w.stocks.tech = clampW(w.stocks.tech
    + (metrics.futuristaBuildings * 0.12 + metrics.processRate * 0.008) * hours * techFx, 0, 1000000);
  w.stocks.alimentos = clampW(w.stocks.alimentos
    + (metrics.rawRate * 0.22 + (metrics.byType.fazenda || 0) * 0.4) * hours, 0, 1000000);
  if (w.space.done.includes('mineracao_espacial') || (w.mega.projects.estacao_espacial_mega
      && w.mega.projects.estacao_espacial_mega.done)) {
    w.stocks.espacial = clampW(w.stocks.espacial + hours / 168, 0, 1000000);
  }
  // Meio ambiente global: consequências de curto e longo prazo, compartilhadas.
  const env = w.env;
  const npcEnvAvg = NPC_CIVILIZATIONS.reduce((sum, civ) => sum + w.civs[civ.id].env, 0)
    / NPC_CIVILIZATIONS.length;
  const pollutionPressure = clampW((metrics.pollution - metrics.green * 0.7) / 60, -1, 2)
    + clampW((55 - npcEnvAvg) / 60, -0.5, 1);
  const stanceFactor = env.stance === 'preservacao' ? -0.6 : env.stance === 'exploracao' ? 0.7 : 0;
  const envTreaties = NPC_CIVILIZATIONS.filter((civ) => w.diplomacy[civ.id].treaties.ambiental).length;
  env.accumulatedPollution = clampW(env.accumulatedPollution
    + (pollutionPressure + stanceFactor - envTreaties * 0.12 - env.ecosystemRecovery / 120)
      * hours / 24, 0, 100);
  env.renewableShare = clampW(env.renewableShare
    + (metrics.renewableShare - env.renewableShare) * Math.min(1, hours / 240), 0, 100);
  env.deforestation = clampW(env.deforestation
    + (stanceFactor * 1.4 + clampW(metrics.rawRate / 80, 0, 0.8)
      - env.preservation / 90) * hours / 24, 0, 100);
  const bioTarget = clampW(88 - env.accumulatedPollution * 0.45 - env.deforestation * 0.35
    + env.preservation * 0.22 + env.ecosystemRecovery * 0.18, 5, 98);
  env.biodiversity = clampW(env.biodiversity
    + (bioTarget - env.biodiversity) * Math.min(1, hours / 720), 0, 100);
  env.climate = clampW(env.climate
    + ((env.accumulatedPollution - 35) / 900 - env.renewableShare / 6000) * hours / 24, -0.5, 4);
  env.water = clampW(env.water
    + ((metrics.sanitation - 55) / 240 - env.accumulatedPollution / 600) * hours / 24, 0, 100);
  env.naturalResources = clampW(env.naturalResources
    + (env.preservation / 160 - metrics.rawRate / 220 - (env.stance === 'exploracao' ? 0.25 : 0))
      * hours / 24, 0, 100);
  env.preservation = clampW(env.preservation
    + ((env.stance === 'preservacao' ? 0.5 : env.stance === 'exploracao' ? -0.5 : 0)
      + envTreaties * 0.06) * hours / 24, 0, 100);
  env.ecosystemRecovery = clampW(env.ecosystemRecovery
    + ((env.biodiversity > 60 ? 0.25 : -0.1) + (env.stance === 'preservacao' ? 0.3 : 0))
      * hours / 24, 0, 100);
  env.sustainability = Math.round(clampW((env.biodiversity + env.water + env.renewableShare
    + env.preservation + (100 - env.accumulatedPollution)) / 5, 0, 100));
  // Civilizações NPC: indicadores derivados pelas mesmas fórmulas para todas;
  // a base econômica evolui em intel.js sob as mesmas regras do jogador.
  for (const civ of NPC_CIVILIZATIONS) {
    const comp = competitorOf(state, civ.id);
    const c = w.civs[civ.id];
    if (!comp) continue;
    const specTech = { industrial: 38, comercial: 42, verde: 40, tecnologica: 62,
      turistica: 36, maritima: 44 }[comp.spec] || 40;
    const techTarget = clampW(specTech + comp.buildings * 0.55 + c.eraIndex * 7, 5, 98);
    c.tech = clampW(c.tech + (techTarget - c.tech) * Math.min(1, hours / 480), 0, 100);
    const cultureTarget = clampW(30 + comp.satisfaction * 0.45
      + (civ.econSpec === 'cultural' ? 14 : 0), 5, 98);
    c.culture = clampW(c.culture + (cultureTarget - c.culture) * Math.min(1, hours / 480), 0, 100);
    const idhTarget = clampW(comp.satisfaction * 0.62 + c.tech * 0.2 + c.culture * 0.18, 5, 98);
    c.idh = clampW(c.idh + (idhTarget - c.idh) * Math.min(1, hours / 480), 0, 100);
    const envTarget = clampW((civ.econSpec === 'verde' ? 82 : civ.econSpec === 'industrial' ? 38 : 58)
      - env.accumulatedPollution * 0.18, 5, 98);
    c.env = clampW(c.env + (envTarget - c.env) * Math.min(1, hours / 480), 0, 100);
    // Era NPC pelas mesmas condições combinadas (população + tecnologia).
    const nextEra = WORLD_ERAS[c.eraIndex + 1];
    if (nextEra && nextEra.req && comp.population >= (nextEra.req.population || 0) * 0.8
        && c.tech >= 24 + c.eraIndex * 8 && comp.satisfaction >= 50) {
      c.eraIndex++;
      worldNews(state, `${civ.emoji} ${civ.name} (simulada) entrou na ${WORLD_ERAS[c.eraIndex].name}.`, now);
      lines.push(`${civ.emoji} ${civ.name} (simulada) entrou na ${WORLD_ERAS[c.eraIndex].name}.`);
    }
    // Crises NPC contextuais, com o mesmo teto para todas.
    if (!c.crisis && comp.satisfaction < 45) {
      c.crisis = { kind: 'economica', since: now };
      worldNews(state, `⚠️ ${civ.name} (simulada) enfrenta crise econômica (satisfação ${comp.satisfaction}%).`, now);
    } else if (!c.crisis && c.env < 32) {
      c.crisis = { kind: 'ambiental', since: now };
      worldNews(state, `🌿 ${civ.name} (simulada) enfrenta crise ambiental.`, now);
    } else if (c.crisis && comp.satisfaction >= 55 && c.env >= 42) {
      worldNews(state, `✅ ${civ.name} (simulada) superou a crise ${c.crisis.kind}.`, now);
      c.crisis = null;
    }
    if (c.crisis) {
      comp.coins = Math.max(0, comp.coins - comp.coins * 0.002 * hours / 24);
    }
    // Diplomacia: relação deriva para a afinidade; embaixada/intercâmbio ajudam.
    const d = w.diplomacy[civ.id];
    const baseline = clampW(valuesAffinity(w.identity.values, civ.values) * 2
      + (d.embassy ? 18 : 0) + (d.exchange ? 12 : 0)
      + (d.treaties.comercial ? 14 : 0) + (d.alliance ? 30 : 0)
      - (d.sanctions ? 45 : 0), -80, 90);
    d.relation = clampW(d.relation + (baseline - d.relation) * Math.min(1, hours / 720), -100, 100);
    if (d.relation <= -40 && !d.tradeWar) {
      d.tradeWar = true;
      worldRecordHistory(state, 'guerra_comercial',
        `⚔️ Guerra comercial (abstrata) com ${civ.name} (simulada)`,
        'Tarifas e tensão no comércio. Nenhuma cidade é destruída e nenhum progresso é roubado.', now);
      lines.push(`⚔️ Guerra comercial abstrata com ${civ.name} (simulada) — só tarifas, sem destruição.`);
    }
    if (d.relation > -20) d.tradeWar = false;
    if (d.relation <= -45 && !d.dispute) {
      d.dispute = { since: now, subject: 'fronteira comercial' };
      worldNews(state, `🗺️ Disputa territorial abstrata com ${civ.name} (simulada): resolva no Painel Global.`, now);
      lines.push(`🗺️ Disputa de fronteira (abstrata) com ${civ.name} (simulada).`);
    }
  }
  // Relações entre NPCs: alianças e disputas comerciais abstratas.
  for (let i = 0; i < NPC_CIVILIZATIONS.length; i++) {
    for (let j = i + 1; j < NPC_CIVILIZATIONS.length; j++) {
      const a = NPC_CIVILIZATIONS[i]; const b = NPC_CIVILIZATIONS[j];
      const key = `${a.id}|${b.id}`;
      const target = clampW(valuesAffinity(a.values, b.values) * 4
        + (a.bloc === b.bloc ? 20 : -4)
        + (w.civs[a.id].crisis || w.civs[b.id].crisis ? -8 : 0), -100, 100);
      const before = w.civRelations[key];
      w.civRelations[key] = clampW(before + (target - before) * Math.min(1, hours / 720), -100, 100);
      if (before < 60 && w.civRelations[key] >= 60) {
        worldNews(state, `🤝 ${a.name} e ${b.name} (simuladas) formaram uma aliança.`, now);
      }
      if (before > -40 && w.civRelations[key] <= -40) {
        worldNews(state, `⚔️ Guerra comercial abstrata entre ${a.name} e ${b.name} (simuladas).`, now);
      }
    }
  }
  // Crises internacionais contextuais (gatilho real, cooldown, sem destruição).
  if (w.market.crisis && now > w.market.crisis.until) {
    worldNews(state, `✅ Crise internacional encerrada: ${w.market.crisis.name}.`, now);
    w.market.crisis = null;
  }
  if (!w.market.crisis && metrics.population >= 150
      && now - w.market.lastCrisisAt > 14 * 24 * 3600 * 1000) {
    const npcSatAvg = NPC_CIVILIZATIONS.reduce((sum, civ) => {
      const comp = competitorOf(state, civ.id);
      return sum + (comp ? comp.satisfaction : 60);
    }, 0) / NPC_CIVILIZATIONS.length;
    let crisis = null;
    if (env.climate > 1.2 || env.accumulatedPollution > 65) {
      crisis = { id: 'climatica', name: '🌡️ Crise climática global',
        fx: { satisfaction: -2, env: -2 }, priceMods: { alimentos: 1.35, raw: 1.15 } };
    } else if (npcSatAvg < 48) {
      crisis = { id: 'recessao', name: '📉 Recessão internacional',
        fx: { trade: -0.05 }, priceMods: { goods: 0.8, tech: 0.85 } };
    } else if (env.renewableShare < 15 && metrics.pollution > 60) {
      crisis = { id: 'energia', name: '⚡ Crise energética internacional',
        fx: { productivity: -0.02 }, priceMods: { raw: 1.3, tech: 1.15 } };
    } else if (metrics.health < 35 && metrics.population > 300) {
      crisis = { id: 'sanitaria', name: '🏥 Crise sanitária internacional',
        fx: { satisfaction: -2, idh: -2 }, priceMods: { alimentos: 1.2, goods: 1.1 } };
    }
    if (crisis) {
      w.market.crisis = { ...crisis, startedAt: now, until: now + 7 * 24 * 3600 * 1000 };
      w.market.lastCrisisAt = now;
      worldRecordHistory(state, 'crise', crisis.name,
        'Crise contextual do mundo simulado por 7 dias de jogo: preços e fatores temporários, sem destruir nada.', now);
      lines.push(`${crisis.name}: preços mundiais afetados por 7 dias de jogo.`);
    }
  }
  // Preços mundiais por oferta × demanda global (deriva suave, limites rígidos).
  const npcPop = NPC_CIVILIZATIONS.reduce((sum, civ) => {
    const comp = competitorOf(state, civ.id);
    return sum + (comp ? comp.population : 0);
  }, 0);
  const npcGoods = NPC_CIVILIZATIONS.reduce((sum, civ) => {
    const comp = competitorOf(state, civ.id);
    return sum + (comp ? comp.goods : 0);
  }, 0);
  const npcRaw = NPC_CIVILIZATIONS.reduce((sum, civ) => {
    const comp = competitorOf(state, civ.id);
    return sum + (comp ? comp.raw : 0);
  }, 0);
  const priceTargets = {
    raw: clampW(1.15 - npcRaw / 6000 - productStock(state, 'raw') / 8000
      + npcPop / 9000, 0.5, 2.1),
    goods: clampW(1.2 - npcGoods / 5000 - productStock(state, 'goods') / 7000
      + npcPop / 8000, 0.5, 2.2),
    alimentos: clampW(1.1 - w.stocks.alimentos / 6000 + metrics.population / 6000
      + env.climate * 0.12, 0.55, 2.2),
    tech: clampW(1.45 - w.stocks.tech / 500 - metrics.futuristaBuildings * 0.03
      + w.eraIndex * 0.04, 0.6, 2.3),
    espacial: clampW(1.7 - w.stocks.espacial / 40 + w.space.done.length * 0.05, 0.7, 2.4),
  };
  for (const product of Object.values(WORLD_PRODUCTS)) {
    let target = priceTargets[product.id];
    if (w.market.crisis && w.market.crisis.priceMods[product.id]) {
      target *= w.market.crisis.priceMods[product.id];
    }
    const current = w.market.prices[product.id];
    w.market.prices[product.id] = roundW(clampW(
      current + (clampW(target, 0.45, 2.4) - current) * Math.min(1, hours / 72), 0.45, 2.4));
  }
  // Investimento estrangeiro: dividendo claro, com prazo.
  const days = hours / 24;
  w.market.investments = w.market.investments.filter((deal) => {
    const dividend = Math.min(state.coins,
      Math.round(deal.principal * deal.dailyDividendPct / 100 * days));
    if (dividend > 0) {
      state.coins -= dividend;
      addLedger(state, 'investment', 'Dividendo de investimento estrangeiro', -dividend, 0, now);
    }
    deal.daysLeft -= days;
    if (deal.daysLeft <= 0) {
      worldRecordHistory(state, 'mercado', '💼 Investimento estrangeiro encerrado',
        'Prazo cumprido; dividendos pagos conforme o combinado.', now);
      return false;
    }
    return true;
  });
  // Megaprojetos e espaço: etapas concluem com o tempo de jogo.
  for (const mega of MEGAPROJECTS) {
    const progress = w.mega.projects[mega.id];
    if (progress && !progress.done && progress.stageEndsAt && progress.stageEndsAt <= now) {
      progress.stage++;
      progress.stageEndsAt = 0;
      if (progress.stage >= mega.stages.length) {
        progress.done = true;
        worldRecordHistory(state, 'megaprojeto', `🏆 Megaprojeto concluído: ${mega.name}`,
          mega.benefit, now);
        lines.push(`🏆 Megaprojeto concluído: ${mega.name}. ${mega.benefit}`);
      } else {
        worldRecordHistory(state, 'megaprojeto',
          `🏗️ ${mega.name}: etapa ${progress.stage} concluída`,
          `Próxima etapa: ${mega.stages[progress.stage].name}.`, now);
        lines.push(`🏗️ ${mega.name}: etapa ${progress.stage}/${mega.stages.length} concluída.`);
      }
    }
  }
  if (w.space.active && w.space.active.endsAt <= now) {
    const stage = SPACE_STAGES.find((s) => s.id === w.space.active.id);
    if (stage) {
      w.space.done.push(stage.id);
      w.stocks.espacial = clampW(w.stocks.espacial + stage.yieldEspacial, 0, 1000000);
      worldRecordHistory(state, 'espaco', `🚀 Etapa espacial concluída: ${stage.name}`,
        `${stage.desc} Recursos extraterrestres +${stage.yieldEspacial} (integrados à economia mundial).`, now);
      lines.push(`🚀 ${stage.name} concluída: +${stage.yieldEspacial} recursos extraterrestres.`);
    }
    w.space.active = null;
  }
  // Era pronta para cerimônia (nunca avança sozinha nem só por tempo).
  const eraCheck = eraConditions(state, now, metrics);
  if (eraCheck.next && eraCheck.ready && !w.eraReady) {
    w.eraReady = true;
    lines.push(`🌅 Sua civilização cumpre as condições da ${eraCheck.next.name} `
      + `${eraCheck.next.emoji}: celebre a transição no Painel Global 🌍.`);
  }
  if (eraCheck.next && !eraCheck.ready) w.eraReady = false;
  lines.push(...checkModeGoals(state, now, metrics));
  refreshWorldDerived(state, now, metrics);
  return lines;
}
export function worldEmpireTick(state, dtMin, now) {
  if (dtMin <= 0) return [];
  if (state.world && now - (state.world.lastWorldAt || now) < 3600000) return [];
  const w = ensureWorld(state, now);
  const elapsedHours = Math.floor((now - (w.lastWorldAt || now)) / 3600000);
  if (elapsedHours <= 0) return [];
  const hours = Math.min(24, elapsedHours);
  w.lastWorldAt = elapsedHours > 24 ? now : (w.lastWorldAt || now) + hours * 3600000;
  return stepWorldHours(state, hours, now);
}
export function worldOffline(state, offlineResult, now) {
  const w = ensureWorld(state, now);
  if (!offlineResult || offlineResult.elapsedMs <= 60000) return [];
  const minutes = (offlineResult.effectiveMs / 60000) * BALANCE.offlineEfficiency;
  const hours = minutes / 60;
  const lines = stepWorldHours(state, hours, now);
  w.lastWorldAt = now;
  return lines;
}
// Exportado para testes de simulação longa e balanceamento (passo agregado).
export function worldStepHours(state, hours, now) {
  const w = ensureWorld(state, now);
  const lines = stepWorldHours(state, clampW(numW(hours), 0, 24 * 365), now);
  w.lastWorldAt = now;
  return lines;
}
