"use strict";
/* Capturas antes/depois da mesa standalone (v1.10.2) no mesmo ângulo:
   desktop lateral com a mesa na horizontal (como desktop-mira.png do
   sinuca-capote-threejs), mobile superior com a mesa na vertical (como
   mobile.png de lá) + câmera de tacada nos dois (HUD/mira intactos).
   Uso: node testes/capturas-mesa-standalone.cjs antes|depois */
const path = require("path");
const fs = require("fs");
const { chromium } = require(path.join(process.env.HOME, "workspace/shopping-empire/node_modules/playwright-core"));

const fase = process.argv[2] === "depois" ? "depois" : "antes";
const parte = process.argv[3] || "ambos"; // desktop | mobile | ambos
const FILE = "file://" + path.join(__dirname, "..", "capotou-3d.html");
const SHOTS = path.join(__dirname, "..", "capturas-3d", "mesa-standalone");
const EXE = path.join(process.env.HOME, ".cache/ms-playwright/chromium-1148/chrome-linux/chrome");
fs.mkdirSync(SHOTS, { recursive: true });
const sleep = ms => new Promise(r => setTimeout(r, ms));

async function entrarTreino(page) {
  await page.goto(FILE, { timeout: 180000, waitUntil: "domcontentloaded" });
  await page.waitForSelector("#m-sinuca", { timeout: 120000 });
  await sleep(600);
  await page.evaluate(() => document.getElementById("m-sinuca").click());
  await page.waitForSelector("[data-pool='training']", { timeout: 90000, state: "attached" });
  await page.evaluate(() => document.querySelector("[data-pool='training']").click());
  await sleep(250);
  await page.evaluate(() => document.getElementById("pool-start").click());
  await page.waitForSelector("#pool-powerbar", { timeout: 90000, state: "attached" });
  await sleep(2000); // câmera de tacada assenta, mira aparece
  console.log("  treino aberto", new Date().toISOString());
}

(async () => {
  const browser = await chromium.launch({ executablePath: EXE, args: ["--no-sandbox", "--use-gl=swiftshader"] });
  const errors = [];
  const mk = async (viewport, isMobile) => {
    const ctx = await browser.newContext({
      viewport, isMobile, hasTouch: isMobile, deviceScaleFactor: 1,
      userAgent: isMobile
        ? "Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/130 Mobile Safari/537.36"
        : "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/130 Safari/537.36",
    });
    const page = await ctx.newPage();
    page.setDefaultTimeout(120000);
    await page.addInitScript(() => {
      try {
        localStorage.setItem("capotou_save_v3", JSON.stringify({
          version: 3, settings: { quality: "baixa", sound: false, music: false, vibrate: false },
        }));
      } catch (e) {}
    });
    page.on("pageerror", e => errors.push(String(e)));
    page.__ctx = ctx;
    return page;
  };

  // DESKTOP 1280x800: tacada (padrão) + lateral mesa-horizontal (standalone)
  if (parte !== "mobile") {
  const desk = await mk({ width: 1280, height: 800 }, false);
  await entrarTreino(desk);
  await desk.screenshot({ path: path.join(SHOTS, `${fase}-desktop-tacada.png`), timeout: 60000 });
  console.log("  desktop tacada ok", new Date().toISOString());
  await desk.evaluate(() => window.__capotou.world.setQuality("media"));
  await desk.evaluate(() => {
    const w = window.__capotou.world;
    w._poolOrbit = { yaw: -Math.PI / 2, pitch: 0.48 };
    w._poolZoom = 0.78;
    w.setPoolCameraMode("livre");
    w.poolAimCamera({ x: 180, y: 420 }, -Math.PI / 2);
    w.camPos.copy(w._poolCamGoal[0]); w.camTarget.copy(w._poolCamGoal[1]);
  });
  await sleep(14000);
  await desk.screenshot({ path: path.join(SHOTS, `${fase}-desktop.png`), timeout: 90000 });
  console.log("desktop ok", await desk.evaluate(() => ({
    drawCalls: window.__capotou.world.getDrawCalls(),
    felt: "#" + window.__capotou.world.poolFeltMat.color.getHexString(),
    feltRough: window.__capotou.world.poolFeltMat.roughness,
    cush: "#" + window.__capotou.world.poolCushMat.color.getHexString(),
    wood: "#" + window.__capotou.world.poolWoodMat.color.getHexString(),
    ballRough: [...window.__capotou.world.poolBalls.values()][0]?.mesh.material.roughness,
  })));
  // cosméticos continuam trocando (e volta ao padrão no fim)
  console.log("cosmeticos", await desk.evaluate(() => {
    const w = window.__capotou.world;
    const hex = m => "#" + m.color.getHexString();
    const out = {};
    for (const f of ["verde", "azul", "vinho"]) { w.setFelt(f); out["feltro-" + f] = hex(w.poolFeltMat); }
    for (const t of ["classica", "rustica", "noite"]) {
      w.setTableStyle(t);
      out["mesa-" + t] = { wood: hex(w.poolWoodMat), dark: hex(w.poolWoodDarkMat), cush: hex(w.poolCushMat) };
    }
    w.setFelt("verde"); w.setTableStyle("classica");
    out.restaurado = { felt: hex(w.poolFeltMat), cush: hex(w.poolCushMat), wood: hex(w.poolWoodMat) };
    return out;
  }));

  await desk.__ctx.close(); // libera CPU pro mobile (swiftshader)
  }
  // MOBILE 390x844: tacada (padrão) + superior mesa-vertical (standalone)
  if (parte !== "desktop") {
  const mob = await mk({ width: 390, height: 844 }, true);
  await entrarTreino(mob);
  await mob.screenshot({ path: path.join(SHOTS, `${fase}-mobile-tacada.png`), timeout: 60000 });
  console.log("  mobile tacada ok", new Date().toISOString());
  await mob.evaluate(() => window.__capotou.world.setQuality("media"));
  await mob.evaluate(() => {
    const w = window.__capotou.world;
    // livre elevada da ponta da branca: mesa na vertical inteira como
    // o mobile.png do standalone (a superior pura esconde o rack
    // atrás das cúpulas da luminária)
    w._poolOrbit = { yaw: 0, pitch: 0.85 };
    w._poolZoom = 0.8;
    w.setPoolCameraMode("livre");
    w.poolAimCamera({ x: 180, y: 420 }, -Math.PI / 2);
    w.camPos.copy(w._poolCamGoal[0]); w.camTarget.copy(w._poolCamGoal[1]);
  });
  await sleep(14000);
  await mob.screenshot({ path: path.join(SHOTS, `${fase}-mobile.png`), timeout: 90000 });
  console.log("mobile ok");
  await mob.__ctx.close();
  }

  await browser.close();
  if (errors.length) { console.log("ERROS DE PÁGINA:", errors); process.exit(1); }
  console.log(`capturas ${fase} em`, SHOTS);
})().catch(e => { console.error(e); process.exit(1); });
