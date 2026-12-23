"use strict";
/* Capturas determinísticas da legibilidade do Capote (v1.11.0):
   entra no Capote pela interface real e força o estado visual pela API
   pública do World (window.__capotou.world) — mão de 6 com especial,
   vaza de 4 cartas na mesa, balão da especial e zoom durante jogada.
   Uso: node testes/capturas-capote-legivel.cjs [antes|depois]
   Salva em capturas-3d/capote-legivel/<prefixo>-<cena>-<mobile|desktop>.png
   No "antes" (v1.10.3) setTableZoom/balão não existem: o harness tenta a
   mesma interação e fotografa a ausência (comparação honesta). */
const path = require("path");
const fs = require("fs");
const { chromium } = require(path.join(process.env.HOME, "workspace/shopping-empire/node_modules/playwright-core"));

const PREFIX = process.argv[2] || "depois";
const FILE = "file://" + path.join(__dirname, "..", "capotou-3d.html");
const SHOTS = path.join(__dirname, "..", "capturas-3d", "capote-legivel");
const EXE = path.join(process.env.HOME, ".cache/ms-playwright/chromium-1148/chrome-linux/chrome");
fs.mkdirSync(SHOTS, { recursive: true });
const sleep = ms => new Promise(r => setTimeout(r, ms));

const HAND6 = [ // ordem visual real: especial primeiro (longe dos emotes)
  { id: "ESP:espelho", rank: "ESP", suit: null, special: "espelho" },
  { id: "7-copas", rank: "7", suit: "copas" },
  { id: "K-espadas", rank: "K", suit: "espadas" },
  { id: "3-ouros", rank: "3", suit: "ouros" },
  { id: "A-paus", rank: "A", suit: "paus" },
  { id: "Q-copas", rank: "Q", suit: "copas" },
];
const TRICK = [
  { seat: 0, card: { id: "2-paus", rank: "2", suit: "paus" } },
  { seat: 1, card: { id: "A-copas", rank: "A", suit: "copas" } },
  { seat: 2, card: { id: "ESP:dobro", rank: "ESP", suit: null, special: "dobro" } },
  { seat: -1, card: { id: "7-ouros", rank: "7", suit: "ouros" } },
];
const VIRA = { id: "6-espadas", rank: "6", suit: "espadas" };

async function forceScene(page, { hand, trick }) {
  await page.evaluate(({ hand, trick, vira }) => {
    const w = window.__capotou.world;
    w.setTableZoom && w.setTableZoom(false);
    w.setVira(vira);
    w.clearTableCards();
    // dealHand sem onTap novo preservaria o handler do jogo; passamos o
    // mesmo comportamento: tocar resolve a vez do humano se houver.
    w.dealHand(hand, { onTap: w.handOnTap || (() => {}) });
    trick.forEach(t => w.playCardToTable(t.seat, t.card));
  }, { hand, trick, vira: VIRA });
  // swiftshader anda devagar: espera voo/relayout assentarem de verdade
  await page.evaluate(async () => {
    const w = window.__capotou.world;
    for (let i = 0; i < 70; i++) {
      await new Promise(r => setTimeout(r, 500));
      const settled = w.tableCards.every(m => !w.setTableZoom || Math.abs(m.scale.x - 1.65) < 0.02 || m.scale.x === 1);
      if (settled && i > 4) break;
    }
  });
  await sleep(1200); // câmera assenta
}

async function cardScreenPos(page, cardId) {
  return page.evaluate((id) => {
    const w = window.__capotou.world;
    if (w.cardScreenPos) { const p = w.cardScreenPos(id); if (p) return p; }
    const entry = w.hand.find(h => h.id === id);
    if (!entry) return null;
    const v = entry.mesh.getWorldPosition(new entry.mesh.position.constructor());
    v.project(w.camera);
    return { x: (v.x * 0.5 + 0.5) * innerWidth, y: (-v.y * 0.5 + 0.5) * innerHeight };
  }, cardId);
}

async function run(browser, kind) {
  const mobile = kind === "mobile";
  const ctx = await browser.newContext(mobile
    ? { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 1,
        userAgent: "Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/130 Mobile Safari/537.36" }
    : { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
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
  if (mobile) await page.tap("#m-capote"); else await page.click("#m-capote");
  await sleep(700);
  if (mobile) await page.tap("#cfg-start"); else await page.click("#cfg-start");
  await page.waitForSelector(".scoreboard", { timeout: 120000 });
  await sleep(2500);

  const shot = async (name) => {
    const p = path.join(SHOTS, `${PREFIX}-${name}-${kind}.png`);
    await page.screenshot({ path: p });
    console.log("  captura:", p);
  };

  // 1) vaza na mesa (4 cartas + vira), mão de 3
  await forceScene(page, { hand: HAND6.slice(0, 3), trick: TRICK });
  await shot("mesa-vaza");

  // 2) mão cheia: 5 comuns + especial
  await forceScene(page, { hand: HAND6, trick: [] });
  await shot("mao-6");

  // 3) balão da especial: hover (PC) / toque (celular) na carta especial
  const pos = await cardScreenPos(page, "ESP:espelho");
  console.log(`  especial em tela (${kind}):`, pos);
  if (pos) {
    if (mobile) await page.touchscreen.tap(pos.x, pos.y);
    else await page.mouse.move(pos.x, pos.y);
    await sleep(1200);
  }
  const tip = await page.evaluate(() => {
    const el = document.getElementById("card-tip");
    return el && !el.hidden ? el.textContent.trim() : null;
  });
  console.log(`  balão (${kind}):`, tip);
  await shot("balao-especial");

  // 4) zoom na mesa durante a jogada dos bots (vaza na mesa)
  await forceScene(page, { hand: HAND6.slice(0, 4), trick: TRICK });
  // fecha o balão preso da cena anterior tocando no vazio
  if (mobile) await page.touchscreen.tap(195, 300);
  else await page.mouse.click(720, 300);
  await sleep(600);
  const zoomed = await page.evaluate(() => {
    const w = window.__capotou.world;
    if (!w.setTableZoom) return false;
    w.setTableZoom(true);
    return true;
  });
  console.log(`  setTableZoom existe (${kind}):`, zoomed);
  await sleep(3000);
  await shot("zoom-bot");

  if (errors.length) console.log("  ERROS de página:", errors);
  await ctx.close();
  return errors;
}

(async () => {
  const browser = await chromium.launch({ executablePath: EXE, args: ["--no-sandbox", "--use-gl=swiftshader"] });
  console.log(`CAPTURAS ${PREFIX} — mobile 390x844`);
  const e1 = await run(browser, "mobile");
  console.log(`CAPTURAS ${PREFIX} — desktop 1440x900`);
  const e2 = await run(browser, "desktop");
  await browser.close();
  if (e1.length || e2.length) process.exitCode = 1;
})().catch(e => { console.error(e); process.exit(1); });
