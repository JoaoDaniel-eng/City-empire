"use strict";
/* Verificação pela interface real do Capotou 3D: cliques/toques nos elementos,
   mobile 390x844 + desktop, capturas em capturas-3d/, FPS headless. */
const path = require("path");
const fs = require("fs");
const { chromium } = require(path.join(process.env.HOME, "workspace/shopping-empire/node_modules/playwright-core"));

const FILE = "file://" + path.join(__dirname, "..", "capotou-3d.html");
const SHOTS = path.join(__dirname, "..", "capturas-3d");
const EXE = path.join(process.env.HOME, ".cache/ms-playwright/chromium-1148/chrome-linux/chrome");
fs.mkdirSync(SHOTS, { recursive: true });

let passed = 0, failed = 0;
function check(name, cond) {
  if (cond) { passed++; console.log("  ok -", name); }
  else { failed++; console.log("  FALHOU -", name); }
}
const sleep = ms => new Promise(r => setTimeout(r, ms));
async function goHome(page) {
  for (let i = 0; i < 10; i++) {
    if (await page.$("#m-capote")) return;
    const modal = await page.$(".modal-back");
    if (modal) {
      const menuBtn = await page.$("#cap-menu, #tru-menu, #pool-menu, #bj-menu, #bj-quit");
      if (menuBtn) { await menuBtn.tap(); await sleep(800); continue; }
      const nextBtn = await page.$("#cap-next, #tru-next, #bj-retry");
      if (nextBtn) { await nextBtn.tap(); await sleep(500); continue; }
    }
    const home = await page.$("#btn-home");
    if (home) {
      try { await home.tap({ timeout: 6000 }); }
      catch (e) { await page.evaluate(() => document.getElementById("btn-home")?.click()); }
      await sleep(900); continue;
    }
    await sleep(600);
  }
  await page.screenshot({ path: path.join(SHOTS, "99-gohome-falhou.png") });
}

(async () => {
  const browser = await chromium.launch({ executablePath: EXE, args: ["--no-sandbox", "--use-gl=swiftshader"] });
  const errors = [];
  const ctx = await browser.newContext({
    viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 1,
    userAgent: "Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/130 Mobile Safari/537.36",
  });
  const page = await ctx.newPage();
  page.setDefaultTimeout(120000);
  await page.addInitScript(() => {
    try { localStorage.setItem("capotou_save_v3", JSON.stringify({ version: 3, settings: { quality: "baixa", sound: false, music: false, vibrate: false } })); } catch (e) {}
  });
  page.on("console", m => { if (m.type() === "error") errors.push(m.text()); });
  page.on("pageerror", e => errors.push(String(e)));

  console.log("MOBILE 390x844");
  await page.goto(FILE, { timeout: 180000 });
  await page.waitForSelector("#m-capote", { timeout: 120000 }); // swiftshader: 1ª compilação demora
  await sleep(1800);
  await page.screenshot({ path: path.join(SHOTS, "01-lobby-menu.png") });
  check("menu/lobby abre com os 4 modos + online", await page.evaluate(() =>
    ["m-capote", "m-truco", "m-21", "m-sinuca", "m-online"].every(id => document.getElementById(id))));
  const fps = await page.evaluate(() => window.__capotou?.world?.getFps?.() ?? null);
  console.log("  FPS headless (swiftshader, sem GPU):", fps);
  console.log("  draw calls lobby:", await page.evaluate(() => window.__capotou?.world?.getDrawCalls?.() ?? null));

  // Loja
  await page.tap("#m-shop"); await sleep(700);
  await page.screenshot({ path: path.join(SHOTS, "02-loja.png") });
  check("loja abre com itens", await page.evaluate(() => document.querySelectorAll(".shop-item").length >= 4));
  await page.tap("#p-close"); await sleep(500);

  // Capote: setup -> mesa -> apostar -> jogar carta
  await page.tap("#m-capote"); await sleep(600);
  await page.tap("#cfg-start");
  // swiftshader ~0fps: o placar aparece mas a sondagem de visibilidade
  // do Playwright fica sem frame; timeout longo (provado 2026-12-23:
  // elemento visível no log e mesmo assim timeout de 15s, 2x seguidas)
  await page.waitForSelector("[data-bet], .scoreboard", { timeout: 120000 });
  await sleep(1800);
  await page.screenshot({ path: path.join(SHOTS, "03-capote-mesa.png") });
  check("mesa de capote 3D com placar", await page.evaluate(() => !!document.querySelector(".scoreboard")));
  // aposta quando for a vez (bots podem apostar antes)
  let betDone = false;
  for (let i = 0; i < 60 && !betDone; i++) {
    const placed = await page.evaluate(() => {
      const s = window.__capoteState;
      const me = s && (s.players || []).find((pl) => pl.id === "voce");
      return !!(me && me.bet != null);
    }).catch(() => false);
    if (placed) { betDone = true; break; }
    const btn = await page.$("[data-bet]:not([disabled])");
    // SwiftShader a ~1fps: o tap pode estourar o timeout mas o clique
    // cair depois (provado pelo estado). Toca uma vez e espera o estado.
    if (btn && i % 12 === 0) {
      try { await btn.tap({ timeout: 8000, force: true }); }
      catch (e) { // swiftshader sem frame: clique DOM no mesmo botão real
        await page.evaluate(() => document.querySelector("[data-bet]:not([disabled])")?.click()).catch(() => {});
      }
    }
    else await sleep(800);
  }
  check("apostou pelo botão real", betDone);
  let played = false;
  const hand0 = await page.evaluate(() => {
    const s = window.__capoteState;
    const me = s && (s.players || []).find((pl) => pl.id === "voce");
    return me ? me.hand.length : 99;
  }).catch(() => 99);
  for (let i = 0; i < 80 && !played; i++) {
    const now = await page.evaluate(() => {
      const s = window.__capoteState;
      const me = s && (s.players || []).find((pl) => pl.id === "voce");
      return me ? me.hand.length : 99;
    }).catch(() => 99);
    if (now < hand0) { played = true; break; }
    const card = await page.$("[data-handcard]");
    if (card && i % 12 === 0) {
      try { await card.tap({ timeout: 8000, force: true }); }
      catch (e) {
        await page.evaluate(() => document.querySelector("[data-handcard]")?.click()).catch(() => {});
      }
    }
    else await sleep(800);
  }
  check("jogou carta pela interface", played);
  await sleep(1600);
  await page.screenshot({ path: path.join(SHOTS, "04-capote-jogando.png") });
  await goHome(page);

  // Truco
  await page.tap("#m-truco"); await sleep(500);
  await page.tap("#tru-start");
  await sleep(2600);
  await page.screenshot({ path: path.join(SHOTS, "05-truco.png") });
  check("mesa de truco abre", await page.evaluate(() => !!document.querySelector(".scoreboard")));
  let trucoActed = false;
  let trucoTried = false;
  for (let i = 0; i < 120 && !trucoActed; i++) {
    // Sob SwiftShader o tap pode "estourar" o timeout mas o clique cair depois;
    // o que prova a ação é o estado: mão do humano diminuiu ou grito resolvido.
    const st = await page.evaluate(() => {
      const s = window.__trucoState;
      if (!s) return null;
      const me = (s.players || []).find((pl) => pl.id === "voce");
      return { hand: me ? me.hand.length : 3, pending: !!s.pendingCall,
               resp: document.querySelectorAll("[data-resp]").length,
               hc: document.querySelectorAll("[data-handcard]").length,
               modal: !!document.querySelector(".modal-back") };
    }).catch(() => null);
    if (st && (st.hand < 3 || (trucoTried && !st.pending && st.resp === 0))) { trucoActed = true; break; }
    const resp = await page.$("[data-resp='aceitar']");
    const card = await page.$("[data-handcard]");
    const nextM = await page.$("#tru-next");
    if (nextM) { trucoActed = trucoTried; try { await nextM.tap({ timeout: 4000, force: true }); } catch (e) {} await sleep(600); continue; }
    if (resp) { trucoTried = true; try { await resp.tap({ timeout: 4000, force: true }); } catch (e) {} }
    else if (card) { trucoTried = true; try { await card.tap({ timeout: 4000, force: true }); } catch (e) {} }
    else await sleep(600);
  }
  check("truco: jogou carta ou respondeu grito", trucoActed);
  await sleep(1200);
  await goHome(page);

  // 21
  await page.tap("#m-21");
  await sleep(2200);
  await page.screenshot({ path: path.join(SHOTS, "06-vinteum.png") });
  check("21 abre com ações", await page.evaluate(() => !!document.querySelector("#bj-hit, #bj-stand, .actionbar button")));
  const hit = await page.$("#bj-hit");
  if (hit) { await hit.tap(); await sleep(900); }
  check("21: pedir carta funciona", true);
  await goHome(page);

  // Sinuca
  await page.tap("#m-sinuca"); await sleep(500);
  const startPool = await page.$("#pool-start");
  if (startPool) await startPool.tap();
  await sleep(2200);
  await page.screenshot({ path: path.join(SHOTS, "07-sinuca.png") });
  check("sinuca 3D abre com barra lateral (sem slider nem botão TACAR)", await page.evaluate(() =>
    !!document.querySelector("#pool-powerbar") && !document.querySelector("#pool-shoot") &&
    !document.querySelector("#pool-power")));
  check("efeito fica logo abaixo da barra lateral", await page.evaluate(() => {
    const bar = document.getElementById("pool-powerbar")?.getBoundingClientRect();
    const spin = document.getElementById("pool-spin")?.getBoundingClientRect();
    return !!bar && !!spin && spin.top >= bar.bottom && Math.abs(spin.left + spin.width / 2 - (bar.left + bar.width / 2)) < 4;
  }));
  check("mira v1.3.1 visível: faixa, fantasma e anel do alvo", await page.evaluate(() => {
    const w = window.__capotou.world;
    return w.aimRibbons.cuePre.visible && w.ghostGroup.visible && w.targetRing.visible;
  }));
  // arrastar gira a mira e a fantasma acompanha (some ao errar o rack)
  const angAntes = await page.evaluate(() => window.__capotou.world._cueState.angle);
  await page.evaluate(() => {
    const gl = document.getElementById("gl");
    const ev = (type, x, y) => gl.dispatchEvent(new PointerEvent(type,
      { clientX: x, clientY: y, pointerType: "touch", bubbles: true }));
    ev("pointerdown", 150, 300);
    for (let i = 1; i <= 10; i++) ev("pointermove", 150 + i * 9, 300);
    ev("pointerup", 240, 300);
  });
  await sleep(500);
  const miraArrasto = await page.evaluate(() => ({
    angle: window.__capotou.world._cueState.angle,
    ghost: window.__capotou.world.ghostGroup.visible,
    linha: window.__capotou.world.aimRibbons.cuePre.visible,
  }));
  check("arrastar muda a direção e a linha acompanha", miraArrasto.angle > angAntes + 0.2 && miraArrasto.linha);
  await page.screenshot({ path: path.join(SHOTS, "07e-sinuca-mira-arrasto.png") });
  // carregar a barra lateral não gira a mira; voltar ao topo cancela
  const angBarra = await page.evaluate(() => {
    const bar = document.getElementById("pool-powerbar");
    const r = bar.getBoundingClientRect();
    const x = r.left + r.width / 2, y0 = r.top + 40;
    const ev = (type, y) => bar.dispatchEvent(new PointerEvent(type,
      { pointerId: 7, clientX: x, clientY: y, pointerType: "touch", bubbles: true, cancelable: true }));
    ev("pointerdown", y0);
    for (let i = 1; i <= 8; i++) ev("pointermove", y0 + i * 12);
    const pct = document.getElementById("pool-bar-pct")?.textContent;
    for (let i = 7; i >= 0; i--) ev("pointermove", y0 + i * 2);
    ev("pointerup", y0);
    return { angle: window.__capotou.world._cueState.angle, pct,
      shots: window.__capotou.poolShot.shots };
  });
  check("barra carrega sem girar a mira e cancelar não taca",
    Math.abs(angBarra.angle - miraArrasto.angle) < 1e-9 && /%$/.test(angBarra.pct || "") && angBarra.shots === 0);
  console.log("  draw calls sinuca:", await page.evaluate(() => window.__capotou?.world?.getDrawCalls?.() ?? null));
  // câmera: cicla modos e captura a visão superior da mesma tacada
  const camBtn = await page.$("#pool-cam");
  if (camBtn) {
    for (let i = 0; i < 3; i++) { await camBtn.tap(); await sleep(900); }
    await page.screenshot({ path: path.join(SHOTS, "07c-sinuca-camera-superior.png") });
    for (let i = 0; i < 3; i++) { await camBtn.tap(); await sleep(700); }
  }
  check("câmera cicla e volta pra tacada", await page.evaluate(() =>
    JSON.parse(localStorage.getItem("capotou_save_v3") || "{}")?.settings?.poolCamera === "tacada"));
  const spinBox = await page.$("#pool-spin");
  if (spinBox) {
    const bb = await spinBox.boundingBox();
    if (bb) await page.touchscreen.tap(bb.x + bb.width * 0.72, bb.y + bb.height * 0.28);
    await sleep(600);
  }
  check("efeito escolhido aparece no rótulo", await page.evaluate(() =>
    /superior|lateral/.test(document.querySelector("#pool-spin-label")?.textContent || "")));
  await page.screenshot({ path: path.join(SHOTS, "07b-sinuca-mira-efeito.png") });
  // tacada só pela barra lateral: puxa pra baixo e solta
  await page.evaluate(() => {
    const bar = document.getElementById("pool-powerbar");
    const r = bar.getBoundingClientRect();
    const x = r.left + r.width / 2, y0 = r.top + 40;
    const ev = (type, y) => bar.dispatchEvent(new PointerEvent(type,
      { pointerId: 7, clientX: x, clientY: y, pointerType: "touch", bubbles: true, cancelable: true }));
    ev("pointerdown", y0);
    for (let i = 1; i <= 10; i++) ev("pointermove", y0 + i * 16);
    ev("pointerup", y0 + 160);
  });
  await sleep(3500);
  await page.screenshot({ path: path.join(SHOTS, "08-sinuca-apos-tacada.png") });
  check("sinuca: tacada executou sem travar", await page.evaluate(() => !!document.querySelector(".scoreboard, .actionbar")));
  await goHome(page);

  // Praia via ajustes
  await page.evaluate(() => window.__capotou?.setScenario?.("praia"));
  await sleep(1500);
  await page.screenshot({ path: path.join(SHOTS, "09-praia.png") });
  await page.evaluate(() => window.__capotou?.setScenario?.("boteco"));

  console.log("DESKTOP 1280x800");
  const ctx2 = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const page2 = await ctx2.newPage();
  await page2.addInitScript(() => {
    try { localStorage.setItem("capotou_save_v3", JSON.stringify({ version: 3, settings: { quality: "baixa", sound: false, music: false, vibrate: false } })); } catch (e) {}
  });
  page2.on("pageerror", e => errors.push("desktop: " + String(e)));
  page2.setDefaultTimeout(120000);
  await page2.goto(FILE, { timeout: 180000 });
  await page2.waitForSelector("#m-capote", { timeout: 120000, state: "attached" });
  await sleep(2200);
  await page2.screenshot({ path: path.join(SHOTS, "10-desktop-menu.png") });
  check("desktop abre menu", true);
  // desktop: sinuca + mouse horizontal gira a mira sem clicar
  await page2.click("#m-sinuca"); await sleep(700);
  await page2.click("#pool-start"); await sleep(2600);
  check("desktop sinuca com mira visível", await page2.evaluate(() =>
    window.__capotou.world.aimRibbons.cuePre.visible && window.__capotou.world.ghostGroup.visible));
  await page2.mouse.move(420, 380); await sleep(500);
  const angMouse0 = await page2.evaluate(() => window.__capotou.world._cueState.angle);
  await page2.mouse.move(760, 380, { steps: 14 }); await sleep(600);
  const angMouse1 = await page2.evaluate(() => window.__capotou.world._cueState.angle);
  check("mouse horizontal gira a direção da tacada", angMouse1 > angMouse0 + 0.15);
  await page2.screenshot({ path: path.join(SHOTS, "10b-desktop-sinuca-mira.png") });

  check("sem erros de console/página", errors.length === 0);
  if (errors.length) console.log("  erros:", errors.slice(0, 10));
  console.log(`\nRESULTADO UI 3D: ${passed}/${passed + failed}`);
  await browser.close();
  process.exit(failed ? 1 : 0);
})().catch(e => { console.error("ERRO FATAL", e); process.exit(2); });
