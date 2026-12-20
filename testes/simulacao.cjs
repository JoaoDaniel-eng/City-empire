"use strict";
/* Simulação: partidas completas de Capote (4 bots) e estresse da física da sinuca. */
const fs = require("fs"), path = require("path"), vm = require("vm");
const html = fs.readFileSync(path.join(__dirname, "..", "capotou.html"), "utf8");
const ctx = { module: { exports: {} }, console };
vm.createContext(ctx);
vm.runInContext(html.match(/<script id="capotou-logic">([\s\S]*?)<\/script>/)[1], ctx);
const L = ctx.module.exports;

let seed = 42;
const rng = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };

/* ---- Capote: 300 partidas completas ---- */
const personalities = [{bias:0,aggression:.5},{bias:-.3,aggression:.35},{bias:.35,aggression:.75},{bias:.1,aggression:.6}];
let totalHands = 0, maxHands = 0, tieEndings = 0;
for (let match=0; match<300; match++){
  const players = personalities.map((p,i)=>({id:i,personality:p,doses:0,alive:true,hand:[],bid:0,tricks:0}));
  let dealer = 3, sizeIdx = 0, hands = 0;
  const alive = () => players.filter(p=>p.alive);
  const nextAlive = pid => { for(let i=1;i<=4;i++){ const p=players[(pid+i)%4]; if(p.alive) return p.id; } };
  while (alive().length > 1){
    hands++; totalHands++;
    if (hands > 200) throw new Error("partida não terminou em 200 mãos");
    const size = L.handSizeFor(sizeIdx);
    const deck = L.shuffle(L.buildDeck(), rng);
    for (const p of players){ p.hand=[]; p.tricks=0; p.bid=null; }
    for (let i=0;i<size;i++) for (const p of alive()) p.hand.push(deck.pop());
    const vira = deck.pop();
    const order=[]; let cur=dealer;
    for (let i=0;i<alive().length;i++){ cur=nextAlive(cur); order.push(cur); }
    order.forEach((pid,idx)=>{
      const p=players[pid];
      const sum=order.slice(0,idx).reduce((s,id)=>s+players[id].bid,0);
      const forbidden = idx===order.length-1 ? L.forbiddenBid(sum,size) : -1;
      p.bid = L.botBid(p.hand, vira.rank, p.personality, forbidden, rng);
      if (p.bid===forbidden) throw new Error("bot apostou o valor proibido");
    });
    let leader = order[0];
    for (let trickNo=0; trickNo<size; trickNo++){
      const trick=[]; let turn=leader;
      for (let k=0;k<alive().length;k++){
        const p=players[turn];
        const card=L.botChooseCard({hand:p.hand,viraRank:vira.rank,bid:p.bid,tricksWon:p.tricks,
          tricksLeft:p.hand.length,currentTrick:trick,playersInTrick:alive().length,
          personality:p.personality}, rng);
        p.hand.splice(p.hand.indexOf(card),1);
        trick.push({pid:turn,card});
        turn=nextAlive(turn);
      }
      leader = L.trickWinner(trick, vira.rank);
      players[leader].tricks++;
    }
    const res = L.applyHandDoses(alive().map(p=>({bid:p.bid,tricks:p.tricks,doses:p.doses})));
    alive().forEach((p,i)=>{ p.doses=res[i].doses; if(res[i].capotou) p.alive=false; });
    sizeIdx++; dealer = nextAlive(dealer);
  }
  maxHands = Math.max(maxHands, hands);
  if (alive().length === 0) tieEndings++; /* todos capotaram juntos: desempate por menos doses */
  else if (alive()[0].doses >= 4) throw new Error("vencedor inválido");
}
console.log("Capote: 300 partidas completas terminaram · média " +
  (totalHands/300).toFixed(1) + " mãos/partida · máx " + maxHands + " mãos · " +
  tieEndings + " terminaram com todos capotando juntos (desempate por menos doses)");

/* ---- Sinuca: 400 tacadas aleatórias de estresse ---- */
let pocketedTotal = 0;
for (let shot=0; shot<400; shot++){
  const balls = L.rackBalls();
  /* espalha um pouco a partir da segunda metade */
  if (shot >= 200) for (const b of balls){
    b.x = 60 + rng()*240; b.y = 60 + rng()*520;
  }
  const cue = balls[0];
  const angle = rng()*Math.PI*2, speed = 300 + rng()*800;
  cue.vx = Math.cos(angle)*speed; cue.vy = Math.sin(angle)*speed;
  let steps = 0;
  while (L.ballsMoving(balls)){
    const events = L.stepPhysics(balls, 1/240);
    pocketedTotal += events.filter(e=>e.type==="pocket").length;
    if (++steps > 240*30) throw new Error("bolas nunca pararam");
    for (const b of balls){
      if (b.pocketed) continue;
      if (b.x < L.TABLE.rail || b.x > L.TABLE.W-L.TABLE.rail ||
          b.y < L.TABLE.rail || b.y > L.TABLE.H-L.TABLE.rail)
        throw new Error("bola saiu da mesa: " + JSON.stringify(b));
      if (!isFinite(b.x+b.y+b.vx+b.vy)) throw new Error("física gerou NaN");
    }
  }
}
console.log("Sinuca: 400 tacadas de estresse · bolas sempre pararam dentro da mesa · " +
  pocketedTotal + " encaçapadas no total");
console.log("SIMULAÇÃO OK");
