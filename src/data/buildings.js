// City Empire — dados orientados a configuração (Fases 1+2)
// Balanceamento centralizado aqui. Fase 2: 46 edifícios, 4 regiões, gestores,
// crises, missões diárias/semanais, conquistas e eventos LOCAIS (sem servidor).

export const BALANCE = {
  startCoins: 5000, startGems: 100,
  offlineCapHours: 8, offlineEfficiency: 0.5,
  demolishRefundRate: 0.5, maxLevel: 5,
  territorySizes: [8, 12, 16], expansionCosts: [800, 2500],
  upgradeCostMultiplier: 2.6, levelScale: 1.6,
  gemSpeedUpSecondsPerGem: 30,
  defaultCityName: 'Nova Aurora',
  ledgerMax: 50,
  populationArrivalPerMin: 3,
  cityLevelThresholds: [20, 50, 100, 200, 400, 700, 1100, 1700, 2500],
  regionAffinityBonus: 1.25, specializationLevel: 3,
  taxPerPopMin: 0.10, commerceTaxRate: 0.15, wagePerJobMin: 0.03,
  maintenanceRate: 0.0006, financeLedgerEveryMin: 5,
  baseStorageCap: 120, baseLogisticsPerMin: 8,
  commerceNoStockFactor: 0.85, commerceFullStockFactor: 1.15,
  processNoRawFactor: 0.7,
  managerRecruitCost: 800, managerXpPerMin: 1,
  crisisMinPopulation: 30, crisisCooldownMs: 2 * 3600 * 1000, crisisChancePerHour: 0.25,
  // Fase 5.1 — império
  maxCities: 4,
  foundCityCosts: [0, 12000, 35000, 80000],       // custo da 1ª, 2ª, 3ª, 4ª cidade
  foundCityLevels: [1, 3, 5, 7],                  // nível mínimo da capital
  tradeRouteMaxPerMin: 20, tradeTaxRate: 0.05, tradeLogisticsCostPerUnit: 0.4,
  scenarioRewardCoins: 2000, scenarioRewardGems: 20,
};

export const CATEGORIES = [
  { id: 'Residencial', emoji: '🏠' }, { id: 'Comercial', emoji: '🛒' },
  { id: 'Industrial', emoji: '🏭' }, { id: 'Serviços', emoji: '🏥' },
  { id: 'Lazer', emoji: '🌳' }, { id: 'Infraestrutura', emoji: '⚡' },
  { id: 'Monumentos', emoji: '🗽' },
  { id: 'Futurista', emoji: '🚀' },
];

// Regiões = quadrantes fixos do mapa final 16×16. A cidade nasce no Centro
// (8×8); expansões revelam as outras. Futuras costeira/montanhosa/turística:
// basta adicionar entradas aqui + bounds (arquitetura preparada).
export const REGIONS = [
  { id: 'centro', name: 'Centro urbano', emoji: '🏛️', tint: 'rgba(255,213,79,0.20)',
    affinity: ['Serviços', 'Monumentos', 'Comercial'],
    desc: 'Coração administrativo. Serviços, monumentos e comércio rendem +25%.',
    unlock: { territory: 0, cityLevel: 1, cost: 0 } },
  { id: 'residencial', name: 'Área residencial', emoji: '🏡', tint: 'rgba(105,219,124,0.22)',
    affinity: ['Residencial', 'Lazer'],
    desc: 'Bairros tranquilos. Moradias e lazer rendem +25%.',
    unlock: { territory: 1, cityLevel: 2, cost: 600 } },
  { id: 'comercial', name: 'Área comercial', emoji: '🛍️', tint: 'rgba(116,192,252,0.22)',
    affinity: ['Comercial', 'Lazer'],
    desc: 'Distrito de compras. Comércio e lazer rendem +25%.',
    unlock: { territory: 1, cityLevel: 2, cost: 600 } },
  { id: 'industrial', name: 'Área industrial', emoji: '🏭', tint: 'rgba(255,169,77,0.24)',
    affinity: ['Industrial', 'Infraestrutura'],
    desc: 'Polo produtivo. Indústria e infraestrutura rendem +25%.',
    unlock: { territory: 2, cityLevel: 3, cost: 1500 } },
];

export const SPECIALIZATIONS = {
  produtividade: { id: 'produtividade', name: '⚙️ Produtividade', desc: '+25% de produção/rendimento', rateMult: 1.25 },
  eficiencia: { id: 'eficiencia', name: '♻️ Eficiência', desc: '−30% manutenção e consumo de energia/água', maintenanceMult: 0.7, useMult: 0.7 },
  capacidade: { id: 'capacidade', name: '🏗️ Capacidade', desc: '+30% moradia/serviço/estoque/logística', capacityMult: 1.3 },
  qualidade: { id: 'qualidade', name: '⭐ Qualidade', desc: '+4 satisfação e +20% cobertura de serviço', satisfactionAdd: 4, serviceMult: 1.2 },
};
export const SPECIALIZATION_OPTIONS = {
  Residencial: ['capacidade', 'qualidade'], Comercial: ['produtividade', 'eficiencia'],
  Industrial: ['produtividade', 'eficiencia'], Serviços: ['qualidade', 'capacidade'],
  Lazer: ['qualidade', 'capacidade'], Infraestrutura: ['capacidade', 'eficiencia'],
  Monumentos: ['qualidade', 'produtividade'],
  Futurista: ['produtividade', 'eficiencia'],
};

// Catálogo: [id, nome, emoji, categoria, descrição, custo, segObra, nívelDesbloqueio,
// tamanho, campos, cor, telhado, altura, forma/detalhe]
const CATALOG = [
  // Residencial (6)
  ['residencia','Residência','🏠','Residencial','Moradia para a população. A primeira é gratuita!',150,5,1,1,{rate:1,cap:30,housing:10,energyUse:2,waterUse:2,classTier:'baixa'},'#ffe3b3','#e2603f',34,'house'],
  ['casa_geminada','Casa Geminada','🏘️','Residencial','Duas casas num lote: mais moradores, classe média.',380,12,2,1,{rate:2,cap:60,housing:22,energyUse:4,waterUse:4,classTier:'media'},'#ffd8a8','#d9480f',40,'house'],
  ['predio_residencial','Prédio Residencial','🏢','Residencial','Apartamentos para muita gente da classe média.',900,30,3,1,{rate:4,cap:120,housing:55,jobs:2,energyUse:10,waterUse:10,classTier:'media'},'#dbe4ff','#4c6ef5',72,'box'],
  ['condominio','Condomínio','🌆','Residencial','Condomínio fechado de alto padrão, com área verde.',2200,60,4,2,{rate:9,cap:260,housing:90,jobs:6,energyUse:16,waterUse:14,satisfaction:4,green:4,classTier:'alta'},'#e7f5ff','#1971c2',84,'box'],
  ['torre_residencial','Torre Residencial','🏙️','Residencial','Arranha-céu de apartamentos: capacidade máxima.',4500,120,5,2,{rate:16,cap:450,housing:180,jobs:10,energyUse:30,waterUse:26,classTier:'media'},'#e5dbff','#7048e8',118,'box'],
  ['mansao','Mansão','🏰','Residencial','Poucos moradores, muito imposto e prestígio.',6000,150,6,2,{rate:30,cap:700,housing:12,jobs:8,energyUse:12,waterUse:10,satisfaction:6,green:6,classTier:'alta'},'#fff4e0','#a61e4d',58,'house'],
  // Comercial (7)
  ['mercado','Mercado','🛒','Comercial','Comércio local: moedas, empregos e alimentação do bairro.',300,10,1,1,{rate:6,cap:120,jobs:6,energyUse:4,waterUse:3,satisfaction:2,goodsUse:2,foodCap:40,commerceCap:40},'#d7f0ff','#2e9e6b',38,'house:awning'],
  ['padaria','Padaria','🥐','Comercial','Pão quentinho: alimentação forte para a vizinhança.',420,14,2,1,{rate:8,cap:150,jobs:5,energyUse:5,waterUse:3,satisfaction:3,goodsUse:2,foodCap:70,commerceCap:30},'#fff0db','#e67700',36,'house:awning'],
  ['loja_roupas','Loja de Roupas','👕','Comercial','Moda e vitrines: comércio sem alimentação.',650,20,2,1,{rate:11,cap:210,jobs:7,energyUse:6,waterUse:2,satisfaction:2,goodsUse:3,commerceCap:70},'#ffe3ec','#d6336c',42,'box:awning'],
  ['restaurante','Restaurante','🍽️','Comercial','Boa comida, boa renda e satisfação.',1100,35,3,1,{rate:17,cap:320,jobs:12,energyUse:9,waterUse:8,satisfaction:5,goodsUse:4,foodCap:90,commerceCap:60},'#ffe8cc','#c2255c',44,'box:awning'],
  ['banco','Banco','🏦','Comercial','Finanças: renda alta e empregos qualificados.',2600,70,4,1,{rate:34,cap:650,jobs:14,energyUse:10,waterUse:4,satisfaction:1,goodsUse:1,commerceCap:50},'#e6fcf5','#087f5b',66,'box'],
  ['shopping','Shopping Center','🛍️','Comercial','Templo do consumo: enorme renda e empregos.',7000,180,5,2,{rate:75,cap:1500,jobs:45,energyUse:40,waterUse:24,satisfaction:6,goodsUse:12,foodCap:200,commerceCap:300,pollution:3},'#d3f9d8','#2b8a3e',62,'box'],
  ['hotel','Hotel','🏨','Comercial','Turismo e eventos: renda alta, atrai visitantes.',5200,140,5,2,{rate:52,cap:1000,jobs:30,energyUse:28,waterUse:22,satisfaction:4,goodsUse:6,foodCap:80,commerceCap:120},'#fff3bf','#f08c00',92,'box'],
  // Industrial (8)
  ['oficina','Oficina / Indústria','🏭','Industrial','Produção industrial: maior renda, mas polui.',500,20,1,1,{rate:11,cap:220,jobs:10,energyUse:8,waterUse:6,satisfaction:-4,processRate:3,pollution:6},'#e8e2d9','#7a6a58',44,'box:chimney'],
  ['fazenda','Fazenda','🚜','Industrial','Produz matéria-prima (alimentos) para a cadeia.',450,18,2,1,{rate:5,cap:120,jobs:8,energyUse:3,waterUse:12,satisfaction:1,rawRate:5,green:3},'#e9fac8','#5c940d',30,'house:silo'],
  ['mineradora','Mineradora','⛏️','Industrial','Extrai minério: muita matéria-prima, muita poluição.',1300,45,3,1,{rate:14,cap:300,jobs:16,energyUse:14,waterUse:8,satisfaction:-6,rawRate:10,pollution:12},'#e7e5e4','#57534e',48,'box:chimney'],
  ['fabrica_alimentos','Fábrica de Alimentos','🥫','Industrial','Transforma matéria-prima em produtos p/ o comércio.',1600,50,3,1,{rate:22,cap:450,jobs:20,energyUse:16,waterUse:12,satisfaction:-3,processRate:9,pollution:7},'#ffe8cc','#d9480f',52,'box:chimney'],
  ['fabrica_texteis','Fábrica Têxtil','🧵','Industrial','Tecidos e roupas para as lojas da cidade.',2100,65,4,1,{rate:28,cap:560,jobs:26,energyUse:18,waterUse:14,satisfaction:-3,processRate:11,pollution:8},'#e5dbff','#5f3dc4',54,'box:chimney'],
  ['siderurgica','Siderúrgica','🔩','Industrial','Aço pesado: renda enorme, poluição idem.',6000,160,5,2,{rate:70,cap:1400,jobs:50,energyUse:55,waterUse:30,satisfaction:-9,processRate:22,pollution:24},'#dee2e6','#343a40',70,'box:chimney'],
  ['deposito','Depósito','📦','Industrial','Armazena matéria-prima e produtos da cadeia.',700,22,2,1,{rate:3,cap:80,jobs:4,energyUse:4,waterUse:1,storageCap:400,logisticsCap:4},'#f1f3f5','#868e96',40,'box:warehouse'],
  ['centro_distribuicao','Centro de Distribuição','🚚','Industrial','Logística pesada: estoque e caminhões p/ a cidade.',3400,90,4,2,{rate:12,cap:260,jobs:22,energyUse:16,waterUse:4,satisfaction:-2,storageCap:1500,logisticsCap:20,pollution:5},'#e7f5ff','#1864ab',50,'box:warehouse'],
  // Serviços públicos (8)
  ['prefeitura','Prefeitura','🏛️','Serviços','Centro administrativo. Impostos, energia e água iniciais.',0,3,1,2,{rate:2,cap:60,jobs:4,energy:30,water:50,satisfaction:2,unique:true},'#f4e3c1','#3b6ea5',54,'box:dome'],
  ['escola','Escola','🎓','Serviços','Educação para os moradores.',600,25,1,1,{rate:2,cap:60,jobs:8,energyUse:5,waterUse:4,satisfaction:6,serviceType:'educacao',serviceCap:60},'#fff3c9','#8e5bb5',42,'house'],
  ['posto','Posto de Saúde','🏥','Serviços','Saúde básica para a população.',650,25,1,1,{rate:2,cap:60,jobs:8,energyUse:5,waterUse:4,satisfaction:6,serviceType:'saude',serviceCap:60},'#ffffff','#e04b5a',42,'box:cross'],
  ['delegacia','Delegacia','🚓','Serviços','Segurança pública para o bairro.',900,32,2,1,{rate:2,cap:60,jobs:12,energyUse:6,waterUse:3,satisfaction:5,serviceType:'seguranca',serviceCap:90},'#dbe4ff','#364fc7',44,'box'],
  ['bombeiros','Corpo de Bombeiros','🚒','Serviços','Combate a incêndios e resgates.',1000,35,2,1,{rate:2,cap:60,jobs:12,energyUse:6,waterUse:8,satisfaction:5,serviceType:'bombeiros',serviceCap:90},'#ffe3e3','#c92a2a',44,'box:tower'],
  ['hospital','Hospital','🏨','Serviços','Saúde completa para a cidade inteira.',4200,110,4,2,{rate:8,cap:200,jobs:40,energyUse:30,waterUse:24,satisfaction:9,serviceType:'saude',serviceCap:350},'#ffffff','#e03131',78,'box:cross'],
  ['universidade','Universidade','🏫','Serviços','Ensino superior, pesquisa e prestígio.',4800,130,4,2,{rate:10,cap:240,jobs:36,energyUse:26,waterUse:16,satisfaction:10,green:5,serviceType:'educacao',serviceCap:320},'#fff4e0','#7048e8',64,'box:dome'],
  ['centro_social','Centro Social','🤝','Serviços','Apoio social: satisfação e segurança comunitária.',800,28,3,1,{rate:1,cap:40,jobs:7,energyUse:4,waterUse:3,satisfaction:7,serviceType:'seguranca',serviceCap:40},'#d3f9d8','#2f9e44',38,'house'],
  // Lazer (6)
  ['parque','Parque','🌳','Lazer','Lazer e natureza: aumenta muito a satisfação.',200,8,1,1,{jobs:1,satisfaction:8,green:10,serviceType:'lazer',serviceCap:60},'#8fd97a','#3f9e4d',10,'park'],
  ['praca','Praça','⛲','Lazer','Praça com fonte: ponto de encontro do bairro.',350,12,2,1,{rate:1,cap:30,jobs:2,energyUse:2,waterUse:4,satisfaction:7,green:6,serviceType:'lazer',serviceCap:80},'#b2f2bb','#2b8a3e',12,'park:fountain'],
  ['cinema','Cinema','🎬','Lazer','Filmes e pipoca: lazer que também fatura.',1200,40,3,1,{rate:14,cap:280,jobs:10,energyUse:12,waterUse:4,satisfaction:8,goodsUse:2,serviceType:'lazer',serviceCap:150},'#e5dbff','#862e9c',50,'box'],
  ['museu','Museu','🏺','Lazer','Cultura e história da cidade.',2000,60,4,1,{rate:10,cap:220,jobs:9,energyUse:8,waterUse:3,satisfaction:9,serviceType:'lazer',serviceCap:140},'#f4e3c1','#b08968',52,'box:dome'],
  ['estadio','Estádio','🏟️','Lazer','Futebol e grandes eventos para a cidade.',6500,170,5,2,{rate:45,cap:950,jobs:35,energyUse:34,waterUse:18,satisfaction:12,goodsUse:5,pollution:4,serviceType:'lazer',serviceCap:500},'#d3f9d8','#1971c2',56,'box:stadium'],
  ['parque_aquatico','Parque Aquático','🏊','Lazer','Piscinas e tobogãs: lazer de verão.',3800,100,5,2,{rate:30,cap:620,jobs:24,energyUse:22,waterUse:40,satisfaction:11,green:4,serviceType:'lazer',serviceCap:320},'#a5d8ff','#1c7ed6',34,'park:pool'],
  // Infraestrutura (7)
  ['usina','Usina de Energia','⚡','Infraestrutura','Gera energia p/ a cidade crescer sem apagões.',700,30,1,1,{rate:3,cap:90,jobs:5,energy:60,satisfaction:-1,pollution:4},'#dfe9f5','#f2b63c',48,'box:bolt'],
  ['torre_agua','Torre de Água','💧','Infraestrutura','Abastecimento de água para os bairros.',650,26,2,1,{rate:2,cap:60,jobs:4,energyUse:4,water:90,satisfaction:2,serviceType:'agua',serviceCap:120},'#d0ebff','#1971c2',66,'box:watertower'],
  ['saneamento','Estação de Saneamento','🚰','Infraestrutura','Tratamento de esgoto: saúde e meio ambiente.',1400,48,3,1,{rate:3,cap:90,jobs:10,energyUse:12,water:40,satisfaction:5,green:4,serviceType:'saneamento',serviceCap:220},'#e6fcf5','#0ca678',42,'box:silo'],
  ['reciclagem','Central de Reciclagem','♻️','Infraestrutura','Limpeza urbana e reciclagem: reduz a poluição.',1100,40,3,1,{rate:6,cap:140,jobs:12,energyUse:8,waterUse:5,satisfaction:5,green:14,serviceType:'limpeza',serviceCap:200},'#d3f9d8','#2b8a3e',42,'box:recycle'],
  ['terminal_onibus','Terminal de Ônibus','🚌','Infraestrutura','Transporte público: mobilidade para todos.',1500,50,3,1,{rate:8,cap:180,jobs:14,energyUse:8,waterUse:3,satisfaction:6,pollution:3,serviceType:'transporte',serviceCap:240},'#fff3bf','#e67700',40,'box:bus'],
  ['garagem_caminhoes','Garagem de Caminhões','🚛','Infraestrutura','Frota de caminhões: mais capacidade logística.',900,34,2,1,{rate:4,cap:100,jobs:8,energyUse:5,waterUse:2,satisfaction:-1,logisticsCap:14,pollution:4},'#e7f5ff','#1864ab',38,'box:warehouse'],
  ['usina_solar','Usina Solar','☀️','Infraestrutura','Energia limpa, sem poluição.',3000,80,4,2,{rate:8,cap:200,jobs:6,energy:140,satisfaction:4,green:8},'#fff3bf','#fab005',26,'box:solar'],
  // Monumentos (4)
  ['monumento_fundadores','Monumento aos Fundadores','🗿','Monumentos','Homenagem a quem fundou a cidade. Prestígio e turismo.',1800,60,3,1,{rate:8,cap:180,jobs:3,energyUse:2,waterUse:1,satisfaction:8,green:3},'#e9ecef','#868e96',74,'box:obelisk'],
  ['torre_relogio','Torre do Relógio','🕰️','Monumentos','Símbolo do centro: todo mundo acerta o relógio por ela.',2600,75,4,1,{rate:12,cap:260,jobs:4,energyUse:3,waterUse:1,satisfaction:9},'#f4e3c1','#a61e4d',96,'box:clocktower'],
  ['estatua_cidade','Estátua da Cidade','🗽','Monumentos','Ícone turístico dos cartões-postais.',5500,140,5,2,{rate:26,cap:560,jobs:8,energyUse:5,waterUse:2,satisfaction:12,green:4},'#c3fae8','#0ca678',104,'box:statue'],
  // Futurista / espacial (7) — Fase 5, era avançada (nível 7+)
  ['centro_ia','Centro de IA','🤖','Futurista','Inteligência artificial municipal: produtividade de toda a cidade.',18000,240,7,2,{rate:60,cap:1200,jobs:25,energyUse:45,waterUse:10,satisfaction:4,aiBoost:0.08},'#d0bfff','#5f3dc4',80,'box:dome'],
  ['fabrica_robotica','Fábrica Robótica','🦾','Futurista','Automação industrial: processa muito e reduz salários/manutenção.',22000,280,7,2,{rate:90,cap:1800,jobs:15,energyUse:60,waterUse:16,satisfaction:-2,processRate:35,pollution:8,automation:0.06},'#e7f5ff','#1864ab',64,'box:chimney'],
  ['laboratorio_bio','Laboratório de Biotecnologia','🧬','Futurista','Pesquisa biológica: saúde, alimentos e satisfação.',16000,220,7,1,{rate:45,cap:900,jobs:30,energyUse:32,waterUse:20,satisfaction:7,serviceType:'saude',serviceCap:250,green:6},'#d3f9d8','#087f5b',58,'box:dome'],
  ['usina_fusao','Usina de Fusão','☀️','Futurista','Energia avançada quase ilimitada e limpa.',30000,360,8,2,{rate:35,cap:800,jobs:18,energy:500,satisfaction:5,green:10},'#fff3bf','#e8590c',72,'box:solar'],
  ['torre_telecom','Torre de Telecomunicações','📡','Futurista','Cidade inteligente conectada: satisfação e comércio.',12000,180,7,1,{rate:40,cap:850,jobs:12,energyUse:18,waterUse:4,satisfaction:8,commerceCap:200,aiBoost:0.03},'#a5d8ff','#1971c2',120,'box:tower'],
  ['centro_espacial','Centro Espacial','🚀','Futurista','Pesquisa aeroespacial e missões de exploração.',40000,480,8,2,{rate:70,cap:1500,jobs:60,energyUse:80,waterUse:24,satisfaction:10,spaceProgram:true},'#e5dbff','#3b2d8f',90,'box:rocket'],
  ['plataforma_satelites','Plataforma de Satélites','🛰️','Futurista','Satélites de logística e comunicação orbital.',26000,320,8,2,{rate:55,cap:1100,jobs:22,energyUse:50,waterUse:8,satisfaction:6,logisticsCap:40,satellite:0.10},'#dbe4ff','#364fc7',66,'box:dish'],
  ['arco_triunfo','Arco do Triunfo','🏛️','Monumentos','Marco monumental das grandes conquistas.',9000,220,6,2,{rate:40,cap:850,jobs:10,energyUse:6,waterUse:2,satisfaction:14,green:5},'#fff4e0','#e8590c',88,'box:arch'],
];

export const BUILDINGS = {};
for (const [id, name, emoji, category, desc, baseCost, buildSec, unlockLevel, size, f, color, roof, height, shapeDetail] of CATALOG) {
  const [shape, detail] = shapeDetail.split(':');
  // Fase 4 (simulação de 14 dias): edifícios avançados custavam pouco perto
  // do rendimento acumulado e o tesouro inflava. Escala de custo por faixa
  // de desbloqueio, centralizada aqui para ajuste fino com playtest.
  const costScale = unlockLevel >= 7 ? 1 : unlockLevel >= 6 ? 6 : unlockLevel >= 5 ? 4 : unlockLevel >= 4 ? 2.5 : 1;
  const cost = Math.round(baseCost * costScale);
  BUILDINGS[id] = {
    id, name, emoji, category, desc, cost, buildSec, unlockLevel, size,
    rate: 0, cap: 0, housing: 0, jobs: 0, energy: 0, energyUse: 0, water: 0, waterUse: 0,
    satisfaction: 0, pollution: 0, green: 0, color, colorDark: color, roof, height, shape, detail,
    maintenance: Math.round(baseCost * BALANCE.maintenanceRate * 100) / 100,
    ...f,
  };
}
export const BUILD_ORDER = Object.values(BUILDINGS)
  .sort((a, b) => (a.unlockLevel - b.unlockLevel) || (a.cost - b.cost)).map((d) => d.id);

export const MISSIONS = [
  { id: 'm_prefeitura', title: 'Fundar a cidade', desc: 'Construa a Prefeitura', metric: 'built_prefeitura', target: 1, rewardCoins: 200, rewardGems: 0 },
  { id: 'm_residencia', title: 'Primeiros moradores', desc: 'Construa 1 residência', metric: 'built_residencia', target: 1, rewardCoins: 150, rewardGems: 0 },
  { id: 'm_mercado', title: 'Abrir o comércio', desc: 'Construa 1 mercado', metric: 'built_mercado', target: 1, rewardCoins: 250, rewardGems: 5 },
  { id: 'm_coleta', title: 'Caixa cheio', desc: 'Colete 100 moedas dos edifícios', metric: 'collected', target: 100, rewardCoins: 200, rewardGems: 0 },
  { id: 'm_pop20', title: 'Cidade crescendo', desc: 'Alcance 20 habitantes', metric: 'population', target: 20, rewardCoins: 400, rewardGems: 5 },
  { id: 'm_melhoria', title: 'Reforma geral', desc: 'Melhore 1 edifício', metric: 'upgraded', target: 1, rewardCoins: 300, rewardGems: 5 },
  { id: 'm_expansao', title: 'Novos horizontes', desc: 'Expanda o território 1 vez', metric: 'expansions', target: 1, rewardCoins: 500, rewardGems: 10 },
  { id: 'm_pop50', title: 'Bairro consolidado', desc: 'Alcance 50 habitantes', metric: 'population', target: 50, rewardCoins: 800, rewardGems: 10 },
  { id: 'm_regiao', title: 'Nova região', desc: 'Desbloqueie 2 regiões', metric: 'regionsUnlocked', target: 2, rewardCoins: 1000, rewardGems: 10 },
  { id: 'm_gestor', title: 'Equipe de gestão', desc: 'Recrute 1 gestor', metric: 'managersRecruited', target: 1, rewardCoins: 600, rewardGems: 5 },
  { id: 'm_cadeia', title: 'Cadeia produtiva', desc: 'Produza 200 produtos na cadeia', metric: 'goodsProduced', target: 200, rewardCoins: 1200, rewardGems: 10 },
  { id: 'm_pop200', title: 'Cidade de verdade', desc: 'Alcance 200 habitantes', metric: 'population', target: 200, rewardCoins: 2500, rewardGems: 20 },
  { id: 'm_nivel5', title: 'Metrópole em formação', desc: 'Alcance o nível 5 da cidade', metric: 'cityLevel', target: 5, rewardCoins: 3000, rewardGems: 25 },
];

export const PERIOD_MISSION_TEMPLATES = [
  { id: 'coletar', title: 'Coletar moedas', desc: 'Colete {target} moedas', metric: 'collected', daily: 300, weekly: 2500, rewardCoins: 250, rewardGems: 2 },
  { id: 'construir', title: 'Obra do dia', desc: 'Construa {target} edifício(s)', metric: 'built', daily: 1, weekly: 6, rewardCoins: 300, rewardGems: 2 },
  { id: 'melhorar', title: 'Reformas', desc: 'Melhore {target} edifício(s)', metric: 'upgraded', daily: 1, weekly: 5, rewardCoins: 300, rewardGems: 3 },
  { id: 'produzir', title: 'Produção local', desc: 'Produza {target} produtos', metric: 'goodsProduced', daily: 60, weekly: 600, rewardCoins: 350, rewardGems: 3 },
  { id: 'populacao', title: 'Cidade cheia', desc: 'Alcance {target} habitantes', metric: 'population', daily: 30, weekly: 120, rewardCoins: 400, rewardGems: 4 },
];

export const ACHIEVEMENTS = [
  { id: 'a_primeira_obra', title: '🏗️ Primeira obra', desc: 'Construa 1 edifício', metric: 'built', target: 1, rewardCoins: 100, rewardGems: 0 },
  { id: 'a_construtor', title: '🏙️ Construtor', desc: 'Construa 25 edifícios', metric: 'built', target: 25, rewardCoins: 1500, rewardGems: 10 },
  { id: 'a_coletor', title: '🪙 Coletor', desc: 'Colete 10.000 moedas', metric: 'collected', target: 10000, rewardCoins: 2000, rewardGems: 15 },
  { id: 'a_populoso', title: '👥 Populoso', desc: 'Alcance 500 habitantes', metric: 'population', target: 500, rewardCoins: 4000, rewardGems: 25 },
  { id: 'a_industrial', title: '🏭 Polo industrial', desc: 'Produza 2.000 produtos', metric: 'goodsProduced', target: 2000, rewardCoins: 3000, rewardGems: 20 },
  { id: 'a_gestores', title: '🧑‍💼 Time de gestores', desc: 'Recrute 5 gestores', metric: 'managersRecruited', target: 5, rewardCoins: 2500, rewardGems: 15 },
  { id: 'a_regioes', title: '🗺️ Quatro regiões', desc: 'Desbloqueie as 4 regiões', metric: 'regionsUnlocked', target: 4, rewardCoins: 5000, rewardGems: 30 },
  { id: 'a_crise', title: '🦸 Gestão de crise', desc: 'Resolva 3 crises', metric: 'crisesResolved', target: 3, rewardCoins: 1800, rewardGems: 12 },
  // Fase 13: conquistas espaciais (mesmo sistema de métricas; recompensas
  // equilibradas + prestígio espacial registrado no programa).
  { id: 'a_esp_primeiro_satelite', title: '🛰️ Primeiro satélite', desc: 'Lance 1 satélite/ativo orbital', metric: 'spaceSatellites', target: 1, rewardCoins: 3000, rewardGems: 10 },
  { id: 'a_esp_primeira_missao', title: '🚀 Primeira missão espacial', desc: 'Conclua 1 missão do programa espacial', metric: 'spaceMissions', target: 1, rewardCoins: 4000, rewardGems: 12 },
  { id: 'a_esp_lua', title: '🌙 Pés na Lua', desc: 'Conclua uma missão à Lua', metric: 'spaceMoon', target: 1, rewardCoins: 8000, rewardGems: 20 },
  { id: 'a_esp_primeira_colonia', title: '🏙️ Primeira colônia', desc: 'Funde 1 colônia extraterrestre', metric: 'spaceColonies', target: 1, rewardCoins: 15000, rewardGems: 30 },
  { id: 'a_esp_primeira_rota', title: '🛣️ Primeira rota interplanetária', desc: 'Abra 1 rota interplanetária', metric: 'spaceRoutes', target: 1, rewardCoins: 6000, rewardGems: 15 },
  { id: 'a_esp_estacao', title: '🌌 Estação orbital', desc: 'Tenha 1 estação orbital ativa', metric: 'spaceStation', target: 1, rewardCoins: 10000, rewardGems: 25 },
  { id: 'a_esp_mineracao', title: '⛏️ Mineração extraterrestre', desc: 'Extraia 500 minerais fora da Terra', metric: 'spaceMined', target: 500, rewardCoins: 12000, rewardGems: 25 },
  { id: 'a_esp_economia', title: '💰 Economia interplanetária', desc: 'Movimente 🪙 100 mil em comércio interplanetário', metric: 'spaceTrade', target: 100000, rewardCoins: 20000, rewardGems: 40 },
  { id: 'a_esp_multiplanetaria', title: '✨ Civilização multiplanetária', desc: 'Tenha colônias em 3 destinos diferentes', metric: 'spaceMultiplanetary', target: 3, rewardCoins: 40000, rewardGems: 80 },
  { id: 'a_cos_primeira_mega', title: '🌌 Primeira megaconstrução', desc: 'Conclua 1 megaconstrução cósmica', metric: 'cosmosMega', target: 1, rewardCoins: 60000, rewardGems: 60 },
  { id: 'a_cos_cidade_orbital', title: '🌆 Cidade orbital', desc: 'Conclua 1 cidade orbital', metric: 'cosmosOrbitalCity', target: 1, rewardCoins: 90000, rewardGems: 80 },
  { id: 'a_cos_energia', title: '☀️ Infraestrutura energética espacial', desc: 'Construa 3 fontes de energia avançada', metric: 'cosmosEnergy', target: 3, rewardCoins: 40000, rewardGems: 40 },
  { id: 'a_cos_planeta', title: '🪐 Primeiro planeta transformado', desc: 'Conclua 1 projeto de engenharia planetária', metric: 'cosmosTerraform', target: 1, rewardCoins: 70000, rewardGems: 70 },
  { id: 'a_cos_colonia_interestelar', title: '✨ Primeira colônia interestelar', desc: 'Funde 1 colônia em outro sistema estelar', metric: 'cosmosInterstellarColony', target: 1, rewardCoins: 100000, rewardGems: 100 },
  { id: 'a_cos_alianca', title: '🤝 Primeira aliança entre sistemas', desc: 'Firme 1 aliança interestelar', metric: 'cosmosAlliance', target: 1, rewardCoins: 50000, rewardGems: 50 },
  { id: 'a_cos_economia', title: '🌠 Economia interestelar', desc: 'Movimente 🪙 5 milhões em economia cósmica', metric: 'cosmosEconomy', target: 5000000, rewardCoins: 120000, rewardGems: 120 },
  { id: 'a_cos_civilizacao', title: '♾️ Civilização de escala cósmica', desc: 'Alcance a classificação cósmica', metric: 'cosmosClass', target: 5, rewardCoins: 250000, rewardGems: 250 },
  // Fase 15: conquistas de diplomacia com civilizações autônomas simuladas.
  { id: 'a_civ_primeiro_tratado', title: '🏳️ Primeiro tratado', desc: 'Firme 1 tratado com uma civilização autônoma', metric: 'civ15Treaties', target: 1, rewardCoins: 8000, rewardGems: 20 },
  { id: 'a_civ_projeto_conjunto', title: '🤝 Projeto conjunto', desc: 'Conclua 1 projeto conjunto com uma civilização', metric: 'civ15Joint', target: 1, rewardCoins: 20000, rewardGems: 35 },
  { id: 'a_civ_ajuda', title: '🛟 Mão amiga', desc: 'Ofereça 🪙 50 mil em ajuda a civilizações', metric: 'civ15Aid', target: 50000, rewardCoins: 15000, rewardGems: 25 },
  { id: 'a_civ_diplomata', title: '🕊️ Diplomata', desc: 'Tenha 5 propostas aceitas por civilizações', metric: 'civ15Proposals', target: 5, rewardCoins: 25000, rewardGems: 40 },
  // Fase 16: conquistas de ecossistemas/biodiversidade.
  { id: 'a_eco_primeiro_projeto', title: '🌿 Guardião do vale', desc: 'Conclua 1 projeto de sustentabilidade', metric: 'eco16Projects', target: 1, rewardCoins: 12000, rewardGems: 25 },
  { id: 'a_eco_area_protegida', title: '🏞️ Terra protegida', desc: 'Crie 3 áreas protegidas', metric: 'eco16Protected', target: 3, rewardCoins: 18000, rewardGems: 30 },
  { id: 'a_eco_biodiversidade', title: '🦋 Equilíbrio vivo', desc: 'Alcance biodiversidade média 75', metric: 'eco16Biodiversity', target: 75, rewardCoins: 30000, rewardGems: 45 },
  { id: 'a_eco_eventos', title: '🌦️ Resposta ambiental', desc: 'Resolva 5 eventos ambientais', metric: 'eco16Events', target: 5, rewardCoins: 20000, rewardGems: 35 },
  // Fase 17: sociedade avançada, cultura e desenvolvimento humano
  { id: 'a_hum_primeiro_programa', title: '👥 Gente em primeiro lugar', desc: 'Conclua 1 programa social ou cultural', metric: 'hum17Programs', target: 1, rewardCoins: 12000, rewardGems: 25 },
  { id: 'a_hum_desenvolvimento', title: '📈 Desenvolvimento humano', desc: 'Alcance desenvolvimento humano 70', metric: 'hum17Development', target: 70, rewardCoins: 30000, rewardGems: 45 },
  { id: 'a_hum_participacao', title: '🗳️ Voz da comunidade', desc: 'Decida 3 consultas ou demandas comunitárias', metric: 'hum17Consultations', target: 3, rewardCoins: 18000, rewardGems: 30 },
  { id: 'a_hum_turismo', title: '🧳 Destino desejado', desc: 'Alcance turismo 60 (cultural, histórico, natural e espacial)', metric: 'hum17Tourism', target: 60, rewardCoins: 24000, rewardGems: 40 },
  // Fase 18: tecnologias do futuro e transformação das civilizações
  { id: 'a_fut_primeira_pesquisa', title: '💠 Primeira pesquisa do futuro', desc: 'Conclua 1 patamar de tecnologia do futuro', metric: 'fut18Research', target: 1, rewardCoins: 20000, rewardGems: 35 },
  { id: 'a_fut_sistemas', title: '🌆 Cidade transformada', desc: 'Implante 10 níveis de sistemas do futuro', metric: 'fut18Systems', target: 10, rewardCoins: 40000, rewardGems: 55 },
  { id: 'a_fut_indice', title: '📈 Índice tecnológico', desc: 'Alcance índice tecnológico 60', metric: 'fut18Tech', target: 60, rewardCoins: 60000, rewardGems: 70 },
  { id: 'a_fut_nova_era', title: '♾️ Nova era civilizacional', desc: 'Alcance uma era além da Futurista Avançada', metric: 'fut18Era', target: 1, rewardCoins: 100000, rewardGems: 100 },
  // Fase 19: universo vivo, história dinâmica e organizações globais
  { id: 'a_uni_historia', title: '📜 Historiador do universo', desc: 'Registre 25 acontecimentos na história do universo', metric: 'uni19History', target: 25, rewardCoins: 30000, rewardGems: 45 },
  { id: 'a_uni_emergente', title: '✨ Testemunha do emergente', desc: 'Presencie 5 acontecimentos emergentes com causa identificável', metric: 'uni19Emergent', target: 5, rewardCoins: 40000, rewardGems: 55 },
  { id: 'a_uni_organizacoes', title: '🌐 Cidadão do universo', desc: 'Adira a 3 organizações globais', metric: 'uni19Orgs', target: 3, rewardCoins: 25000, rewardGems: 40 },
  { id: 'a_uni_voto', title: '🗳️ Voz entre civilizações', desc: 'Vote em 3 resoluções de organizações globais', metric: 'uni19Votes', target: 3, rewardCoins: 35000, rewardGems: 50 },
  // Fase 20: expansão cósmica integrada
  { id: 'a_exp_primeira_expedicao', title: '🧭 Primeira expedição avançada', desc: 'Envie 1 expedição a uma região interestelar', metric: 'exp20Expeditions', target: 1, rewardCoins: 60000, rewardGems: 50 },
  { id: 'a_exp_descobertas', title: '🔭 Cartógrafo de fronteira', desc: 'Registre 4 descobertas astronômicas', metric: 'exp20Discoveries', target: 4, rewardCoins: 90000, rewardGems: 70 },
  { id: 'a_exp_territorio', title: '🏙️ Território interestelar', desc: 'Funde 1 território numa região nova', metric: 'exp20Colonies', target: 1, rewardCoins: 120000, rewardGems: 90 },
  { id: 'a_exp_rede', title: '🛰️ Rede interestelar', desc: 'Abra 4 rotas da rede de transporte interestelar', metric: 'exp20Routes', target: 4, rewardCoins: 80000, rewardGems: 60 },
  { id: 'a_exp_mediacao', title: '⚖️ Mediador cósmico', desc: 'Medie 2 competições por oportunidades', metric: 'exp20Mediations', target: 2, rewardCoins: 70000, rewardGems: 55 },
  // Fase 21: civilizações ultraavançadas e pós-planetárias
  { id: 'a_post_estagio', title: '🌌 Civilização pós-planetária', desc: 'Alcance o estágio pós-planetário (índice 3)', metric: 'post21Stage', target: 3, rewardCoins: 150000, rewardGems: 100 },
  { id: 'a_post_instituicoes', title: '🌐 Sociedade interestelar', desc: 'Construa 4 instituições interestelares', metric: 'post21Institutions', target: 4, rewardCoins: 100000, rewardGems: 70 },
  { id: 'a_post_regioes', title: '🏛️ Governo distribuído', desc: 'Crie 2 governos regionais pós-planetários', metric: 'post21Regions', target: 2, rewardCoins: 110000, rewardGems: 75 },
  { id: 'a_post_investimento', title: '📈 Investidor interestelar', desc: 'Amadureça 2 investimentos interestelares', metric: 'post21Investments', target: 2, rewardCoins: 120000, rewardGems: 80 },
  { id: 'a_post_cultura', title: '🎭 Identidades de muitos mundos', desc: 'Faça 3 ações culturais interestelares', metric: 'post21Culture', target: 3, rewardCoins: 90000, rewardGems: 65 },
  { id: 'a_mega22_primeira', title: '🏗️ Escala astronômica', desc: 'Conclua 1 megaconstrução cósmica da Fase 22', metric: 'mega22Built', target: 1, rewardCoins: 250000, rewardGems: 120 },
  { id: 'a_mega22_energia', title: '🌟 Engenharia estelar', desc: 'Entregue 1.500 de energia estelar por dia', metric: 'mega22Energy', target: 1500, rewardCoins: 300000, rewardGems: 140 },
  { id: 'a_mega22_habitat', title: '🏝️ Habitat gigantesco', desc: 'Alcance 20.000 habitantes em habitats gigantescos', metric: 'mega22HabitatPop', target: 20000, rewardCoins: 280000, rewardGems: 130 },
  { id: 'a_mega22_rede', title: '🕸️ Rede cósmica', desc: 'Crie 3 redes cósmicas entre estruturas/territórios', metric: 'mega22Links', target: 3, rewardCoins: 200000, rewardGems: 100 },
  { id: 'a_mega22_legado', title: '🏛️ Legado monumental', desc: 'Registre 2 monumentos no legado das megaconstruções', metric: 'mega22Legacy', target: 2, rewardCoins: 350000, rewardGems: 160 },
  { id: 'a_phen23_centro', title: '🔭 Ciência avançada', desc: 'Construa 2 centros científicos avançados', metric: 'phen23Centers', target: 2, rewardCoins: 200000, rewardGems: 100 },
  { id: 'a_phen23_missoes', title: '🌌 Explorador de fenômenos', desc: 'Conclua 5 missões a fenômenos cósmicos', metric: 'phen23Missions', target: 5, rewardCoins: 300000, rewardGems: 130 },
  { id: 'a_phen23_pesquisa', title: '🧪 Fronteira do conhecimento', desc: 'Conclua 4 pesquisas longas da Fase 23', metric: 'phen23Research', target: 4, rewardCoins: 320000, rewardGems: 140 },
  { id: 'a_phen23_descoberta', title: '✨ Descoberta rara', desc: 'Registre 2 descobertas raras não repetitivas', metric: 'phen23Discoveries', target: 2, rewardCoins: 400000, rewardGems: 170 },
  { id: 'a_phen23_colaborativa', title: '🤝 Ciência sem fronteiras', desc: 'Conclua 1 projeto de ciência colaborativa', metric: 'phen23Joint', target: 1, rewardCoins: 350000, rewardGems: 150 },
  { id: 'a_gov24_org', title: '🏛️ Ordem universal', desc: 'Adira ou funde 2 organizações interestelares', metric: 'gov24Orgs', target: 2, rewardCoins: 250000, rewardGems: 110 },
  { id: 'a_gov24_lei', title: '📜 Legislador cósmico', desc: 'Aprove 2 leis interestelares em assembleia', metric: 'gov24Laws', target: 2, rewardCoins: 300000, rewardGems: 130 },
  { id: 'a_gov24_projeto', title: '🏗️ Interesse coletivo', desc: 'Conclua 1 projeto coletivo interestelar', metric: 'gov24Projects', target: 1, rewardCoins: 350000, rewardGems: 150 },
  { id: 'a_gov24_tratado', title: '🤝 Diplomacia avançada', desc: 'Assine 2 tratados interestelares', metric: 'gov24Treaties', target: 2, rewardCoins: 280000, rewardGems: 120 },
  { id: 'a_gov24_voto', title: '🗳️ Voz na assembleia', desc: 'Vote em 5 assembleias interestelares', metric: 'gov24Votes', target: 5, rewardCoins: 200000, rewardGems: 90 },
  { id: 'a_reg25_regioes', title: '🕸️ Escala regional', desc: 'Administre 3 regiões cósmicas', metric: 'reg25Regions', target: 3, rewardCoins: 300000, rewardGems: 120 },
  { id: 'a_reg25_rede', title: '🧭 Rede de rede', desc: 'Conclua 2 projetos de infraestrutura de rede', metric: 'reg25Networks', target: 2, rewardCoins: 350000, rewardGems: 140 },
  { id: 'a_reg25_reserva', title: '🔋 Reserva estratégica', desc: 'Acumule 20.000 de reserva energética regional', metric: 'reg25Reserve', target: 20000, rewardCoins: 280000, rewardGems: 110 },
  { id: 'a_reg25_habitats', title: '🏝️ Habitats interligados', desc: 'Crie 1 rede de habitats interligados', metric: 'reg25HabitatNetworks', target: 1, rewardCoins: 300000, rewardGems: 120 },
  { id: 'a_reg25_comercio', title: '⚓ Comércio inter-regional', desc: 'Mova 500 recursos entre regiões', metric: 'reg25Trade', target: 500, rewardCoins: 320000, rewardGems: 130 },
  { id: 'a_deep26_era', title: '🌠 Era universal', desc: 'Alcance a 3ª era universal pelo estado do universo', metric: 'deep26Era', target: 2, rewardCoins: 350000, rewardGems: 140 },
  { id: 'a_deep26_anos', title: '⏳ Longuíssimo prazo', desc: 'Simule 100 anos universais em resumo', metric: 'deep26Years', target: 100, rewardCoins: 300000, rewardGems: 120 },
  { id: 'a_deep26_adaptacao', title: '⭐ Adaptação estelar', desc: 'Adapte 3 regiões às suas estrelas', metric: 'deep26Adaptations', target: 3, rewardCoins: 320000, rewardGems: 130 },
  { id: 'a_deep26_historia', title: '📜 Linha do tempo universal', desc: 'Registre 25 acontecimentos universais reais', metric: 'deep26Timeline', target: 25, rewardCoins: 280000, rewardGems: 110 },
  { id: 'a_deep26_surgimento', title: '🌱 Nova civilização', desc: 'Presencie o surgimento de 1 civilização simulada', metric: 'deep26Emergences', target: 1, rewardCoins: 380000, rewardGems: 150 },
  { id: 'a_auto27_decisoes', title: '🤖 Universo autônomo', desc: 'Registre 100 decisões autônomas explicáveis', metric: 'auto27Decisions', target: 100, rewardCoins: 320000, rewardGems: 130 },
  { id: 'a_auto27_diplomacia', title: '🕊️ Diplomacia autônoma', desc: 'Registre 10 decisões diplomáticas autônomas', metric: 'auto27Diplomatic', target: 10, rewardCoins: 300000, rewardGems: 120 },
  { id: 'a_auto27_emergente', title: '✨ Emergência', desc: 'Presencie 5 eventos emergentes com causa', metric: 'auto27Emergent', target: 5, rewardCoins: 340000, rewardGems: 140 },
  { id: 'a_auto27_personalidade', title: '🎭 Civilização que muda', desc: 'Presencie 2 mudanças de perfil civilizacional', metric: 'auto27Personality', target: 2, rewardCoins: 320000, rewardGems: 130 },
  { id: 'a_auto27_comercio', title: '⚓ Comércio entre IAs', desc: 'Registre 3 compras autônomas conservadas', metric: 'auto27Trades', target: 3, rewardCoins: 300000, rewardGems: 120 },
  { id: 'a_uni28_mercados', title: '🌌 Mercados universais', desc: 'Faça 10 operações em mercados inter-regionais', metric: 'uni28Trades', target: 10, rewardCoins: 340000, rewardGems: 140 },
  { id: 'a_uni28_integracao', title: '🔗 Integração econômica', desc: 'Feche 5 acordos de integração com civilizações', metric: 'uni28Agreements', target: 5, rewardCoins: 340000, rewardGems: 140 },
  { id: 'a_uni28_credito', title: '🏦 Crédito universal', desc: 'Conceda 3 créditos a civilizações', metric: 'uni28Credits', target: 3, rewardCoins: 320000, rewardGems: 130 },
  { id: 'a_uni28_crises', title: '🏛️ Governança resiliente', desc: 'Resolva 3 crises de governança', metric: 'uni28CrisesResolved', target: 3, rewardCoins: 360000, rewardGems: 150 },
  { id: 'a_uni28_cultura', title: '🎭 Intercâmbio universal', desc: 'Faça 4 intercâmbios culturais', metric: 'uni28Exchanges', target: 4, rewardCoins: 320000, rewardGems: 130 },
  { id: 'a_con29_auditoria', title: '🧩 Auditoria completa', desc: 'Complete 3 auditorias de consolidação', metric: 'con29Audits', target: 3, rewardCoins: 300000, rewardGems: 120 },
  { id: 'a_con29_compactacao', title: '🗜️ Histórico enxuto', desc: 'Compacte históricos 3 vezes', metric: 'con29Compactions', target: 3, rewardCoins: 300000, rewardGems: 120 },
  { id: 'a_con29_economia', title: '💾 Save otimizado', desc: 'Economize 500 KB com compactação resumida', metric: 'con29BytesSaved', target: 512000, rewardCoins: 340000, rewardGems: 140 },
  { id: 'a_con29_sistemas', title: '🗺️ Sistemas validados', desc: 'Tenha 12 sistemas classificados como validados', metric: 'con29SystemsValid', target: 12, rewardCoins: 320000, rewardGems: 130 },
];

// Eventos LOCAIS sazonais (sem servidor). Evento online é Fase 3.
export const LOCAL_EVENTS = [
  { id: 'festival_verao', name: '☀️ Festival de Verão', months: [12, 1, 2], collectible: '🏆 Troféu do Festival de Verão' },
  { id: 'festa_outono', name: '🍂 Festa da Colheita', months: [3, 4, 5], collectible: '🌾 Troféu da Colheita' },
  { id: 'festa_junina', name: '🎪 Festa Junina da Cidade', months: [6, 7, 8], collectible: '🎈 Balão da Festa Junina' },
  { id: 'aniversario_cidade', name: '🎂 Aniversário da Cidade', months: [9, 10, 11], collectible: '🎂 Bolo Monumental' },
];
export const EVENT_STAGES = [
  { id: 'e1', title: 'Aquecimento', desc: 'Colete 500 moedas no evento', metric: 'collected', target: 500, tokens: 20 },
  { id: 'e2', title: 'Cidade em festa', desc: 'Construa 3 edifícios no evento', metric: 'built', target: 3, tokens: 35 },
  { id: 'e3', title: 'Grande final', desc: 'Produza 300 produtos no evento', metric: 'goodsProduced', target: 300, tokens: 60, collectible: true },
];

export const MANAGER_RARITIES = [
  { id: 'comum', name: 'Comum', emoji: '⚪', chance: 0.55, bonus: 0.06, fragments: 5 },
  { id: 'incomum', name: 'Incomum', emoji: '🟢', chance: 0.25, bonus: 0.10, fragments: 4 },
  { id: 'rara', name: 'Rara', emoji: '🔵', chance: 0.12, bonus: 0.16, fragments: 3 },
  { id: 'epica', name: 'Épica', emoji: '🟣', chance: 0.06, bonus: 0.24, fragments: 2 },
  { id: 'lendaria', name: 'Lendária', emoji: '🟡', chance: 0.02, bonus: 0.38, fragments: 1 },
];
export const MANAGER_TEMPLATES = [
  { id: 'ana', name: 'Ana Comércio', emoji: '🛒', rarity: 'comum', skill: { kind: 'production', category: 'Comercial', label: '+produção comercial' } },
  { id: 'beto', name: 'Beto Obras', emoji: '🏗️', rarity: 'comum', skill: { kind: 'maintenance', label: '−manutenção geral' } },
  { id: 'cida', name: 'Cida Bairro', emoji: '🏡', rarity: 'comum', skill: { kind: 'satisfaction', label: '+satisfação' } },
  { id: 'davi', name: 'Davi Rotas', emoji: '🚚', rarity: 'incomum', skill: { kind: 'logistics', label: '+capacidade logística' } },
  { id: 'elisa', name: 'Elisa Saúde', emoji: '🏥', rarity: 'incomum', skill: { kind: 'service', label: '+cobertura de serviços' } },
  { id: 'fabio', name: 'Fábio Fábrica', emoji: '🏭', rarity: 'incomum', skill: { kind: 'production', category: 'Industrial', label: '+produção industrial' } },
  { id: 'gabi', name: 'Gabi Finanças', emoji: '💰', rarity: 'rara', skill: { kind: 'tax', label: '+arrecadação de impostos' } },
  { id: 'heitor', name: 'Heitor Verde', emoji: '🌳', rarity: 'rara', skill: { kind: 'satisfaction', label: '+satisfação e verde' } },
  { id: 'iris', name: 'Íris Logística', emoji: '📦', rarity: 'rara', skill: { kind: 'logistics', label: '+capacidade logística' } },
  { id: 'jorge', name: 'Jorge Prefeito', emoji: '🏛️', rarity: 'epica', skill: { kind: 'tax', label: '+arrecadação de impostos' } },
  { id: 'kira', name: 'Kira Indústria', emoji: '⚙️', rarity: 'epica', skill: { kind: 'production', category: 'Industrial', label: '+produção industrial' } },
  { id: 'leo', name: 'Léo Lenda', emoji: '👑', rarity: 'lendaria', skill: { kind: 'production', category: null, label: '+produção de tudo' } },
];

export const CRISES = [
  { id: 'falta_energia', emoji: '🔌', title: 'Falta de energia', desc: 'Um transformador queimou e parte da cidade ficou sem luz.',
    options: [
      { id: 'reparar', label: 'Reparar já (🪙 400)', coins: -400, satisfaction: 2, productivity: 0, durationMin: 60 },
      { id: 'esperar', label: 'Esperar a concessionária', coins: 0, satisfaction: -8, productivity: -0.15, durationMin: 120 } ] },
  { id: 'surto_gripe', emoji: '🤧', title: 'Surto de gripe', desc: 'A gripe se espalhou pelos bairros e os postos estão cheios.',
    options: [
      { id: 'campanha', label: 'Campanha de vacinação (🪙 500)', coins: -500, satisfaction: 3, productivity: 0, durationMin: 60 },
      { id: 'ignorar', label: 'Deixar passar', coins: 0, satisfaction: -10, productivity: -0.1, durationMin: 180 } ] },
  { id: 'enchente_leve', emoji: '🌧️', title: 'Enchente leve', desc: 'A chuva alagou ruas do centro e atrasou entregas.',
    options: [
      { id: 'drenagem', label: 'Força-tarefa de drenagem (🪙 450)', coins: -450, satisfaction: 2, productivity: 0, durationMin: 60, stockLoss: 0 },
      { id: 'aguentar', label: 'Aguentar o transtorno', coins: 0, satisfaction: -7, productivity: -0.12, durationMin: 120, stockLoss: 0.1 } ] },
  { id: 'greve_transporte', emoji: '🚌', title: 'Greve de transporte', desc: 'Motoristas pararam e a mobilidade da cidade caiu.',
    options: [
      { id: 'negociar', label: 'Negociar acordo (🪙 600)', coins: -600, satisfaction: 4, productivity: 0, durationMin: 60 },
      { id: 'endurecer', label: 'Endurecer a posição', coins: 0, satisfaction: -9, productivity: -0.18, durationMin: 180 } ] },
];

// ---------- Fase 5.1: império, dificuldade, políticas, narrativa, espaço ----------
export const CITY_SPECIALIZATIONS = [
  { id: 'capital', name: '🏛️ Capital', desc: 'Centro administrativo equilibrado.', categoryBonus: {}, satisfaction: 2 },
  { id: 'agricola', name: '🌾 Agrícola', desc: 'Fazendas e alimentos rendem +35%.', categoryBonus: { Industrial: 0.15 }, rawBonus: 0.35, satisfaction: 1 },
  { id: 'industrial', name: '🏭 Industrial', desc: 'Indústria rende +30%, mas polui mais.', categoryBonus: { Industrial: 0.30 }, pollutionMult: 1.15, satisfaction: -2 },
  { id: 'comercial', name: '🛍️ Comercial', desc: 'Comércio rende +30%.', categoryBonus: { Comercial: 0.30 }, satisfaction: 1 },
  { id: 'turistica', name: '🏖️ Turística', desc: 'Lazer e monumentos rendem +35%.', categoryBonus: { Lazer: 0.35, Monumentos: 0.35 }, satisfaction: 4 },
  { id: 'tecnologica', name: '🚀 Tecnológica', desc: 'Futurista rende +35% e serviços +10%.', categoryBonus: { Futurista: 0.35 }, serviceBonus: 0.10, satisfaction: 2 },
];
export const CITY_THEMES = [
  { id: 'classico', name: '🎨 Clássico', roofTint: null, accent: '#1971c2' },
  { id: 'colonial', name: '🏺 Colonial', roofTint: '#b08968', accent: '#a61e4d' },
  { id: 'moderno', name: '🏙️ Moderno', roofTint: '#4c6ef5', accent: '#364fc7' },
  { id: 'verde', name: '🌿 Verde', roofTint: '#2b8a3e', accent: '#087f5b' },
  { id: 'futurista', name: '🌌 Futurista', roofTint: '#7048e8', accent: '#5f3dc4' },
  // Fase 7: cosméticos exclusivos de marco de fidelidade (tempo de conta,
  // sem pagamento). `loyaltyDays` = dias de conta p/ desbloquear; a UI
  // mostra 🔒 até o servidor confirmar o desbloqueio (Online → Recompensas).
  { id: 'veterano', name: '🎖️ Veterano Dourado', roofTint: '#e8b93e', accent: '#b8860b', loyaltyDays: 90 },
  { id: 'aniversario', name: '👑 Aniversário Imperial', roofTint: '#d6336c', accent: '#862e9c', loyaltyDays: 365 },
];
export const DIFFICULTIES = {
  facil: { id: 'facil', name: '😊 Fácil', costMult: 0.8, productionMult: 1.15, crisisMult: 0.5, desc: 'Custos −20%, produção +15%, crises pela metade.' },
  normal: { id: 'normal', name: '🙂 Normal', costMult: 1, productionMult: 1, crisisMult: 1, desc: 'A experiência padrão do City Empire.' },
  dificil: { id: 'dificil', name: '😤 Difícil', costMult: 1.3, productionMult: 0.9, crisisMult: 1.5, desc: 'Custos +30%, produção −10%, crises mais frequentes.' },
};
export const POLICIES = {
  taxRate: [
    { id: 'baixa', name: 'Imposto baixo', desc: '−40% impostos, +6 satisfação, atrai moradores.', taxMult: 0.6, satisfaction: 6, approval: 8 },
    { id: 'normal', name: 'Imposto normal', desc: 'Arrecadação padrão.', taxMult: 1, satisfaction: 0, approval: 0 },
    { id: 'alta', name: 'Imposto alto', desc: '+50% impostos, −8 satisfação.', taxMult: 1.5, satisfaction: -8, approval: -10 },
  ],
  incentive: [
    { id: 'nenhum', name: 'Sem incentivo', desc: 'Nenhum setor incentivado.', categoryBonus: {}, maintenanceMult: 1, approval: 0 },
    { id: 'industrial', name: 'Incentivo industrial', desc: 'Indústria +20%, manutenção geral +8%.', categoryBonus: { Industrial: 0.20 }, maintenanceMult: 1.08, approval: -2 },
    { id: 'comercial', name: 'Incentivo comercial', desc: 'Comércio +20%, manutenção geral +8%.', categoryBonus: { Comercial: 0.20 }, maintenanceMult: 1.08, approval: 2 },
    { id: 'verde', name: 'Investimento verde', desc: 'Poluição −30% e +5 satisfação, manutenção +12%.', categoryBonus: {}, pollutionMult: 0.7, satisfaction: 5, maintenanceMult: 1.12, approval: 6 },
  ],
};
// Fase 8: personagens com papel, objetivo e interesses (reações contextuais
// determinísticas em src/core/intel.js; relação/histórico persistidos).
export const CHARACTERS = [
  { id: 'marta', name: 'Marta, sua assessora', emoji: '👩‍💼', role: 'Assessora do prefeito', personality: 'Pragmática e leal; defende o caixa e a população.', goal: 'Caixa saudável sem perder satisfação', interests: ['financas', 'satisfacao', 'servicos'] },
  { id: 'rui', name: 'Rui, o industrial', emoji: '🏭', role: 'Industrial', personality: 'Ambicioso; quer fábricas, rotas e menos imposto.', goal: 'Expandir a indústria e a logística', interests: ['industria', 'logistica', 'emprego'] },
  { id: 'lia', name: 'Lia, a ambientalista', emoji: '🌱', role: 'Ambientalista', personality: 'Idealista; cobra verde, parques e ar limpo.', goal: 'Cidade verde com ar limpo', interests: ['ambiente', 'satisfacao'] },
  { id: 'otto', name: 'Otto, o cientista', emoji: '🔭', role: 'Cientista', personality: 'Visionário; empurra tecnologia e o programa espacial.', goal: 'Era futurista e programa espacial', interests: ['inovacao', 'educacao'] },
  { id: 'sofia', name: 'Sofia, a secretária de governo', emoji: '🗂️', role: 'Secretária de governo', personality: 'Organizada e direta; cobra serviços, cobertura e desperdício zero.', goal: 'Serviços cobrindo todos os bairros sem desperdício', interests: ['servicos', 'governanca', 'financas'] },
  { id: 'valeria', name: 'Valéria, a empresária', emoji: '💼', role: 'Empresária do comércio', personality: 'Oportunista no bom sentido; fareja demanda, preço e turismo.', goal: 'Comércio forte e boas oportunidades de venda', interests: ['comercio', 'financas', 'turismo'] },
  { id: 'dona_cleusa', name: 'Dona Cleusa, líder comunitária', emoji: '🏘️', role: 'Líder comunitária', personality: 'Voz dos bairros; cobra moradia, alimentação, saúde e emprego perto de casa.', goal: 'Bairros atendidos e ninguém para trás', interests: ['moradia', 'servicos', 'emprego', 'satisfacao'] },
  { id: 'kenji', name: 'Kenji, representante internacional', emoji: '🌐', role: 'Representante internacional', personality: 'Diplomata; traz ofertas das cidades simuladas e acordos comerciais.', goal: 'Acordos e comércio com as cidades vizinhas', interests: ['comercio', 'diplomacia', 'inovacao'] },
];
export const NARRATIVE_EVENTS = [
  { id: 'rui_expansao', character: 'rui', title: 'Rui pede incentivo industrial',
    desc: 'Rui promete empregos se a indústria pagar menos imposto por um tempo.',
    options: [
      { id: 'aceitar', label: 'Incentivar a indústria', coins: -800, satisfaction: -2, productivity: 0.06, durationMin: 1440, relation: { rui: 2, lia: -1 } },
      { id: 'recusar', label: 'Manter as regras iguais', coins: 0, satisfaction: 2, productivity: 0, durationMin: 60, relation: { rui: -1, marta: 1 } } ] },
  { id: 'lia_parque', character: 'lia', title: 'Lia propõe um cinturão verde',
    desc: 'Lia quer investir em áreas verdes ao redor da cidade.',
    options: [
      { id: 'investir', label: 'Investir no cinturão verde', coins: -1000, satisfaction: 7, productivity: 0.02, durationMin: 2880, relation: { lia: 2, rui: -1 } },
      { id: 'adiar', label: 'Adiar o projeto', coins: 0, satisfaction: -3, productivity: 0, durationMin: 120, relation: { lia: -2 } } ] },
  { id: 'otto_pesquisa', character: 'otto', title: 'Otto pede verba de pesquisa',
    desc: 'Otto garante que um laboratório hoje vira tecnologia amanhã.',
    options: [
      { id: 'financiar', label: 'Financiar a pesquisa', coins: -1500, gems: 5, satisfaction: 2, productivity: 0.04, durationMin: 2880, relation: { otto: 2, marta: -1 } },
      { id: 'priorizar', label: 'Priorizar o caixa', coins: 300, satisfaction: -1, productivity: 0, durationMin: 60, relation: { otto: -2, marta: 1 } } ] },
  { id: 'marta_festival', character: 'marta', title: 'Marta sugere um festival municipal',
    desc: 'Um festival anima a cidade e o comércio, mas custa caro.',
    options: [
      { id: 'fazer', label: 'Fazer o festival', coins: -700, satisfaction: 9, productivity: 0.03, durationMin: 720, relation: { marta: 2, lia: 1 } },
      { id: 'economizar', label: 'Economizar este ano', coins: 0, satisfaction: -4, productivity: 0, durationMin: 120, relation: { marta: -1 } } ] },
];
export const SPACE_MISSIONS = [
  { id: 'satelite_comunicacao', name: '🛰️ Satélite de comunicação', desc: 'Colocar um satélite em órbita baixa.', costCoins: 8000, durationMin: 120, rewardCoins: 12000, rewardGems: 10, requires: 'centro_espacial' },
  { id: 'estacao_orbital', name: '🌌 Módulo de estação orbital', desc: 'Primeiro módulo habitável em órbita.', costCoins: 25000, durationMin: 480, rewardCoins: 40000, rewardGems: 25, requires: 'centro_espacial' },
  { id: 'mineracao_asteroide', name: '☄️ Mineração de asteroide', desc: 'Trazer recursos extraterrestres raros.', costCoins: 60000, durationMin: 1440, rewardCoins: 110000, rewardGems: 50, requires: 'plataforma_satelites' },
];
export const TRADE_RESOURCES = {
  raw: { id: 'raw', name: 'Matéria-prima', emoji: '🪵', basePrice: 2 },
  goods: { id: 'goods', name: 'Produtos', emoji: '📦', basePrice: 5 },
};
