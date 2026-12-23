"use strict";
/* Verificação de interface da legibilidade do Capote (v1.11.0), mobile
   390x844, toques reais no canvas/botões:
   - mão de 6 separada (centros projetados sem sobreposição pesada)
   - vaza na mesa em fileira orientada pro jogador, sem sobrepor
   - 1º toque na especial seleciona + balão (não joga), 2º joga na vez
   - fallback HTML: botão da especial com nome; 1º toque lê, 2º joga
   - zoom liga/desliga sem resetar o olhar manual (yaw/pitch)
   Entra no Capote pela UI real; força só o visual da mão/mesa pela API
   pública do World quando precisa de determinismo, e usa a partida real
   (__capoteState) pra provar o jogar. */
const path = require("path");
const { chromium } = require(path.join(process.env.HOME, "workspace/shopping-empire/node_modules/playwright-core"));
const FILE = "file://" + path.join(__dirname, "..", "capotou-3d.html");
const EXE = path.join(process.env.HOME, ".cache/ms-playwright/chromium-1148/chrome-linux/chrome");
const sleep = ms => new Promise(r => setTimeout(r, ms));
let passed = 0, failed = 0;
function check(name, cond, extra = "") {
  if (cond) { passed++; console.log("  ok -", name, extra); }
  else { failed++; console.log("  FALHOU -", name, extra); }
}

(async () => {
  const browser = await chromium.launch({ executablePath: EXE, args: ["--no-sandbox", "--use-gl=swiftshader"] });
  const ctx = await browser.newContext({
    viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 1,
    userAgent: "Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/130 Mobile Safari/537.36",
  });
  const page = await ctx.newPage();
  page.setDefaultTimeout(120000);
  await page.addInitScript(() => {
    try { localStorage.setItem("capotou_save_v3", JSON.stringify({ version: 3, settings: { quality: "baixa", sound: false, music: false, vibrate: false } })); } catch (e) {}
  });
  const errors = [];
  page.on("pageerror", e => errors.push(String(e)));
  await page.goto(FILE, { timeout: 180000 });
  await page.waitForSelector("#m-capote", { timeout: 120000 });
  await sleep(1500);
  await page.tap("#m-capote"); await sleep(700);
  await page.tap("#cfg-start");
  await page.waitForSelector(".scoreboard", { timeout: 120000 });
  await sleep(2500);

  // --- mão de 6 separada + vaza em fileira (visual forçado) ---
  const geo = await page.evaluate(async () => {
    const w = window.__capotou.world;
    const hand = [ // ordem visual real: especial primeiro
      { id: "ESP:espelho", rank: "ESP", suit: null, special: "espelho" },
      { id: "7-copas", rank: "7", suit: "copas" }, { id: "K-espadas", rank: "K", suit: "espadas" },
      { id: "3-ouros", rank: "3", suit: "ouros" }, { id: "A-paus", rank: "A", suit: "paus" },
      { id: "Q-copas", rank: "Q", suit: "copas" },
    ];
    w.setTableZoom(false);
    w.setVira({ id: "6-espadas", rank: "6", suit: "espadas" });
    w.clearTableCards();
    w.dealHand(hand, { onTap: w.handOnTap || (() => {}) });
    const trick = [
      { seat: 0, card: { id: "2-paus", rank: "2", suit: "paus" } },
      { seat: 1, card: { id: "A-copas", rank: "A", suit: "copas" } },
      { seat: 2, card: { id: "ESP:dobro", rank: "ESP", suit: null, special: "dobro" } },
      { seat: -1, card: { id: "7-ouros", rank: "7", suit: "ouros" } },
    ];
    trick.forEach(t => w.playCardToTable(t.seat, t.card));
    // swiftshader anda devagar: espera as cartas assentarem nos lugares
    for (let i = 0; i < 60; i++) {
      await new Promise(r => setTimeout(r, 500));
      if (w.tableCards.length === 4 && w.tableCards.every(m => Math.abs(m.scale.x - 1.65) < 0.01)) break;
    }
    const centers = hand.map(c => w.cardScreenPos(c.id));
    const table = w.tableCards.map(m => ({
      x: m.position.x, z: m.position.z, rotZ: m.rotation.z, scale: m.scale.x,
      id: m.userData.card.id,
    }));
    return { centers, table, viraZ: w.viraMesh ? w.viraMesh.position.z : null, tableZ: 1.0 };
  });
  const xs = geo.centers.map(c => c && c.x);
  const gaps = xs.slice(1).map((x, i) => x - xs[i]);
  check("mão de 6 dentro da tela (390px)", xs.every(x => x > 18 && x < 372), JSON.stringify(xs.map(Math.round)));
  check("mão de 6 com vão real entre centros (>=44px)", gaps.every(g => g >= 44), JSON.stringify(gaps.map(Math.round)));
  const tx = geo.table.map(t => t.x);
  check("vaza em fileira crescente sem sobrepor (dx>=0.26)", tx.slice(1).every((x, i) => x - tx[i] >= 0.26),
    JSON.stringify(tx.map(v => +v.toFixed(2))));
  check("cartas da mesa maiores (escala 1.65)", geo.table.every(t => Math.abs(t.scale - 1.65) < 0.01));
  check("cartas da mesa orientadas pro jogador (|rotZ|<=0.1)", geo.table.every(t => Math.abs(t.rotZ) <= 0.1),
    JSON.stringify(geo.table.map(t => +t.rotZ.toFixed(3))));
  check("vira fora da fileira (fundo da mesa)", geo.viraZ !== null && geo.viraZ < geo.tableZ - 0.4, `viraZ=${geo.viraZ}`);

  // --- balão: toque real na especial da mão (ainda nas apostas) ---
  const espPos = await page.evaluate(() => window.__capotou.world.cardScreenPos("ESP:espelho"));
  await page.touchscreen.tap(espPos.x, espPos.y);
  await sleep(900);
  const tip1 = await page.evaluate(() => {
    const el = document.getElementById("card-tip");
    return { visible: !!(el && !el.hidden), text: el ? el.textContent : "",
             selected: window.__capotou.selectedSpecialId,
             handLen: window.__capotou.world.hand.length };
  });
  check("1º toque na especial abre o balão com nome+efeito",
    tip1.visible && tip1.text.includes("Espelho do Banheiro") && tip1.text.includes("mais fraca"), tip1.text.slice(0, 80));
  check("1º toque seleciona sem jogar (mão continua com 6)",
    tip1.selected === "ESP:espelho" && tip1.handLen === 6);
  // toque no vazio limpa seleção+balão
  await page.touchscreen.tap(195, 330);
  await sleep(700);
  const cleared = await page.evaluate(() => ({
    selected: window.__capotou.selectedSpecialId,
    tipHidden: document.getElementById("card-tip")?.hidden,
  }));
  check("toque no vazio limpa seleção e balão", cleared.selected === null && cleared.tipHidden === true);

  // --- balão na especial já na mesa ---
  const mesaPos = await page.evaluate(() => window.__capotou.world.cardScreenPos("ESP:dobro"));
  await page.touchscreen.tap(mesaPos.x, mesaPos.y);
  await sleep(900);
  const tipMesa = await page.evaluate(() => {
    const el = document.getElementById("card-tip");
    return el && !el.hidden ? el.textContent : "";
  });
  check("toque na especial da mesa abre o balão (Dose Dupla)",
    tipMesa.includes("Dose Dupla") && tipMesa.includes("2 vazas"), tipMesa.slice(0, 80));
  await page.touchscreen.tap(195, 330); await sleep(500);

  // --- zoom sem resetar olhar manual ---
  const zoom = await page.evaluate(async () => {
    const w = window.__capotou.world;
    w.look(-120, 40);
    const yaw0 = w.yaw, pitch0 = w.pitch;
    const d0 = w.camPos.distanceTo(w.camTarget);
    w.setTableZoom(true);
    await new Promise(r => setTimeout(r, 2600));
    const d1 = w.camPos.distanceTo(w.camTarget);
    const yaw1 = w.yaw, pitch1 = w.pitch;
    w.setTableZoom(false);
    await new Promise(r => setTimeout(r, 3800));
    const d2 = w.camPos.distanceTo(w.camTarget);
    w.yaw = 0; w.pitch = 0;
    return { d0, d1, d2, yaw0, yaw1, pitch0, pitch1 };
  });
  check("zoom aproxima da mesa e volta", zoom.d1 < zoom.d0 - 0.5 && zoom.d2 > zoom.d1 + 0.5,
    `d ${zoom.d0.toFixed(2)} -> ${zoom.d1.toFixed(2)} -> ${zoom.d2.toFixed(2)}`);
  check("zoom não reseta yaw/pitch do olhar manual",
    zoom.yaw0 === zoom.yaw1 && zoom.pitch0 === zoom.pitch1 && zoom.yaw0 !== 0);

  // --- partida real: apostar e, na vez, especial 1º lê / 2º joga ---
  // A mão visual forçada não é a da partida; a próxima renderização de
  // apostas não redistribui. Apostamos pelo botão real e esperamos a vez:
  // ao chegar nela, o fallback mostra a mão REAL (com especial).
  let betDone = false;
  for (let i = 0; i < 70 && !betDone; i++) {
    betDone = await page.evaluate(() => {
      const s = window.__capoteState;
      const me = s && s.players.find(p => p.id === "voce");
      return !!(me && me.bet != null);
    }).catch(() => false);
    if (betDone) break;
    const btn = await page.$("[data-bet]:not([disabled])");
    if (btn && i % 10 === 0) {
      try { await btn.tap({ timeout: 8000, force: true }); }
      catch (e) { await page.evaluate(() => document.querySelector("[data-bet]:not([disabled])")?.click()).catch(() => {}); }
    } else await sleep(800);
  }
  check("apostou pelo botão real", betDone);

  let myTurn = false;
  for (let i = 0; i < 90 && !myTurn; i++) {
    myTurn = await page.evaluate(() => {
      const s = window.__capoteState;
      return !!(s && s.phase === "jogo" && s.turn === "voce" &&
        document.querySelector("[data-handcard]"));
    }).catch(() => false);
    if (!myTurn) await sleep(900);
  }
  check("chegou a vez do jogador com fallback", myTurn);
  if (myTurn) {
    // zoom deve estar desligado na vez do jogador
    check("sem zoom na vez do jogador",
      await page.evaluate(() => window.__capotou.world.tableZoom === false));
    await sleep(1200); // passa a guarda anti-clique-residual do fallback
    const specialBtn = await page.$("[data-handcard][data-special]");
    check("fallback mostra especial com nome (não só ícone)", !!specialBtn,
      specialBtn ? await specialBtn.evaluate(b => b.textContent.trim()) : "sem especial na mão");
    if (specialBtn) {
      const before = await page.evaluate(() => {
        const s = window.__capoteState;
        return s.players.find(p => p.id === "voce").hand.length;
      });
      // toque real por coordenada: element.tap(force) do Playwright
      // dispara click + toque (2 cliques = seleciona e joga), artefato
      // do harness que não existe no dedo do jogador
      const btnBox = await specialBtn.boundingBox();
      await page.touchscreen.tap(btnBox.x + btnBox.width / 2, btnBox.y + btnBox.height / 2);
      await sleep(900);
      const afterFirst = await page.evaluate(() => {
        const s = window.__capoteState;
        const el = document.getElementById("card-tip");
        return { handLen: s.players.find(p => p.id === "voce").hand.length,
                 tip: el && !el.hidden ? el.textContent : "",
                 selected: window.__capotou.selectedSpecialId };
      });
      check("1º toque no botão da especial lê e NÃO joga",
        afterFirst.handLen === before && afterFirst.tip.length > 10 && !!afterFirst.selected,
        `hand ${before}->${afterFirst.handLen} selected=${afterFirst.selected} tip=${afterFirst.tip.slice(0, 70)}`);
      if (!(afterFirst.handLen === before && afterFirst.tip.length > 10)) {
        await page.screenshot({ path: path.join(__dirname, "..", "capturas-3d", "capote-legivel", "falha-fallback-especial.png") });
      }
      await page.touchscreen.tap(btnBox.x + btnBox.width / 2, btnBox.y + btnBox.height / 2);
      let played = false;
      for (let i = 0; i < 30 && !played; i++) {
        played = await page.evaluate((n) => {
          const s = window.__capoteState;
          return s.players.find(p => p.id === "voce").hand.length < n;
        }, before).catch(() => false);
        if (!played) await sleep(700);
      }
      check("2º toque na especial joga de verdade", played);
    }
  }

  check("sem erros de página", errors.length === 0, errors.join(" | ").slice(0, 200));
  console.log(`\nCAPOTE LEGÍVEL: ${passed} ok, ${failed} falhas`);
  await browser.close();
  if (failed) process.exit(1);
})().catch(e => { console.error(e); process.exit(1); });
