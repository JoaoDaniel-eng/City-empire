"use strict";
/* Testes da lógica pura extraída do próprio capotou.html (script#capotou-logic) */
const fs = require("fs");
const path = require("path");
const vm = require("vm");

const html = fs.readFileSync(path.join(__dirname, "..", "capotou.html"), "utf8");
const m = html.match(/<script id="capotou-logic">([\s\S]*?)<\/script>/);
if (!m) { console.error("script de lógica não encontrado"); process.exit(1); }
const ctx = { module: { exports: {} }, console };
vm.createContext(ctx);
vm.runInContext(m[1], ctx);
const L = ctx.module.exports;

let passed = 0, failed = 0;
function t(name, fn){
  try { fn(); passed++; console.log("  ok -", name); }
  catch(e){ failed++; console.log("  FALHOU -", name, "=>", e.message); }
}
function eq(a,b,msg){ if (a!==b) throw new Error((msg||"")+" esperado "+JSON.stringify(b)+", veio "+JSON.stringify(a)); }
function ok(v,msg){ if (!v) throw new Error(msg||"esperava verdadeiro"); }
const card = (rank,suit) => L.buildDeck().find(c=>c.rank===rank && c.suit===suit);

console.log("CAPOTE — baralho e manilha");
t("baralho tem 40 cartas únicas", ()=>{
  const d = L.buildDeck(); eq(d.length,40);
  eq(new Set(d.map(c=>c.rank+c.suit)).size,40);
});
t("manilha é a carta seguinte ao vira", ()=>{
  eq(L.manilhaRank("4"),"5"); eq(L.manilhaRank("7"),"Q");
  eq(L.manilhaRank("K"),"A"); eq(L.manilhaRank("3"),"4");
});
t("manilha ganha de qualquer carta comum, inclusive o 3", ()=>{
  ok(L.cardPower(card("5","ouros"),"4") > L.cardPower(card("3","paus"),"4"));
});
t("ordem das manilhas: ouros < espadas < copas < paus (zap)", ()=>{
  const p = s => L.cardPower(card("5",s),"4");
  ok(p("ouros")<p("espadas") && p("espadas")<p("copas") && p("copas")<p("paus"));
});
t("ordem comum: 4 é a mais fraca e 3 a mais forte", ()=>{
  ok(L.cardPower(card("4","paus"),"7") < L.cardPower(card("5","ouros"),"7"));
  ok(L.cardPower(card("3","ouros"),"7") > L.cardPower(card("2","paus"),"7"));
  ok(L.cardPower(card("Q","ouros"),"4") > L.cardPower(card("7","paus"),"4"));
});
t("vencedor da vaza é a maior força", ()=>{
  const plays=[{pid:0,card:card("K","copas")},{pid:1,card:card("3","ouros")},{pid:2,card:card("A","paus")}];
  eq(L.trickWinner(plays,"7"),1);
});
t("zap vence a vaza mesmo jogado por último", ()=>{
  const plays=[{pid:0,card:card("3","paus")},{pid:1,card:card("5","paus")}];
  eq(L.trickWinner(plays,"4"),1);
});
t("empate de valor: ganha quem jogou primeiro", ()=>{
  const plays=[{pid:2,card:card("K","ouros")},{pid:0,card:card("K","paus")},{pid:1,card:card("Q","copas")}];
  eq(L.trickWinner(plays,"4"),2); // vira 4 -> manilha 5; K empata com K, ganha o primeiro
});
t("ciclo de tamanhos de mão 1-2-3-4-5-4-3-2 e repete", ()=>{
  eq([0,1,2,3,4,5,6,7,8].map(i=>L.handSizeFor(i)).join(","),"1,2,3,4,5,4,3,2,1");
});

console.log("CAPOTE — apostas e doses");
t("último apostador não pode fechar a soma", ()=>{
  eq(L.forbiddenBid(2,3),1);   // somou 2 numa mão de 3: não pode apostar 1
  eq(L.forbiddenBid(0,1),1);
  eq(L.forbiddenBid(5,5),0);
});
t("sem aposta proibida quando a soma já passou", ()=>{
  eq(L.forbiddenBid(4,3),-1);
});
t("bot nunca aposta o valor proibido", ()=>{
  const rngs=[()=>0,()=>0.5,()=>0.99];
  for (const rng of rngs) for (let size=1;size<=5;size++){
    const hand=L.shuffle(L.buildDeck(),rng).slice(0,size);
    for (let f=0;f<=size;f++){
      const bid=L.botBid(hand,"7",{bias:0.35,aggression:.7},f,rng);
      ok(bid!==f && bid>=0 && bid<=size, "aposta inválida "+bid+" proibida "+f);
    }
  }
});
t("bot com mão fortíssima aposta alto; mão fraca aposta baixo", ()=>{
  const strong=[card("5","paus"),card("5","copas"),card("3","paus")]; // vira 4
  const weak=[card("4","ouros"),card("5","ouros"),card("6","ouros")];  // vira 7 -> manilha 8 não existe; 5,6 fracos
  ok(L.botBid(strong,"4",{bias:0},-1,()=>0.5) >= 2);
  ok(L.botBid(weak,"7",{bias:0},-1,()=>0.5) <= 1);
});
t("doses = diferença entre aposta e vazas, pra mais ou pra menos", ()=>{
  const r=L.applyHandDoses([{bid:2,tricks:2,doses:0},{bid:0,tricks:2,doses:1},{bid:3,tricks:1,doses:0}]);
  eq(r[0].err,0); eq(r[1].err,2); eq(r[1].doses,3); eq(r[2].err,2);
});
t("4 doses = capotou", ()=>{
  const r=L.applyHandDoses([{bid:1,tricks:0,doses:3},{bid:1,tricks:1,doses:3}]);
  eq(r[0].capotou,true); eq(r[1].capotou,false);
});

console.log("CAPOTE — estratégia dos bots");
t("bot que já bateu a aposta foge de ganhar a vaza", ()=>{
  const hand=[card("3","paus"),card("4","ouros")];
  const chosen=L.botChooseCard({hand,viraRank:"7",bid:1,tricksWon:1,tricksLeft:2,
    currentTrick:[{pid:0,card:card("K","copas")}],playersInTrick:4,personality:{aggression:.9}},()=>0.5);
  eq(chosen.rank,"4");
});
t("bot que precisa ganhar todas joga a mais forte ao liderar", ()=>{
  const hand=[card("4","ouros"),card("5","paus")]; // vira 4: 5 de paus é zap
  const chosen=L.botChooseCard({hand,viraRank:"4",bid:2,tricksWon:0,tricksLeft:2,
    currentTrick:[],playersInTrick:4,personality:{aggression:.5}},()=>0.5);
  eq(chosen.rank,"5"); eq(chosen.suit,"paus");
});
t("bot por último ganha a vaza com a carta mais barata que vence", ()=>{
  const hand=[card("5","paus"),card("A","ouros"),card("4","ouros")]; // vira 4, zap guardado
  const chosen=L.botChooseCard({hand,viraRank:"4",bid:1,tricksWon:0,tricksLeft:3,
    currentTrick:[{pid:0,card:card("K","copas")},{pid:1,card:card("Q","ouros")},{pid:2,card:card("7","paus")}],
    playersInTrick:4,personality:{aggression:.5}},()=>0.5);
  eq(chosen.rank,"A");
});

console.log("SINUCA — montagem e física");
t("rack tem branca + 15 bolas, 8 no meio do triângulo", ()=>{
  const balls=L.rackBalls(); eq(balls.length,16);
  eq(new Set(balls.map(b=>b.id)).size,16);
  const eight=balls.find(b=>b.id===8);
  ok(Math.abs(eight.x-L.TABLE.W/2)<1, "8 fora do centro");
});
t("grupos: lisas 1-7, listradas 9-15, 8 sem grupo", ()=>{
  eq(L.groupOf(1),"lisas"); eq(L.groupOf(7),"lisas");
  eq(L.groupOf(9),"listradas"); eq(L.groupOf(15),"listradas");
  eq(L.groupOf(8),null); eq(L.groupOf(0),null);
});
t("bola em movimento para por atrito", ()=>{
  const balls=[{id:0,x:180,y:320,vx:300,vy:0,pocketed:false}];
  for(let i=0;i<60*8 && L.ballsMoving(balls);i++) L.stepPhysics(balls,1/240);
  eq(L.ballsMoving(balls),false);
});
t("bola rebate na tabela sem sair da mesa", ()=>{
  const balls=[{id:1,x:60,y:200,vx:-500,vy:0,pocketed:false}];
  let rail=false;
  for(let i=0;i<240;i++){ const ev=L.stepPhysics(balls,1/240);
    if(ev.some(e=>e.type==="rail")) rail=true;
    ok(balls[0].x>=L.TABLE.rail+L.TABLE.ballR-0.01,"bola saiu da mesa"); }
  ok(rail,"não bateu na tabela"); ok(balls[0].vx> -500);
});
t("colisão transfere movimento pra bola parada", ()=>{
  const balls=[{id:0,x:150,y:200,vx:400,vy:0,pocketed:false},
               {id:1,x:190,y:200,vx:0,vy:0,pocketed:false}];
  let hit=false;
  for(let i=0;i<120;i++){ const ev=L.stepPhysics(balls,1/240);
    if(ev.some(e=>e.type==="hit")) hit=true; }
  ok(hit,"sem colisão"); ok(balls[1].x>250,"bola alvo não andou");
  ok(Math.abs(balls[0].vx)<200,"branca devia perder força");
});
t("bola mirando na caçapa cai", ()=>{
  const p=L.pockets()[0];
  const balls=[{id:3,x:p.x+70,y:p.y+70,vx:-260,vy:-260,pocketed:false}];
  let pocketed=false;
  for(let i=0;i<240 && !pocketed;i++){
    const ev=L.stepPhysics(balls,1/240);
    if(ev.some(e=>e.type==="pocket"&&e.id===3)) pocketed=true;
  }
  ok(pocketed && balls[0].pocketed,"bola não caiu na caçapa");
});

console.log("SINUCA — regras da tacada");
const openState={groups:null,turn:0,clearedBefore:false};
t("mesa aberta: primeira bola define os grupos e continua a vez", ()=>{
  const r=L.evaluateShot(openState,{firstContact:3,pocketed:[3],scratch:false});
  eq(r.foul,false); eq(r.assign[0],"lisas"); eq(r.assign[1],"listradas"); eq(r.continueTurn,true);
});
t("mesa aberta: encaçapar listrada primeiro dá listradas ao jogador", ()=>{
  const r=L.evaluateShot({groups:null,turn:1,clearedBefore:false},{firstContact:11,pocketed:[11],scratch:false});
  eq(r.assign[1],"listradas"); eq(r.assign[0],"lisas");
});
t("encaçapar a branca é falta e passa a vez", ()=>{
  const r=L.evaluateShot(openState,{firstContact:3,pocketed:[3],scratch:true});
  eq(r.foul,true); eq(r.continueTurn,false); eq(r.assign,null);
});
t("não acertar nenhuma bola é falta", ()=>{
  const r=L.evaluateShot(openState,{firstContact:null,pocketed:[],scratch:false});
  eq(r.foul,true);
});
t("acertar primeiro bola do grupo errado é falta", ()=>{
  const r=L.evaluateShot({groups:["lisas","listradas"],turn:0,clearedBefore:false},
    {firstContact:10,pocketed:[],scratch:false});
  eq(r.foul,true);
});
t("encaçapar bola do próprio grupo continua; do adversário passa", ()=>{
  const st={groups:["lisas","listradas"],turn:0,clearedBefore:false};
  eq(L.evaluateShot(st,{firstContact:2,pocketed:[2],scratch:false}).continueTurn,true);
  const r=L.evaluateShot(st,{firstContact:2,pocketed:[12],scratch:false});
  eq(r.foul,false); eq(r.continueTurn,false);
});
t("bola 8 antes da hora perde a partida", ()=>{
  const r=L.evaluateShot({groups:["lisas","listradas"],turn:0,clearedBefore:false},
    {firstContact:2,pocketed:[8],scratch:false});
  eq(r.winner,1);
});
t("bola 8 depois de limpar o grupo vence", ()=>{
  const r=L.evaluateShot({groups:["lisas","listradas"],turn:0,clearedBefore:true},
    {firstContact:8,pocketed:[8],scratch:false});
  eq(r.winner,0); eq(r.foul,false);
});
t("bola 8 com branca junto perde mesmo tendo limpado", ()=>{
  const r=L.evaluateShot({groups:["lisas","listradas"],turn:1,clearedBefore:true},
    {firstContact:8,pocketed:[8],scratch:true});
  eq(r.winner,0);
});

console.log("SAVE");
t("save corrompido volta ao padrão sem quebrar", ()=>{
  eq(L.sanitizeSave(null).stats.capote.matches,0);
  eq(L.sanitizeSave("lixo").settings.sound,true);
  eq(L.sanitizeSave({stats:{capote:{matches:"x",wins:-3}}}).stats.capote.wins,0);
});
t("save válido é preservado e vitórias não passam das partidas", ()=>{
  const s=L.sanitizeSave({settings:{sound:false,vibrate:true},
    stats:{capote:{matches:5,wins:9},sinuca:{matches:3,wins:2}}});
  eq(s.settings.sound,false); eq(s.stats.capote.wins,5); eq(s.stats.sinuca.wins,2);
});

console.log("\n" + passed + " passaram, " + failed + " falharam (total " + (passed+failed) + ")");
process.exit(failed ? 1 : 0);
