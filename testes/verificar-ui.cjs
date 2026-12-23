"use strict";
/* Verificação pela interface real: toques/cliques nos elementos, mobile + desktop.
   Usa o playwright-core já presente no workspace e o Chromium em cache. */
const path = require("path");
const { chromium } = require(path.join(process.env.HOME, "workspace/shopping-empire/node_modules/playwright-core"));

const FILE = "file://" + path.join(__dirname, "..", "capotou.html");
const SHOTS = path.join(__dirname, "..", "capturas");
const EXE = path.join(process.env.HOME, ".cache/ms-playwright/chromium-1148/chrome-linux/chrome");

let passed = 0, failed = 0;
function check(name, cond){
  if (cond){ passed++; console.log("  ok -", name); }
  else { failed++; console.log("  FALHOU -", name); }
}
const sleep = ms => new Promise(r=>setTimeout(r,ms));

(async () => {
  const browser = await chromium.launch({ executablePath: EXE, args:["--no-sandbox"] });
  const errors = [];

  /* ---------- MOBILE 390x844 ---------- */
  console.log("MOBILE 390x844");
  const ctx = await browser.newContext({
    viewport:{ width:390, height:844 }, isMobile:true, hasTouch:true,
    deviceScaleFactor:2, userAgent:"Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/130 Mobile Safari/537.36"
  });
  const page = await ctx.newPage();
  page.on("console", msg => { if (msg.type()==="error") errors.push(msg.text()); });
  page.on("pageerror", e => errors.push(String(e)));
  await page.goto(FILE);
  await page.waitForTimeout(500);
  check("menu abre com o título", await page.locator(".sign h1").isVisible());
  check("botões Capote e Sinuca visíveis",
    await page.locator("#btn-go-capote").isVisible() && await page.locator("#btn-go-sinuca").isVisible());
  await page.screenshot({ path: path.join(SHOTS,"01-menu-mobile.png") });

  await page.tap("#btn-help");
  await page.waitForTimeout(350);
  check("ajuda abre", await page.locator("#modal-help.show").isVisible());
  await page.tap("#tab-sinuca");
  await page.waitForTimeout(200);
  check("aba sinuca da ajuda", await page.locator("#help-sinuca").isVisible());
  await page.screenshot({ path: path.join(SHOTS,"02-ajuda-mobile.png") });
  await page.tap('#modal-help [data-close="modal-help"]');
  await page.waitForTimeout(250);

  /* Capote: mão 1 (1 carta, jogador aposta primeiro) */
  await page.tap("#btn-go-capote");
  await page.waitForSelector("#bet-panel.show", { timeout: 8000 });
  check("capote: painel de apostas aparece", true);
  const betCount = await page.locator("#bet-btns .bet-btn").count();
  check("capote: apostas 0..1 na mão de 1 carta", betCount===2);
  await page.screenshot({ path: path.join(SHOTS,"03-capote-aposta-mobile.png") });
  await page.tap('#bet-btns .bet-btn[data-bid="0"]');
  /* bots apostam e jogam; jogador lidera a vaza */
  await page.waitForSelector(".hand-card.playable", { timeout: 12000 });
  check("capote: carta do jogador fica tocável na vez dele", true);
  await page.screenshot({ path: path.join(SHOTS,"04-capote-mesa-mobile.png") });
  await page.tap(".hand-card.playable");
  await page.waitForSelector("#modal-result.show", { timeout: 15000 });
  const handTitle = await page.locator("#result-title").innerText();
  check("capote: fim da mão 1 com resultado ("+handTitle+")", /Fim da mão 1|capotou|REI/.test(handTitle));
  await page.screenshot({ path: path.join(SHOTS,"05-capote-fim-mao-mobile.png") });

  /* Mão 2: jogador aposta por último. A aposta que fecha a soma só é
     proibida se estiver no alcance (0..mão): se os bots já apostaram
     acima do nº de cartas, nenhuma aposta fecha a soma e nada bloqueia. */
  await page.tap("#result-primary");
  await page.waitForSelector("#bet-panel.show", { timeout: 15000 });
  const disabledBids = await page.locator("#bet-btns .bet-btn:disabled").count();
  const hint = await page.locator("#bet-hint").innerText();
  const betState = await page.evaluate(() => {
    const size = document.querySelectorAll("#bet-btns .bet-btn").length - 1;
    const bets = [...document.body.innerText.matchAll(/Aposta (\d+) · Feitas/g)].map(m => +m[1]);
    const forbidden = size - bets.reduce((s, b) => s + b, 0);
    return { size, bets, forbidden };
  });
  const expectBlock = betState.forbidden >= 0 && betState.forbidden <= betState.size;
  console.log("  mão 2:", JSON.stringify(betState), "bloqueio esperado:", expectBlock);
  check("capote: aposta que fecha a soma está bloqueada (quando existe)",
    disabledBids === (expectBlock ? 1 : 0));
  check("capote: bloqueio explicado na tela (quando existe)",
    expectBlock ? /não pode apostar/.test(hint) : !/não pode apostar/.test(hint));
  await page.screenshot({ path: path.join(SHOTS,"06-capote-aposta-bloqueada-mobile.png") });
  await page.tap("#bet-btns .bet-btn:not(:disabled)");
  /* joga a mão 2 inteira tocando nas cartas quando for a vez */
  let hand2Done = false;
  for (let i=0;i<60 && !hand2Done;i++){
    if (await page.locator("#modal-result.show").isVisible().catch(()=>false)) { hand2Done = true; break; }
    const playable = page.locator(".hand-card.playable").first();
    if (await playable.isVisible().catch(()=>false)) await playable.tap().catch(()=>{});
    await sleep(600);
  }
  check("capote: mão 2 jogada até o fim pela interface", hand2Done);
  await page.tap("#result-secondary"); /* sair da partida */
  await page.waitForTimeout(400);
  check("volta ao menu", await page.locator("#screen-menu.active").isVisible());

  /* Sinuca */
  await page.tap("#btn-go-sinuca");
  await page.waitForTimeout(700);
  check("sinuca: mesa visível", await page.locator("#sin-canvas").isVisible());
  const nonBlank = await page.evaluate(()=>{
    const c = document.getElementById("sin-canvas");
    const g = c.getContext("2d");
    const d = g.getImageData(0,0,c.width,c.height).data;
    const colors = new Set();
    for (let i=0;i<d.length;i+=4000) colors.add(d[i]+","+d[i+1]+","+d[i+2]);
    return colors.size;
  });
  check("sinuca: canvas desenhado (cores distintas: "+nonBlank+")", nonBlank > 8);
  await page.screenshot({ path: path.join(SHOTS,"07-sinuca-mobile.png") });
  /* mira arrastando na mesa e força alta pra saída */
  const box = await page.locator("#sin-canvas").boundingBox();
  await page.touchscreen.tap(box.x + box.width/2, box.y + box.height*0.30);
  await page.evaluate(()=>{ const p=document.getElementById("power"); p.value=92; p.dispatchEvent(new Event("input")); });
  await page.tap("#aim-right"); await page.tap("#aim-left"); /* ajuste fino responde */
  check("sinuca: botão TACAR habilitado na vez do jogador",
    await page.locator("#btn-shoot").isEnabled());
  await page.tap("#btn-shoot");
  /* espera a tacada (e a do bot, se for a vez dele) resolver */
  let settled = false;
  for (let i=0;i<90 && !settled;i++){
    await sleep(700);
    const placeVisible = await page.locator("#btn-place").isVisible().catch(()=>false);
    if (placeVisible){
      const okBtn = page.locator("#btn-place");
      if (await okBtn.isEnabled()) await okBtn.tap().catch(()=>{});
      continue;
    }
    if (await page.locator("#modal-result.show").isVisible().catch(()=>false)) { settled = true; break; }
    if (await page.locator("#btn-shoot").isEnabled().catch(()=>false)) settled = true;
  }
  check("sinuca: tacada resolveu e o jogo seguiu (vez definida)", settled);
  const banner = await page.locator("#sin-banner").innerText();
  console.log("    banner sinuca:", banner);
  await page.screenshot({ path: path.join(SHOTS,"08-sinuca-apos-tacada-mobile.png") });
  if (await page.locator("#modal-result.show").isVisible().catch(()=>false))
    await page.tap("#result-secondary");
  else
    await page.tap("#sin-exit");
  await page.waitForTimeout(400);
  check("sinuca: sai pro menu", await page.locator("#screen-menu.active").isVisible());
  await ctx.close();

  /* ---------- DESKTOP 1280x800 ---------- */
  console.log("DESKTOP 1280x800");
  const dctx = await browser.newContext({ viewport:{ width:1280, height:800 } });
  const dpage = await dctx.newPage();
  dpage.on("console", msg => { if (msg.type()==="error") errors.push("desktop: "+msg.text()); });
  dpage.on("pageerror", e => errors.push("desktop: "+String(e)));
  await dpage.goto(FILE);
  await dpage.waitForTimeout(500);
  await dpage.screenshot({ path: path.join(SHOTS,"09-menu-desktop.png") });
  await dpage.click("#btn-go-capote");
  await dpage.waitForSelector("#bet-panel.show", { timeout: 8000 });
  check("desktop: capote abre e pede aposta", true);
  await dpage.screenshot({ path: path.join(SHOTS,"10-capote-desktop.png") });
  await dpage.click("#cap-exit");
  await dpage.waitForTimeout(300);
  await dpage.click("#btn-go-sinuca");
  await dpage.waitForTimeout(700);
  check("desktop: sinuca abre", await dpage.locator("#sin-canvas").isVisible());
  await dpage.screenshot({ path: path.join(SHOTS,"11-sinuca-desktop.png") });
  await dctx.close();

  check("sem erros de console/página", errors.length===0);
  if (errors.length) console.log("    erros:", errors.slice(0,6).join(" | "));
  await browser.close();
  console.log("\n" + passed + " passaram, " + failed + " falharam (total " + (passed+failed) + ")");
  process.exit(failed ? 1 : 0);
})().catch(e => { console.error("ERRO NA VERIFICAÇÃO:", e.message); process.exit(1); });
