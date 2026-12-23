"use strict";
/* Capturas antes/depois dos personagens: mesma câmera, luz de retrato,
   estado congelado e enquadramento para os 8 frequentadores.
   Uso: node testes/capturas-personagens.cjs antes|depois
   Saída: capturas-3d/personagens-<rotulo>/ + metricas.json */
const path = require("path");
const fs = require("fs");
const { chromium } = require(path.join(process.env.HOME, "workspace/shopping-empire/node_modules/playwright-core"));

const LABEL = process.argv[2] || "antes";
const FILE = process.env.CAPOTOU_FILE ? "file://" + process.env.CAPOTOU_FILE
  : "file://" + path.join(__dirname, "..", "capotou-3d.html");
const OUT = path.join(__dirname, "..", "capturas-3d", "personagens-" + LABEL);
const EXE = path.join(process.env.HOME, ".cache/ms-playwright/chromium-1148/chrome-linux/chrome");
fs.mkdirSync(OUT, { recursive: true });
const sleep = ms => new Promise(r => setTimeout(r, ms));
const ONLY = process.env.ONLY || "";
const ONLY_ID = process.env.ONLY_ID || "";
const ONLY_KIND = process.env.ONLY_KIND || "";
const SKIP_SHOTS = process.env.SKIP_SHOTS === "1";
const CENAS = ONLY.startsWith("cenas");
const IDS = ["ze-do-balcao", "dona-cida", "tonhao", "seu-nestor",
  "bia-do-acai", "rafa-moicano", "vovo-mirtes", "cabo-jorge"];

const SETUP = () => {
  const w = window.__capotou.world;
  w.clock.getDelta = () => 0.0001;
  w.time = 5;
  w._tickCharacters = () => {};
  w.setScenario("boteco");
  w.setCameraMode("lobby");
  w.seatPlayers([]);
  if (w.seatOpponent) w.seatOpponent(null);
  if (w.seatPoolOpponent) w.seatPoolOpponent(null);
  for (const g of [w.tableGroup, w.vinteumGroup, w.poolGroup, w.handGroup]) {
    if (g) g.visible = false;
  }
  document.getElementById("hud").style.display = "none";
  // Luz de retrato idêntica nos dois lados: chave quente, preenchimento
  // frio e recorte rosa do neon. THREE não é global no bundle; reutiliza
  // as classes das luzes já presentes na cena.
  const Spot = w.lampLight.constructor;
  const Point = w.counterLight.constructor;
  const key = new Spot(0xffd9a8, 18, 9, 0.62, 0.72, 1.55);
  key.position.set(-1.7, 3.0, 3.2);
  key.target.position.set(0, 1.25, 0);
  const fill = new Point(0x9fc4e8, 4.5, 7, 1.8);
  fill.position.set(2.2, 1.8, 2.7);
  const rim = new Point(0xff4fa3, 5.5, 7, 1.9);
  rim.position.set(-2.5, 2.3, -2.2);
  w.scene.add(key, key.target, fill, rim);
  window.__portraitLights = [key, fill, rim];
  window.__pin = (pos, tgt) => {
    w._cameraGoal = () => [w.camPos.clone().set(...pos), w.camTarget.clone().set(...tgt)];
    w.camPos.set(...pos); w.camTarget.set(...tgt);
    w.yaw = 0; w.pitch = 0;
  };
  window.__showCast = (ids, standing = true) => {
    for (const ch of window.__castChars || []) w._disposeCharacter(ch);
    window.__castChars = ids.map((id, i) => {
      const ch = w._buildCharacter(w._member(id), { standing });
      const grid = ids.length === 8 && window.innerWidth < 600;
      const spread = ids.length === 1 ? 0
        : grid ? ((i % 4) - 1.5) * 0.82 : (i - (ids.length - 1) / 2) * 0.78;
      ch.group.position.set(spread, 0,
        ids.length === 1 ? 0 : grid ? (i < 4 ? -0.85 : 0.15) : -0.25);
      ch.group.rotation.y = ids.length === 1 ? 0.08 : (i - (ids.length - 1) / 2) * -0.035;
      ch.head.rotation.set(-0.03, ids.length === 1 ? -0.05 : 0, 0);
      ch.upper.rotation.x = ch.member && ch.member.id === "vovo-mirtes" ? 0.08 : 0;
      w.scene.add(ch.group);
      return ch;
    });
    return window.__castChars.map(ch => ch.member.id);
  };
  window.__sceneStats = () => {
    let meshes = 0, triangles = 0;
    const chars = window.__castChars || [];
    for (const ch of chars) ch.group.traverse(o => {
      if (!o.isMesh || !o.visible) return;
      let p = o;
      while (p && p !== ch.group) { if (!p.visible) return; p = p.parent; }
      meshes++;
      const g = o.geometry;
      const count = g.index ? g.index.count : g.attributes.position.count;
      const instances = o.isInstancedMesh ? o.count : 1;
      triangles += (count / 3) * instances;
    });
    return { personagens: chars.length, meshes, triangulos: Math.round(triangles) };
  };
};

async function metrics(page) {
  const out = {};
  for (const tier of ["baixa", "media", "alta"]) {
    await page.evaluate((t) => {
      const w = window.__capotou.world;
      for (const g of [w.tableGroup, w.vinteumGroup, w.poolGroup]) if (g) g.visible = true;
      w.setScenario("boteco");
      w.setCameraMode("mesa");
      w.seatPlayers(["ze-do-balcao", "dona-cida", "tonhao", "bia-do-acai", "rafa-moicano"]);
      w.setQuality(t);
      window.__pin([0, 2.05, 4.18], [0, 0.92, 0.45]);
    }, tier);
    await sleep(1300);
    out["mesa-" + tier] = await page.evaluate(() => {
      const w = window.__capotou.world;
      window.__castChars = w.players;
      return {
        drawCalls: w.getDrawCalls(),
        triangulosCena: w.renderer.info.render.triangles,
        personagens: window.__sceneStats(),
        pixelRatio: w.renderer.getPixelRatio(),
        pos: w.postStats ? w.postStats() : null,
      };
    });
    await page.evaluate((t) => {
      const w = window.__capotou.world;
      w.setCameraMode("sinuca");
      w.seatPoolOpponent("seu-nestor");
      w.setQuality(t);
      window.__pin([4.9, 1.62, 1.85], [4.9, 0.84, -0.55]);
    }, tier);
    await sleep(1300);
    out["sinuca-" + tier] = await page.evaluate(() => {
      const w = window.__capotou.world;
      window.__castChars = [w.poolOpponent];
      return {
        drawCalls: w.getDrawCalls(),
        triangulosCena: w.renderer.info.render.triangles,
        personagens: window.__sceneStats(),
        pixelRatio: w.renderer.getPixelRatio(),
        pos: w.postStats ? w.postStats() : null,
      };
    });
  }
  return out;
}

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
        version: 3,
        settings: { quality, sound: false, music: false, vibrate: false },
      }));
    } catch (e) {}
  }, mobile ? "media" : "alta");
  await page.goto(FILE, { timeout: 180000, waitUntil: "domcontentloaded" });
  await page.waitForSelector("#m-capote", { timeout: 120000 });
  await sleep(1500);
  await page.evaluate(SETUP);
  const shot = async (name) => {
    await sleep(750);
    await page.screenshot({ path: path.join(OUT, `${kind}-${name}.png`), timeout: 180000 });
  };
  for (const id of (SKIP_SHOTS || CENAS ? [] : ONLY_ID ? [ONLY_ID] : (ONLY && ONLY !== "elenco" ? [] : IDS))) {
    await page.evaluate((castId) => {
      window.__showCast([castId], true);
      window.__pin([0.18, 1.78, 1.18], [0, 1.66, 0]);
    }, id);
    await shot(`${id}-rosto`);
    await page.evaluate(() => window.__pin([0.55, 1.32, 3.55], [0, 1.02, 0]));
    await shot(`${id}-corpo`);
  }
  if (ONLY_ID) { await ctx.close(); return { metrics: {}, errors }; }
  if (SKIP_SHOTS) {
    const m = await metrics(page);
    await ctx.close();
    return { metrics: m, errors };
  }
  if (!CENAS) await page.evaluate(({ ids, mobile }) => {
    window.__showCast(ids, true);
    window.__pin([0, 1.55, mobile ? 5.6 : 5.4], [0, 1.08, -0.25]);
  }, { ids: IDS, mobile });
  if (!CENAS) await shot("elenco");
  if (ONLY === "elenco") { await ctx.close(); return { metrics: {}, errors }; }
  // Cenas reais de jogo, sem luz de retrato extra.
  await page.evaluate(() => {
    const w = window.__capotou.world;
    for (const l of window.__portraitLights) l.visible = false;
    for (const ch of window.__castChars || []) w._disposeCharacter(ch);
    window.__castChars = [];
    for (const g of [w.tableGroup, w.vinteumGroup, w.poolGroup]) if (g) g.visible = true;
    document.getElementById("hud").style.display = "none";
    w.setCameraMode("mesa");
    w.seatPlayers(["ze-do-balcao", "dona-cida", "tonhao", "bia-do-acai", "rafa-moicano"]);
    const mk = (rank, suit) => ({ id: `${rank}-${suit}`, rank, suit });
    w.dealHand([mk("3", "paus"), mk("A", "copas"), mk("7", "ouros"), mk("K", "espadas"), mk("Q", "copas")]);
    for (const h of w.hand) h.dealK = 1;
    w._layoutHand();
    window.__pin([0, 2.05, 4.18], [0, 0.92, 0.45]);
  });
  await shot("mesa-cartas");
  await page.evaluate(() => {
    const w = window.__capotou.world;
    w.setCameraMode("sinuca");
    w.seatPoolOpponent("seu-nestor");
    window.__pin([6.25, 1.72, 1.55], [5.55, 1.05, -0.75]);
  });
  await shot("sinuca-nestor");
  if (CENAS) { await ctx.close(); return { metrics: {}, errors }; }
  const m = await metrics(page);
  await ctx.close();
  return { metrics: m, errors };
}

(async () => {
  const browser = await chromium.launch({
    executablePath: EXE,
    args: ["--no-sandbox", "--use-gl=swiftshader"],
  });
  const mobile = (ONLY.endsWith("desktop") || ONLY_KIND === "desktop") ? { metrics: {}, errors: [] } : await run(browser, "mobile");
  const desktop = (ONLY.endsWith("mobile") || ONLY_KIND === "mobile") ? { metrics: {}, errors: [] } : await run(browser, "desktop");
  if ((ONLY || ONLY_ID) && !SKIP_SHOTS) { await browser.close(); console.log("ONLY ok:", ONLY || ONLY_ID); return; }
  const result = {
    label: LABEL,
    mobile: mobile.metrics,
    desktop: desktop.metrics,
    errors: [...mobile.errors, ...desktop.errors],
  };
  fs.writeFileSync(path.join(OUT, "metricas.json"), JSON.stringify(result, null, 2));
  console.log(JSON.stringify(result, null, 2));
  await browser.close();
  process.exit(result.errors.length ? 1 : 0);
})().catch(e => { console.error("ERRO FATAL", e); process.exit(2); });
