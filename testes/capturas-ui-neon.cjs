"use strict";
/* Capturas antes/depois da UI neon (v1.8.0): mesma navegação, mesmo save
   semeado, mobile 390x844 + desktop 1280x800.
   Uso: node testes/capturas-ui-neon.cjs <html> <dir-saida>
   O online usa o servidor local (porta 8791) servindo capotou-3d.html da
   raiz — rode o "antes" antes de alterar o build (ou restaure a cópia). */
const path = require("path");
const fs = require("fs");
const { spawn } = require("child_process");
const { chromium } = require(path.join(process.env.HOME, "workspace/shopping-empire/node_modules/playwright-core"));

const HTML = process.argv[2] || path.join(__dirname, "..", "capotou-3d.html");
const OUT = process.argv[3] || path.join(__dirname, "..", "capturas-3d", "ui-neon-depois");
const EXE = path.join(process.env.HOME, ".cache/ms-playwright/chromium-1148/chrome-linux/chrome");
fs.mkdirSync(OUT, { recursive: true });
const sleep = ms => new Promise(r => setTimeout(r, ms));

const SEED = {
  version: 3,
  profile: { name: "Jogador", avatarColor: "#2470c9" },
  tampinhas: 260,
  owned: ["verso-classico", "feltro-verde", "mesa-classica", "taco-classico", "cenario-boteco", "emotes-basico", "verso-vermelho"],
  equipped: { cardBack: "verso-classico", felt: "feltro-verde", table: "mesa-classica", cue: "taco-classico", scenario: "cenario-boteco", emotePack: "emotes-basico" },
  settings: { quality: "baixa", sound: false, music: false, vibrate: false, volFx: 0.9, volAmb: 0.6 },
  stats: { capote: { matches: 6, wins: 3 }, truco: { matches: 4, wins: 2 }, vinteum: { matches: 9, wins: 5 }, sinuca: { matches: 3, wins: 1 } },
  achievements: { "primeira-partida": true, "primeira-vitoria": true },
  claimedRewards: [],
};

async function runViewport(browser, label, ctxOpts) {
  const ctx = await browser.newContext(ctxOpts);
  const page = await ctx.newPage();
  page.setDefaultTimeout(90000);
  const errors = [];
  page.on("pageerror", e => errors.push(String(e)));
  await page.addInitScript(seed => {
    try { localStorage.setItem("capotou_save_v3", JSON.stringify(seed)); } catch (e) {}
    try { localStorage.removeItem("capotou_room"); } catch (e) {}
  }, SEED);
  // SwiftShader a ~1fps: tap/screenshot do Playwright esperam frames e
  // levam ~10s cada. Clique DOM real (mesmos handlers) + captura CDP
  // mantêm a mesma navegação em ~5s/tela. Toque real é provado pelo
  // verificar-3d.cjs, não por este script de capturas.
  const cdp = await ctx.newCDPSession(page);
  const shot = async name => {
    await sleep(600);
    const r = await cdp.send("Page.captureScreenshot", { format: "png", fromSurface: true });
    fs.writeFileSync(path.join(OUT, `${label}-${name}.png`), Buffer.from(r.data, "base64"));
    console.log(" ", label, name);
  };
  const tap = async sel => { await page.waitForSelector(sel, { timeout: 60000 }); await page.evaluate(q => document.querySelector(q)?.click(), sel); await sleep(500); };
  const home = async () => { await tap("#btn-home"); await page.waitForSelector("#m-capote", { timeout: 30000 }); await sleep(500); };

  await page.goto("file://" + path.resolve(HTML), { timeout: 180000 });
  await page.waitForSelector("#m-capote", { timeout: 120000 });
  await sleep(2200);
  await shot("01-menu");
  await tap("#m-shop"); await shot("02-loja");
  await page.evaluate(() => { const h = [...document.querySelectorAll(".panel h3")].find(x => /Tacos/.test(x.textContent)); h && h.scrollIntoView(); });
  await shot("03-loja-tacos");
  await tap("#p-close");
  await tap("#m-profile"); await shot("04-perfil"); await tap("#p-close");
  await tap("#m-ach"); await shot("05-conquistas"); await tap("#p-close");
  // ajustes pela engrenagem (último .icon-btn fora da topbar)
  await page.evaluate(() => { const g = [...document.querySelectorAll(".icon-btn")].find(b => !b.id); g && g.click(); });
  await sleep(700); await shot("06-ajustes");
  await page.evaluate(() => { const b = document.querySelector('[data-set="scenarioSel"][data-val="praia"]'); b && b.scrollIntoView(); b && b.click(); });
  await sleep(450); await shot("07-ajustes-toast");
  await tap("#p-close");
  await tap("#m-help"); await shot("08-como-jogar"); await tap("#p-close");
  await tap("#m-credits"); await shot("09-creditos"); await tap("#p-close");

  await tap("#m-capote"); await shot("10-capote-setup");
  await tap("#cfg-start"); await page.waitForSelector(".scoreboard", { timeout: 60000 }); await sleep(1600); await shot("11-capote-hud");
  await home();
  await tap("#m-truco"); await shot("12-truco-setup");
  await tap("#tru-start"); await page.waitForSelector(".scoreboard", { timeout: 60000 }); await sleep(2200); await shot("13-truco-hud");
  await home();
  await tap("#m-21");
  // 21 de cara abre o modal de resultado direto: continua pra tela do duelo
  await page.waitForSelector("#bj-stand, .modal-back", { timeout: 60000 });
  if (await page.$(".modal-back")) { await tap("#bj-retry"); await page.waitForSelector("#bj-stand, .modal-back", { timeout: 60000 }); }
  if (await page.$(".modal-back")) { await tap("#bj-retry"); }
  await page.waitForSelector("#bj-stand", { timeout: 60000 }); await sleep(1200); await shot("14-vinteum-hud");
  await tap("#bj-stand"); await page.waitForSelector(".modal-back", { timeout: 60000 }); await sleep(700); await shot("15-modal-21");
  await tap("#bj-quit"); await page.waitForSelector("#m-capote", { timeout: 30000 }); await sleep(500);
  await tap("#m-sinuca"); await shot("16-sinuca-setup");
  await tap("#pool-start"); await page.waitForSelector("#pool-powerbar", { timeout: 60000 }); await sleep(2000); await shot("17-sinuca-hud");
  await home();

  // Online: servidor local serve o build da raiz; endereço digitado na tela
  await tap("#m-online"); await shot("18-online-setup");
  await page.evaluate(() => { document.getElementById("on-addr").value = "ws://localhost:8791"; });
  await tap("#on-create");
  await page.waitForSelector("#on-start", { timeout: 60000 }); await sleep(800); await shot("19-online-lobby");
  await tap("#on-start");
  await page.waitForSelector(".scoreboard", { timeout: 60000 }); await sleep(2200); await shot("20-online-hud");
  await home();
  await ctx.close();
  return errors;
}

(async () => {
  const server = spawn("node", [path.join(__dirname, "..", "servidor", "server.js")],
    { env: { ...process.env, PORT: "8791", BOT_DELAY_MS: "2500" }, stdio: "ignore" });
  await sleep(2500);
  const browser = await chromium.launch({ executablePath: EXE, args: ["--no-sandbox", "--use-gl=swiftshader"] });
  const errs = [];
  console.log("MOBILE 390x844");
  errs.push(...await runViewport(browser, "mobile", {
    viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 1,
    userAgent: "Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/130 Mobile Safari/537.36",
  }));
  console.log("DESKTOP 1280x800");
  errs.push(...await runViewport(browser, "desktop", { viewport: { width: 1280, height: 800 } }));
  await browser.close();
  server.kill();
  console.log("erros de página:", errs.length, errs.slice(0, 5));
  console.log("capturas em", OUT, fs.readdirSync(OUT).filter(f => f.endsWith(".png")).length);
})().catch(e => { console.error("ERRO", e); process.exit(1); });
