"use strict";
/* Controles de tacada v1.9.0 pela interface real (headless):
   PC Ctrl+mouse (travar, recuar, avançar devagar/rápido, cancelar
   soltando Ctrl/Esc, avanço lento demais) e celular (arrastar mirar
   com ajuste fino, barra lateral em forças diferentes, cancelar,
   toque acidental, multitoque). Forças resultantes medidas via
   window.__capotou.poolShot. Capturas em capturas-3d/controles/. */
const path = require("path");
const fs = require("fs");
const { chromium } = require(path.join(process.env.HOME, "workspace/shopping-empire/node_modules/playwright-core"));

const FILE = "file://" + path.join(__dirname, "..", "capotou-3d.html");
const SHOTS = path.join(__dirname, "..", "capturas-3d", "controles");
const EXE = path.join(process.env.HOME, ".cache/ms-playwright/chromium-1148/chrome-linux/chrome");
fs.mkdirSync(SHOTS, { recursive: true });

let passed = 0, failed = 0;
function check(name, cond, extra = "") {
  if (cond) { passed++; console.log("  ok -", name, extra); }
  else { failed++; console.log("  FALHOU -", name, extra); }
}
const sleep = ms => new Promise(r => setTimeout(r, ms));
const dbg = page => page.evaluate(() => ({ ...window.__capotou.poolShot,
  angle: window.__capotou.world._cueState?.angle ?? null,
  lockText: document.getElementById("pool-lock-text")?.textContent || "",
  lockVisible: !!document.getElementById("pool-lock") && !document.getElementById("pool-lock").hidden,
  barPct: document.getElementById("pool-bar-pct")?.textContent || "",
  barSide: document.getElementById("pool-shot-side")?.className || "",
}));

async function inject(page) {
  await page.evaluate(() => {
    window.__vt = 100000;
    window.__ev = (target, type, o = {}) => {
      const el = typeof target === "string" ? document.querySelector(target) : target;
      const ev = new PointerEvent(type, { bubbles: true, cancelable: true,
        pointerId: o.id ?? 1, pointerType: o.pt || "touch",
        clientX: o.x || 0, clientY: o.y || 0,
        movementX: o.mx || 0, movementY: o.my || 0, buttons: o.buttons || 0 });
      if (o.dt) window.__vt += o.dt;
      Object.defineProperty(ev, "timeStamp", { value: window.__vt });
      el.dispatchEvent(ev);
    };
    window.__key = (type, key) => window.dispatchEvent(
      new KeyboardEvent(type, { key, bubbles: true, cancelable: true }));
    window.__sleep = ms => new Promise(r => setTimeout(r, ms));
  });
}
async function enterTraining(page) {
  await page.evaluate(() => document.getElementById("btn-home")?.click());
  await page.waitForSelector("#m-sinuca", { timeout: 30000 });
  await sleep(250);
  await page.evaluate(() => document.getElementById("m-sinuca").click());
  await page.waitForSelector("[data-pool='training']", { timeout: 30000 });
  await page.evaluate(() => document.querySelector("[data-pool='training']").click());
  await sleep(150);
  await page.evaluate(() => document.getElementById("pool-start").click());
  await page.waitForSelector("#pool-powerbar", { timeout: 30000 });
  await sleep(800);
  await inject(page);
}
// Gesto Ctrl completo dentro da página (timestamps reais).
const ctrlGesture = (page, { pull, pullStepMs = 30, advStep, advStepMs }) =>
  page.evaluate(async ({ pull, pullStepMs, advStep, advStepMs }) => {
    const gl = document.getElementById("gl");
    window.__key("keydown", "Control");
    let y = 300;
    window.__ev(gl, "pointermove", { pt: "mouse", x: 640, y, my: 0 });
    for (let d = 0; d < pull; d += 20) {
      y += 20;
      window.__ev(gl, "pointermove", { pt: "mouse", x: 640, y, my: 20, dt: pullStepMs });
      
    }
    for (let d = 0; d < pull; d += advStep) {
      y -= advStep;
      window.__ev(gl, "pointermove", { pt: "mouse", x: 640, y, my: -advStep, dt: advStepMs });
      
    }
    window.__key("keyup", "Control");
  }, { pull, pullStepMs, advStep, advStepMs });

(async () => {
  const browser = await chromium.launch({ executablePath: EXE, args: ["--no-sandbox", "--use-gl=swiftshader"] });
  const errors = [];

  console.log("DESKTOP 1280x800 — Ctrl+mouse");
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const page = await ctx.newPage();
  page.setDefaultTimeout(120000);
  await page.addInitScript(() => {
    try { localStorage.setItem("capotou_save_v3", JSON.stringify(
      { version: 3, settings: { quality: "baixa", sound: false, music: false, vibrate: true } })); } catch (e) {}
  });
  page.on("pageerror", e => errors.push("desktop: " + String(e)));
  await page.goto(FILE, { timeout: 180000 });
  await page.waitForSelector("#m-sinuca", { timeout: 120000, state: "attached" });
  await sleep(1500);
  // ajustes novos presentes
  await page.evaluate(() => document.querySelector("[aria-label='Ajustes']")?.click());
  await sleep(700);
  check("ajustes: sensibilidade Ctrl, lado e sensibilidade da barra", await page.evaluate(() =>
    !!document.querySelector("[data-set='shotSens']") &&
    !!document.querySelector("[data-set='shotBarSide']") &&
    !!document.querySelector("[data-set='barSens']")));
  await enterTraining(page);
  let d = await dbg(page);
  check("barra lateral presente (direita por padrão)", /side-right/.test(d.barSide), d.barSide);

  // 1) Travar + recuar + soltar Ctrl cancela; mira não gira travada
  const ang0 = d.angle;
  await page.evaluate(async () => {
    const gl = document.getElementById("gl");
    window.__key("keydown", "Control");
    let y = 300;
    window.__ev(gl, "pointermove", { pt: "mouse", x: 640, y, my: 0 });
    for (let i = 0; i < 9; i++) { y += 20; window.__ev(gl, "pointermove", { pt: "mouse", x: 640, y, my: 20, dt: 30 });  }
    // horizontal com Ctrl segurado NÃO gira a mira
    window.__ev(gl, "pointermove", { pt: "mouse", x: 900, y, mx: 260, my: 0 });
  });
  d = await dbg(page);
  check("Ctrl trava a mira (indicador visível)", d.locked && d.lockVisible && /MIRA TRAVADA/.test(d.lockText), d.lockText);
  check("taco recuou com o mouse pra trás", d.pullGap > 0.15, `gap=${d.pullGap?.toFixed(3)}m`);
  check("mouse horizontal não gira com mira travada", Math.abs(d.angle - ang0) < 1e-9, `Δ=${(d.angle - ang0).toFixed(4)}`);
  await sleep(1500); // < idleResetMs (2,2s) pra nao resetar o gesto
  await page.screenshot({ path: path.join(SHOTS, "desktop-mira-travada.png") });
  await page.evaluate(() => window.__key("keyup", "Control"));
  await sleep(500);
  d = await dbg(page);
  check("soltar Ctrl antes do contato destrava sem tacar", !d.locked && d.shots === 0 && d.cancels >= 1,
    `shots=${d.shots} cancels=${d.cancels}`);

  // 2) Avanço devagar = toque suave
  await ctrlGesture(page, { pull: 160, advStep: 16, advStepMs: 80 }); // ~200px/s
  await sleep(600);
  d = await dbg(page);
  console.log(`  força medida avanço devagar (~200px/s): ${Math.round((d.lastShot?.power || 0) * 100)}% vel=${d.lastShot?.velocity}px/s`);
  check("avanço devagar taca suave via Ctrl", d.lastShot?.via === "ctrl" && d.lastShot.power > 0.03 && d.lastShot.power < 0.3,
    JSON.stringify(d.lastShot));

  // 3) Força ao vivo no meio do avanço + Esc cancela
  await enterTraining(page);
  await page.evaluate(async () => {
    const gl = document.getElementById("gl");
    window.__key("keydown", "Control");
    let y = 300;
    window.__ev(gl, "pointermove", { pt: "mouse", x: 640, y, my: 0 });
    for (let i = 0; i < 11; i++) { y += 20; window.__ev(gl, "pointermove", { pt: "mouse", x: 640, y, my: 20, dt: 25 });  }
    for (let i = 0; i < 6; i++) { y -= 20; window.__ev(gl, "pointermove", { pt: "mouse", x: 640, y, my: -20, dt: 14 });  }
  });
  d = await dbg(page);
  check("indicador de força ao vivo durante o avanço", d.phase === "avanco" && d.livePower > 0.4 && /FORÇA \d+%/.test(d.lockText),
    `${d.lockText} live=${Math.round(d.livePower * 100)}%`);
  await sleep(1500); // < idleResetMs (2,2s) pra nao resetar o gesto
  await page.screenshot({ path: path.join(SHOTS, "desktop-forca-ao-vivo.png") });
  const shotsBefore = d.shots;
  await page.evaluate(() => window.__key("keydown", "Escape"));
  await sleep(400);
  d = await dbg(page);
  check("Esc cancela sem tacar", !d.locked && d.shots === shotsBefore, `shots=${d.shots}`);

  // 4) Avanço rápido = forte/quebra
  await ctrlGesture(page, { pull: 220, advStep: 20, advStepMs: 12 }); // ~1600px/s
  await sleep(600);
  d = await dbg(page);
  console.log(`  força medida avanço rápido (~1600px/s): ${Math.round((d.lastShot?.power || 0) * 100)}% vel=${d.lastShot?.velocity}px/s`);
  check("avanço rápido taca forte via Ctrl", d.lastShot?.via === "ctrl" && d.lastShot.power > 0.65,
    JSON.stringify(d.lastShot));
  await page.screenshot({ path: path.join(SHOTS, "desktop-apos-tacada-rapida.png") });

  // 5) Avanço lento demais cancela
  await enterTraining(page);
  const cancelsBefore = (await dbg(page)).cancels;
  await ctrlGesture(page, { pull: 80, advStep: 8, advStepMs: 160 }); // 50px/s
  await sleep(500);
  d = await dbg(page);
  check("avanço lento demais (<70px/s) cancela sem tacar",
    d.shots === 0 && d.cancels > cancelsBefore && !d.locked,
    `shots=${d.shots} cancels=${d.cancels}`);

  // 6) Pointer lock v1.10.1/v1.10.3: clicar na mesa esconde o ponteiro e
  // ele FICA escondido a mira inteira (bug do Daniel: mover o mouse sem
  // botão travava na borda; soltar o botão saía do lock e o próximo
  // arrasto caía no cooldown do Chrome).
  // Headless não concede lock de verdade pra evento sintético, então o
  // teste simula o navegador concedendo (pointerLockElement + change) e
  // prova o caminho movementX; o fallback negado é testado logo abaixo.
  await enterTraining(page);
  // swiftshader lento: esperar a tacada anterior terminar (mira liberada)
  await page.waitForFunction(() => window.__capotou.poolShot.phase === "mira",
    null, { timeout: 60000 }).catch(() => {});
  // v1.10.3: o lock real do gesto Ctrl anterior continua ativo; sair dele
  // antes de instalar a simulação (senão requestLock vê lock e não pede).
  await page.evaluate(() => { try { document.exitPointerLock(); } catch (e) {} });
  await sleep(1000);
  await page.evaluate(() => {
    const gl = document.getElementById("gl");
    window.__lockCalls = { req: 0, exit: 0 };
    const setLockEl = el => Object.defineProperty(document, "pointerLockElement",
      { configurable: true, get: () => el });
    gl.requestPointerLock = () => {
      window.__lockCalls.req++;
      setLockEl(gl);
      document.dispatchEvent(new Event("pointerlockchange"));
      return Promise.resolve();
    };
    document.exitPointerLock = () => {
      window.__lockCalls.exit++;
      setLockEl(null);
      document.dispatchEvent(new Event("pointerlockchange"));
    };
    window.__simulateBrowserEsc = () => { // Esc: navegador sai sem keydown
      setLockEl(null);
      document.dispatchEvent(new Event("pointerlockchange"));
    };
  });
  console.log("  estado pré-lock:", JSON.stringify(await page.evaluate(() => ({
    phase: window.__capotou.poolShot.phase, pointerLock: window.__capotou.poolShot.pointerLock,
    banner: document.querySelector(".pool-banner")?.textContent,
    hint: document.getElementById("pool-aim-hint")?.textContent }))));
  const angLock0 = (await dbg(page)).angle;
  await page.evaluate(async () => {
    const gl = document.getElementById("gl");
    // arrasto longo com clientX PARADO na borda direita (1279/1280):
    // só movementX anda — 200 x 40px = 8000px acumulados
    window.__ev(gl, "pointerdown", { pt: "mouse", x: 1279, y: 400, buttons: 1 });
    for (let i = 0; i < 200; i++)
      window.__ev(gl, "pointermove", { pt: "mouse", x: 1279, y: 400, mx: 40, buttons: 1, dt: 16 });
  });
  d = await dbg(page);
  const lockDelta = d.angle - angLock0;
  console.log(`  arrasto com lock: 8000px acumulados giraram ${(lockDelta * 57.3).toFixed(0)}°`);
  check("arrastar pede pointer lock e gira >360° sem travar na borda",
    d.pointerLock === "active" && lockDelta > Math.PI * 2,
    `lock=${d.pointerLock} Δ=${(lockDelta * 57.3).toFixed(0)}°`);
  await page.screenshot({ path: path.join(SHOTS, "desktop-sinuca-mirando-lock.png") });
  await page.evaluate(() => {
    const gl = document.getElementById("gl");
    window.__ev(gl, "pointerup", { pt: "mouse", x: 1279, y: 400 });
  });
  d = await dbg(page);
  const lockCalls = await page.evaluate(() => window.__lockCalls);
  check("v1.10.3: soltar o botão MANTÉM o lock (sem cair no cooldown)",
    d.pointerLock === "active" && lockCalls.req >= 1 && lockCalls.exit === 0,
    JSON.stringify(lockCalls));

  // O gesto que falhava: MOVER o mouse sem botão pra mirar/mexer o taco,
  // clientX parado na borda — com lock, movementX gira sem limite.
  const angHover0 = d.angle;
  await page.evaluate(async () => {
    const gl = document.getElementById("gl");
    for (let i = 0; i < 200; i++)
      window.__ev(gl, "pointermove", { pt: "mouse", x: 1279, y: 400, mx: 40, buttons: 0, dt: 16 });
  });
  d = await dbg(page);
  const hoverDelta = d.angle - angHover0;
  console.log(`  mover sem botão com lock: 8000px giraram ${(hoverDelta * 57.3).toFixed(0)}°`);
  check("v1.10.3: mover o mouse sem botão gira >360° sem travar na borda",
    d.pointerLock === "active" && hoverDelta > Math.PI * 2,
    `lock=${d.pointerLock} Δ=${(hoverDelta * 57.3).toFixed(0)}°`);

  // Ctrl também pede lock; Esc do navegador (perda do lock) cancela o gesto
  const cancelsLock0 = d.cancels;
  await page.evaluate(async () => {
    const gl = document.getElementById("gl");
    window.__key("keydown", "Control");
    let y = 400;
    for (let i = 0; i < 9; i++) { y += 20; window.__ev(gl, "pointermove", { pt: "mouse", x: 640, y: 400, my: 20, dt: 30 }); }
  });
  d = await dbg(page);
  check("Ctrl pede pointer lock e recua por movementY sem borda",
    d.locked && d.pointerLock === "active" && d.pullGap > 0.15,
    `lock=${d.pointerLock} gap=${d.pullGap?.toFixed(3)}m`);
  await page.evaluate(() => window.__simulateBrowserEsc());
  await sleep(300);
  d = await dbg(page);
  check("Esc (perda do lock) cancela o gesto Ctrl sem tacar",
    !d.locked && d.cancels > cancelsLock0 && d.shots === 0,
    `cancels=${d.cancels} shots=${d.shots}`);
  await page.evaluate(() => window.__key("keyup", "Control"));

  // Fallback: navegador nega o lock (cooldown/iframe) — arrasto antigo segue
  await page.evaluate(() => window.__simulateBrowserEsc());
  await sleep(200);
  await page.evaluate(() => {
    const gl = document.getElementById("gl");
    gl.requestPointerLock = () => Promise.reject(new Error("cooldown"));
  });
  const angFb0 = (await dbg(page)).angle;
  await page.evaluate(async () => {
    const gl = document.getElementById("gl");
    window.__ev(gl, "pointerdown", { pt: "mouse", x: 300, y: 400, buttons: 1 });
    for (let i = 1; i <= 20; i++)
      window.__ev(gl, "pointermove", { pt: "mouse", x: 300 + i * 10, y: 400, mx: 10, buttons: 1, dt: 16 });
    window.__ev(gl, "pointerup", { pt: "mouse", x: 500, y: 400 });
  });
  await sleep(300);
  d = await dbg(page);
  check("lock negado: fallback gira por clientX sem quebrar",
    d.angle - angFb0 > 0.1 && (d.pointerLock === "denied" || d.pointerLock === "off"),
    `Δ=${(d.angle - angFb0).toFixed(3)}rad lock=${d.pointerLock}`);

  console.log("MOBILE 390x844 — arrastar + barra lateral");
  const m = page;
  await m.setViewportSize({ width: 390, height: 844 });
  await sleep(600);
  await enterTraining(m);
  d = await dbg(m);
  const angM0 = d.angle;
  // arrasto lento/curto = ajuste fino
  await m.evaluate(async () => {
    const gl = document.getElementById("gl");
    window.__ev(gl, "pointerdown", { id: 1, x: 150, y: 300 });
    for (let i = 1; i <= 10; i++) { window.__ev(gl, "pointermove", { id: 1, x: 150 + i * 2, y: 300, dt: 45 });  }
    window.__ev(gl, "pointerup", { id: 1, x: 170, y: 300 });
  });
  await sleep(400);
  d = await dbg(m);
  const fineDelta = d.angle - angM0;
  console.log(`  mira fina: 20px lentos giraram ${(fineDelta * 57.3).toFixed(2)}° (antes seriam ${(20 * 0.0035 * 57.3).toFixed(2)}°)`);
  check("arrasto lento gira fino (menos que o arrasto antigo)", fineDelta > 0.005 && fineDelta < 20 * 0.0035 * 0.75,
    `Δ=${fineDelta.toFixed(4)}rad`);
  await m.screenshot({ path: path.join(SHOTS, "mobile-mira.png") });

  // barra ~50%: puxar 130px, conferir medidor/recuo, soltar taca
  await m.evaluate(async () => {
    const bar = document.getElementById("pool-powerbar");
    const r = bar.getBoundingClientRect();
    const x = r.left + r.width / 2, y0 = r.top + 60;
    window.__barXY = { x, y0 };
    window.__ev(bar, "pointerdown", { id: 7, x, y: y0 });
    for (let i = 1; i <= 10; i++) { window.__ev(bar, "pointermove", { id: 7, x, y: y0 + i * 13 });  }
  });
  d = await dbg(m);
  check("barra carrega proporcional com % e taco recuado",
    Math.abs(d.barFrac - 0.5) < 0.03 && d.barPct === "47%" && d.pullGap > 0.13,
    `frac=${d.barFrac.toFixed(2)} pct=${d.barPct} gap=${d.pullGap?.toFixed(3)}m`);
  await m.screenshot({ path: path.join(SHOTS, "mobile-barra-carregando.png") });
  await m.evaluate(() => {
    const bar = document.getElementById("pool-powerbar");
    window.__ev(bar, "pointerup", { id: 7, x: window.__barXY.x, y: window.__barXY.y0 + 130 });
  });
  await sleep(700);
  d = await dbg(m);
  console.log(`  força medida barra 50%: ${Math.round((d.lastShot?.power || 0) * 100)}%`);
  check("soltar a barra taca com a força carregada", d.lastShot?.via === "barra" &&
    d.lastShot.power > 0.4 && d.lastShot.power < 0.55, JSON.stringify(d.lastShot));

  // barra máxima + multitoque (2º dedo na mesa e na barra não quebra)
  await enterTraining(m);
  const angMax0 = (await dbg(m)).angle;
  await m.evaluate(async () => {
    const bar = document.getElementById("pool-powerbar");
    const gl = document.getElementById("gl");
    const r = bar.getBoundingClientRect();
    const x = r.left + r.width / 2, y0 = r.top + 40;
    window.__barXY = { x, y0 };
    window.__ev(bar, "pointerdown", { id: 7, x, y: y0 });
    for (let i = 1; i <= 10; i++) { window.__ev(bar, "pointermove", { id: 7, x, y: y0 + i * 30 });  }
    // 2º dedo na mesa tentando mirar + 3º dedo na barra: nada quebra
    window.__ev(gl, "pointerdown", { id: 9, x: 120, y: 300 });
    window.__ev(gl, "pointermove", { id: 9, x: 240, y: 300 });
    window.__ev(bar, "pointerdown", { id: 10, x, y: y0 });
    window.__ev(bar, "pointermove", { id: 10, x, y: y0 + 10 });
    window.__ev(gl, "pointerup", { id: 9, x: 240, y: 300 });
  });
  d = await dbg(m);
  check("barra máxima 100% + vibração + multitoque não quebra nem mira",
    d.barFrac >= 0.999 && d.barPct === "100%" && d.maxBuzzed && Math.abs(d.angle - angMax0) < 1e-9,
    `frac=${d.barFrac} pct=${d.barPct} buzz=${d.maxBuzzed} Δang=${(d.angle - angMax0).toFixed(4)}`);
  await m.screenshot({ path: path.join(SHOTS, "mobile-barra-maxima.png") });
  await m.evaluate(() => {
    const bar = document.getElementById("pool-powerbar");
    window.__ev(bar, "pointerup", { id: 7, x: window.__barXY.x, y: window.__barXY.y0 + 300 });
  });
  await sleep(700);
  d = await dbg(m);
  console.log(`  força medida barra máxima: ${Math.round((d.lastShot?.power || 0) * 100)}%`);
  check("soltar no máximo taca com força total (quebra)", d.lastShot?.via === "barra" && d.lastShot.power === 1,
    JSON.stringify(d.lastShot));

  // cancelar voltando ao topo + toque acidental
  await enterTraining(m);
  await m.evaluate(async () => {
    const bar = document.getElementById("pool-powerbar");
    const r = bar.getBoundingClientRect();
    const x = r.left + r.width / 2, y0 = r.top + 60;
    window.__ev(bar, "pointerdown", { id: 7, x, y: y0 });
    for (let i = 1; i <= 8; i++) { window.__ev(bar, "pointermove", { id: 7, x, y: y0 + i * 19 });  }
    for (let i = 7; i >= 0; i--) { window.__ev(bar, "pointermove", { id: 7, x, y: y0 + i * 2 });  }
    window.__ev(bar, "pointerup", { id: 7, x, y: y0 });
  });
  await sleep(500);
  d = await dbg(m);
  check("voltar o dedo ao topo e soltar cancela", d.shots === 0 && d.cancels >= 1 && d.barFrac === 0,
    `shots=${d.shots} cancels=${d.cancels}`);
  await m.evaluate(async () => {
    const bar = document.getElementById("pool-powerbar");
    const r = bar.getBoundingClientRect();
    const x = r.left + r.width / 2, y0 = r.top + 80;
    window.__ev(bar, "pointerdown", { id: 7, x, y: y0 });
    
    window.__ev(bar, "pointerup", { id: 7, x, y: y0 + 3 });
  });
  await sleep(500);
  d = await dbg(m);
  check("toque acidental curto na barra não taca", d.shots === 0, `shots=${d.shots}`);
  await m.screenshot({ path: path.join(SHOTS, "mobile-apos-cancelar.png") });

  check("sem erros de página", errors.length === 0, errors.slice(0, 3).join(" | "));
  console.log(`\nRESULTADO CONTROLES TACADA: ${passed}/${passed + failed}`);
  await browser.close();
  process.exit(failed ? 1 : 0);
})().catch(e => { console.error("ERRO FATAL", e); process.exit(2); });
