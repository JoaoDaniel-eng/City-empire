"use strict";
/* Capturas antes/depois do ambiente CC0: mesma câmera/estado.
   Uso: node testes/capturas-ambiente.cjs antes|depois
   CAPOTOU_FILE=/tmp/... aponta pra build anterior. */
const path = require("path");
const fs = require("fs");
const { chromium } = require(path.join(process.env.HOME, "workspace/shopping-empire/node_modules/playwright-core"));

const LABEL = process.argv[2] || "antes";
const FILE = process.env.CAPOTOU_FILE ? "file://" + process.env.CAPOTOU_FILE
  : "file://" + path.join(__dirname, "..", "capotou-3d.html");
const OUT = path.join(__dirname, "..", "capturas-3d", "ambiente-" + LABEL);
const EXE = path.join(process.env.HOME, ".cache/ms-playwright/chromium-1148/chrome-linux/chrome");
fs.mkdirSync(OUT, { recursive: true });
const sleep = ms => new Promise(r => setTimeout(r, ms));

async function run(browser, kind) {
  const mobile = kind === "mobile";
  const ctx = await browser.newContext(mobile ? {
    viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true,
    deviceScaleFactor: 2,
    userAgent: "Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/130 Mobile Safari/537.36",
  } : { viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", e => errors.push(kind + ": " + String(e)));
  await page.addInitScript((quality) => {
    try {
      localStorage.setItem("capotou_save_v3", JSON.stringify({
        version: 3, settings: { quality, sound: false, music: false, vibrate: false },
      }));
    } catch (e) {}
  }, mobile ? "media" : "alta");
  await page.goto(FILE);
  await page.waitForSelector("#m-capote", { timeout: 120000 });
  // espera o salão CC0 carregar (na build antiga não existe: segue)
  const cc0ok = await page.waitForFunction(
    () => !window.__capotou?.world?.cc0Promise || window.__capotou.world.cc0Ready,
    null, { timeout: 240000 }).then(() => true).catch(() => false);
  console.log(kind, 'cc0 pronto:', cc0ok,
    await page.evaluate(() => window.__capotou?.world?.cc0Ready ?? null));
  await sleep(1200);
  await page.evaluate(() => {
    const w = window.__capotou.world;
    w.clock.getDelta = () => 0.0001;
    w.time = 5;
    w._tickCharacters = () => {};
    window.__pin = (pos, tgt) => {
      w._cameraGoal = () => [w.camPos.clone().set(...pos), w.camTarget.clone().set(...tgt)];
      w.camPos.set(...pos); w.camTarget.set(...tgt);
      w.yaw = 0; w.pitch = 0;
    };
  });
  const shot = async (name) => {
    await sleep(750);
    await page.screenshot({ path: path.join(OUT, `${kind}-${name}.png`), timeout: 180000 });
  };
  // lobby amplo: salão inteiro da entrada
  await page.evaluate(() => {
    const w = window.__capotou.world;
    document.getElementById("hud").style.display = "none";
    w.setScenario("boteco");
    w.setCameraMode("lobby");
    w.seatPlayers(["ze-do-balcao", "dona-cida", "tonhao"]);
    window.__pin([0, 2.3, 6.1], [0.4, 1.0, -2.5]);
  });
  await shot("lobby");
  // canto da sinuca: mesa jogável + suporte/placar/dardos
  await page.evaluate(() => {
    const w = window.__capotou.world;
    w.setCameraMode("sinuca");
    w.seatPoolOpponent("seu-nestor");
    window.__pin([2.2, 2.0, 3.4], [5.4, 0.85, -1.2]);
  });
  await shot("sinuca-ambiente");
  // mesa de cartas
  await page.evaluate(() => {
    const w = window.__capotou.world;
    w.setCameraMode("mesa");
    w.seatPlayers(["ze-do-balcao", "dona-cida", "tonhao", "bia-do-acai", "rafa-moicano"]);
    window.__pin([0, 2.05, 4.18], [0, 0.92, 0.45]);
  });
  await shot("mesa-cartas");
  const metrics = {};
  for (const tier of ["baixa", "media", "alta"]) {
    await page.evaluate((t) => {
      const w = window.__capotou.world;
      w.setCameraMode("lobby");
      w.setQuality(t);
      window.__pin([0, 2.3, 6.1], [0.4, 1.0, -2.5]);
    }, tier);
    await sleep(1300);
    metrics["lobby-" + tier] = await page.evaluate(() => {
      const w = window.__capotou.world;
      let cc0Meshes = 0, cc0Tris = 0;
      if (w.cc0Group) w.cc0Group.traverse(o => {
        if (!o.isMesh || !o.visible) return;
        let p = o;
        while (p && p !== w.cc0Group) { if (!p.visible) return; p = p.parent; }
        cc0Meshes++;
        const g = o.geometry;
        cc0Tris += (g.index ? g.index.count : g.attributes.position.count) / 3;
      });
      return {
        drawCalls: w.getDrawCalls(),
        triangulosCena: w.renderer.info.render.triangles,
        cc0: { meshes: cc0Meshes, triangulos: Math.round(cc0Tris), pronto: !!w.cc0Ready },
      };
    });
  }
  await ctx.close();
  return { metrics, errors };
}

(async () => {
  const browser = await chromium.launch({
    executablePath: EXE, args: ["--no-sandbox", "--use-gl=swiftshader"],
  });
  const mobile = await run(browser, "mobile");
  const desktop = await run(browser, "desktop");
  const result = {
    label: LABEL, mobile: mobile.metrics, desktop: desktop.metrics,
    errors: [...mobile.errors, ...desktop.errors],
  };
  fs.writeFileSync(path.join(OUT, "metricas.json"), JSON.stringify(result, null, 2));
  console.log(JSON.stringify(result, null, 2));
  await browser.close();
  process.exit(result.errors.length ? 1 : 0);
})().catch(e => { console.error("ERRO FATAL", e); process.exit(2); });
