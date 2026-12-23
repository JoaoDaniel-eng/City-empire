"use strict";
/* Capturas antes/depois do pacote gráfico: MESMA cena, câmera e estado
   congelados (relógio do mundo parado, personagens sem idle, câmera fixada
   por _cameraGoal). Uso: node testes/capturas-graficos.cjs antes|depois
   Saída: capturas-3d/graficos-<rotulo>/ + métricas JSON no stdout. */
const path = require("path");
const fs = require("fs");
const { chromium } = require(path.join(process.env.HOME, "workspace/shopping-empire/node_modules/playwright-core"));

const LABEL = process.argv[2] || "antes";
const FILE = process.env.CAPOTOU_FILE ? "file://" + process.env.CAPOTOU_FILE
  : "file://" + path.join(__dirname, "..", "capotou-3d.html");
const ONLY = process.env.ONLY || "";
const SCENE_FILTER = (process.env.SCENES || "").split(",").filter(Boolean);
const OUT = path.join(__dirname, "..", "capturas-3d", "graficos-" + LABEL);
const EXE = path.join(process.env.HOME, ".cache/ms-playwright/chromium-1148/chrome-linux/chrome");
fs.mkdirSync(OUT, { recursive: true });
const sleep = ms => new Promise(r => setTimeout(r, ms));

const SETUP = () => {
  const w = window.__capotou.world;
  // congela o tempo do mundo: sem idle, sem ventilador/neon variando
  w.clock.getDelta = () => 0.0001;
  w.time = 5;
  w._tickCharacters = () => {};
  window.__pin = (pos, tgt) => {
    w._cameraGoal = () => [w.camPos.clone().set(...pos), w.camTarget.clone().set(...tgt)];
    w.camPos.set(...pos); w.camTarget.set(...tgt);
    w.yaw = 0; w.pitch = 0;
  };
  window.__hud = (show) => { document.getElementById("hud").style.display = show ? "" : "none"; };
  window.__rack = () => {
    const balls = [{ id: 0, x: 180, y: 460.8 }];
    const order = [1, 9, 2, 10, 8, 3, 11, 4, 12, 5, 13, 6, 14, 15, 7];
    let k = 0;
    for (let row = 0; row < 5; row++)
      for (let i = 0; i <= row; i++)
        balls.push({ id: order[k++], x: 180 + (i - row / 2) * 16, y: 192 - row * 13.856 });
    return balls;
  };
  window.__aim = () => {
    w.poolSetup(window.__rack());
    w.seatPoolOpponent("seu-nestor");
    const guide = {
      end: { x: 180, y: 208 }, ghost: { x: 180, y: 208 },
      contactPoint: { x: 180, y: 200 }, targetPos: { x: 180, y: 192 },
      targetArrowEnd: { x: 180, y: 108 }, endType: "ball",
    };
    w.poolAim({ x: 180, y: 460.8 }, -Math.PI / 2, null, 0.55, { a: 0, b: 0.3 }, null, guide);
  };
};

async function scenes(page, prefix) {
  const shot = async (name) => { if (SCENE_FILTER.length && !SCENE_FILTER.includes(name)) return; await sleep(900); await page.screenshot({ path: path.join(OUT, `${prefix}-${name}.png`), timeout: 180000 }); };
  // 1 lobby com interface
  await page.evaluate(() => {
    const w = window.__capotou.world;
    w.setScenario("boteco"); w.setCameraMode("lobby");
    w.seatPlayers(["dona-cida", "tonhao", "bia-do-acai"]);
    window.__hud(true); window.__pin([3.1, 2.05, 4.9], [-0.4, 1.05, -0.6]);
  });
  await shot("lobby");
  // 2 ambiente (balcão/neon/geladeira)
  await page.evaluate(() => {
    window.__hud(false); window.__pin([-4.9, 2.35, 3.4], [-1.6, 1.35, -5.2]);
  });
  await shot("ambiente");
  // 3 mesa de cartas com mão
  await page.evaluate(() => {
    const w = window.__capotou.world;
    w.setCameraMode("mesa");
    const mk = (rank, suit) => ({ id: `${rank}-${suit}`, rank, suit });
    w.dealHand([mk("3", "paus"), mk("A", "copas"), mk("7", "ouros"), mk("K", "espadas"), mk("Q", "copas")]);
    for (const h of w.hand) h.dealK = 1;
    w._layoutHand();
    w.setDoses(0, 2); w.setDoses(1, 1);
    window.__pin([0, 2.05, 4.18], [0, 0.92, 0.45]);
  });
  await shot("mesa-cartas");
  // 4 sinuca mirando (câmera de tacada aproximada, mesma nos dois lados)
  await page.evaluate(() => {
    const w = window.__capotou.world;
    w.setCameraMode("sinuca"); window.__aim();
    window.__pin([4.9, 1.62, 1.85], [4.9, 0.84, -0.55]);
  });
  await shot("sinuca-mira");
  // 5 close mesa/bolas
  await page.evaluate(() => {
    const w = window.__capotou.world;
    w.poolHideAim();
    window.__pin([5.62, 1.32, 0.42], [4.88, 0.86, -0.42]);
  });
  await shot("close-bolas");
  // 6 praia e 7 festa junina
  await page.evaluate(() => {
    const w = window.__capotou.world;
    w.setScenario("praia"); w.setCameraMode("mesa");
    window.__pin([3.4, 2.1, 4.9], [0, 1.0, 0.4]);
  });
  await shot("praia");
  await page.evaluate(() => {
    const w = window.__capotou.world;
    w.setScenario("festa");
    window.__pin([3.4, 2.1, 4.9], [-0.6, 1.2, -1.2]);
  });
  await shot("festa");
  await page.evaluate(() => window.__capotou.world.setScenario("boteco"));
}

async function metrics(page) {
  if (process.env.SKIP_METRICS) return null;
  const out = {};
  for (const tier of ["baixa", "media", "alta"]) {
    await page.evaluate((t) => {
      const w = window.__capotou.world;
      w.setScenario("boteco"); w.setCameraMode("sinuca"); window.__aim();
      w.setQuality(t);
      window.__pin([4.9, 1.62, 1.85], [4.9, 0.84, -0.55]);
    }, tier);
    await sleep(1500);
    out[tier] = await page.evaluate(async () => {
      const w = window.__capotou.world;
      const deltas = [];
      await new Promise((resolve) => {
        let last = performance.now(), n = 0;
        const tick = (now) => {
          deltas.push(now - last); last = now;
          if (++n >= 14) resolve(); else requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
      });
      deltas.sort((a, b) => a - b);
      const info = w.renderer.info;
      return {
        drawCalls: w.getDrawCalls(),
        triangles: info.render.triangles,
        programas: info.programs ? info.programs.length : null,
        geometrias: info.memory.geometries,
        texturas: info.memory.textures,
        frameMedianoMs: Math.round(deltas[Math.floor(deltas.length / 2)] * 10) / 10,
        pixelRatio: w.renderer.getPixelRatio(),
        pos: w.postStats ? w.postStats() : null,
      };
    });
  }
  return out;
}

(async () => {
  const browser = await chromium.launch({ executablePath: EXE, args: ["--no-sandbox", "--use-gl=swiftshader"] });
  const errors = [];
  let mMobile = null, mDesktop = null;
  if (ONLY !== "desktop") {
  // MOBILE 390x844 qualidade Média (alvo A55)
  const ctx = await browser.newContext({
    viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2,
    userAgent: "Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/130 Mobile Safari/537.36",
  });
  const page = await ctx.newPage();
  await page.addInitScript(() => {
    try { localStorage.setItem("capotou_save_v3", JSON.stringify({ version: 3, settings: { quality: "media", sound: false, music: false, vibrate: false } })); } catch (e) {}
  });
  page.on("pageerror", e => errors.push("mobile: " + String(e)));
  await page.goto(FILE);
  await page.waitForSelector("#m-capote", { timeout: 120000 });
  await sleep(1500);
  await page.evaluate(SETUP);
  await scenes(page, "mobile");
  mMobile = await metrics(page);
  }
  if (ONLY !== "mobile") {
  // DESKTOP 1280x800 qualidade Alta (PC do Daniel)
  const ctx2 = await browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 });
  const page2 = await ctx2.newPage();
  await page2.addInitScript(() => {
    try { localStorage.setItem("capotou_save_v3", JSON.stringify({ version: 3, settings: { quality: "alta", sound: false, music: false, vibrate: false } })); } catch (e) {}
  });
  page2.on("pageerror", e => errors.push("desktop: " + String(e)));
  await page2.goto(FILE);
  await page2.waitForSelector("#m-capote", { timeout: 120000 });
  await sleep(1500);
  await page2.evaluate(SETUP);
  await scenes(page2, "desktop");
  mDesktop = await metrics(page2);
  }
  console.log(JSON.stringify({ label: LABEL, mobile: mMobile, desktop: mDesktop, errors }, null, 2));
  fs.writeFileSync(path.join(OUT, "metricas.json"),
    JSON.stringify({ label: LABEL, mobile: mMobile, desktop: mDesktop, errors }, null, 2));
  await browser.close();
  process.exit(errors.length ? 1 : 0);
})().catch(e => { console.error("ERRO FATAL", e); process.exit(2); });
