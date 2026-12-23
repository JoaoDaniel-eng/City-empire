// controles.js — controles de tacada v1.9.0 (lógica pura, testável).
//
// PC (pedido do Daniel): segurar Ctrl TRAVA a mira; segurando, arrastar o
// mouse pra trás recua o taco e avançar pra frente taca — a VELOCIDADE do
// avanço no trecho final decide a força. Soltar o Ctrl antes do contato,
// apertar Esc ou avançar devagar demais (abaixo da velocidade mínima)
// CANCELA sem tacar: avanço lento não vira tacada acidental, volta pra
// preparação. Recuar e parar (sem mexer) também devolve o taco.
//
// Celular (estilo 8 Ball Pool): arrastar o dedo gira a mira com ajuste
// fino nos arrastos lentos/curtos; a barra vertical lateral carrega a
// força ao puxar pra baixo (taco recua junto) e soltar taca. Voltar o
// dedo ao topo (abaixo do mínimo) antes de soltar cancela; toque curto
// acidental não taca.
//
// A força resultante é a MESMA faixa de potência existente (0,02..1,00,
// ver cueSpeed em sinuca.js): toque extremamente suave na ponta baixa,
// quebra (1,00) na ponta alta. A física só começa no contato visual do
// taco com a branca (quem garante é o world.poolCueShoot).

export const SHOT_CONTROL = {
  minPower: 0.02,        // toque extremamente suave (mínimo do slider atual)
  // PC: velocidade do avanço do mouse (px/s) -> força
  mouseMinVel: 70,       // abaixo disso o avanço NÃO taca (cancela)
  mouseVelScale: 850,    // escala da curva exponencial (calibrável)
  mouseCurve: 1.12,      // expoente da curva (calibrável)
  mouseBreakVel: 3000,   // px/s que garante força máxima (quebra)
  backswingPx: 260,      // arrasto pra trás que recua o taco ao máximo
  minBackswingPx: 18,    // recuo mínimo pra um avanço poder tacar
  idleResetMs: 2200,     // recuou e parou: taco volta à preparação
  // Celular: barra lateral
  barTravelPx: 260,      // puxada (px) que carrega 100% (sensibilidade escala)
  barMinFrac: 0.045,     // abaixo disso soltar cancela (toque acidental)
  barCurve: 1.12,        // expoente posição->força (calibrável)
  maxCuePull: 0.24,      // recuo visual máximo do taco (metros da cena)
  baseCueGap: 0.03,      // distância ponta-branca na preparação (metros)
};

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

/**
 * Força a partir da velocidade do avanço do mouse (px/s).
 * Retorna 0 abaixo da velocidade mínima (avanço lento = cancelamento,
 * nunca tacada acidental). Curva exponencial saturante: lento = toque
 * suave, rápido = forte, >= mouseBreakVel (× sensibilidade) = 1,00.
 */
export function mouseVelocityToPower(velPxPerSec, sens = 1) {
  const v = Math.max(0, velPxPerSec || 0) * clamp(sens || 1, 0.3, 2.5);
  const C = SHOT_CONTROL;
  if (v < C.mouseMinVel) return 0;
  if (v >= C.mouseBreakVel) return 1;
  const t = 1 - Math.exp(-(v - C.mouseMinVel) / C.mouseVelScale);
  return clamp(C.minPower + (1 - C.minPower) * Math.pow(t, C.mouseCurve),
    C.minPower, 1);
}

/** Força a partir da fração puxada da barra (0..1). 0 abaixo do mínimo. */
export function barPullToPower(frac) {
  const f = clamp(frac || 0, 0, 1);
  if (f < SHOT_CONTROL.barMinFrac) return 0;
  return clamp(SHOT_CONTROL.minPower +
    (1 - SHOT_CONTROL.minPower) * Math.pow(f, SHOT_CONTROL.barCurve),
    SHOT_CONTROL.minPower, 1);
}

/** Recuo visual do taco (metros) pra uma fração 0..1 de recuo. */
export function cuePullGap(frac) {
  return SHOT_CONTROL.baseCueGap +
    clamp(frac || 0, 0, 1) * SHOT_CONTROL.maxCuePull;
}

/**
 * Ajuste fino da mira no arrasto: arrasto lento/curto gira bem menos por
 * pixel (precisão), arrasto rápido gira quase como antes. dx em px,
 * dtMs = tempo desde o último movimento. Retorna delta de ângulo (rad).
 */
export function fineAimDelta(dx, dtMs, sens = 1) {
  const speed = Math.abs(dx || 0) / Math.max(1, dtMs || 16); // px/ms
  const factor = clamp(0.32 + speed * 0.55, 0.32, 1.1);
  return (dx || 0) * 0.0035 * clamp(sens || 1, 0.3, 2.5) * factor;
}

/**
 * Delta de um movimento do mouse no arrasto (v1.10.1, pedido do Daniel:
 * "queria q n tivesse ponteiro, se eu arrastar o mouse por uma distancia
 * longa, ele continuaria rodando a camera").
 *
 * Com Pointer Lock ativo o cursor some e clientX/clientY ficam parados
 * (não batem na borda da tela): o delta vem de movementX/movementY
 * relativos, que acumulam sem limite — arrasto longo gira 360°+ sem
 * travar. Sem lock (navegador negou/iframe sem permissão) cai no
 * comportamento antigo: diferença de clientX/clientY desde o último
 * evento. A sensibilidade aplicada depois é a mesma nos dois caminhos.
 */
export function dragDelta(e, prev, locked) {
  if (locked) return { dx: e.movementX || 0, dy: e.movementY || 0 };
  return {
    dx: (e.clientX || 0) - (prev ? prev.x : 0),
    dy: (e.clientY || 0) - (prev ? prev.y : 0),
  };
}

/**
 * Máquina do gesto Ctrl+mouse. offsetPx > 0 = mouse puxado pra trás
 * (recuo), 0 = posição de contato. Alimente com move(offsetPx, tMs);
 * eventos retornados: {type:'pull'|'forward'|'contact'|'cancel-slow'}.
 * A velocidade final é medida no trecho final do avanço (janela de
 * ~110 ms antes do contato), não na média do gesto inteiro.
 */
export function createMouseStroke(sens = 1) {
  const C = SHOT_CONTROL;
  let samples = [];        // {t, offset} recentes
  let maxOffset = 0;       // maior recuo deste gesto
  let lastMoveAt = 0;
  let done = false;
  const velocityAt = (tNow, offsetNow) => {
    // Velocidade do trecho final: maior média em janelas de 50–160 ms
    // terminando agora (pausa no recuo não dilui o avanço; desacelerar
    // antes do contato suaviza, porque as janelas longas pesam).
    let best = 0, found = false;
    for (const s of samples) {
      const dt = tNow - s.t;
      if (dt >= 50 && dt <= 160 && s.offset > offsetNow) {
        found = true;
        best = Math.max(best, (s.offset - offsetNow) / (dt / 1000));
      }
    }
    if (found) return best;
    // gesto rápido demais pra janela: usa o último intervalo
    const prev = samples[samples.length - 1];
    if (!prev || tNow - prev.t < 1) return 0;
    return Math.max(0, (prev.offset - offsetNow) / ((tNow - prev.t) / 1000));
  };
  return {
    get maxOffset() { return maxOffset; },
    get done() { return done; },
    /** Fração de recuo 0..1 pra posicionar o taco. */
    pullFrac(offsetPx) { return clamp(offsetPx / C.backswingPx, 0, 1); },
    /** Parado com o taco recuado tempo demais: volta à preparação. */
    idleExpired(tMs, offsetPx) {
      return !done && offsetPx > 24 && lastMoveAt > 0 &&
        tMs - lastMoveAt >= C.idleResetMs;
    },
    move(offsetPx, tMs) {
      if (done) return { type: 'done' };
      const prev = samples[samples.length - 1];
      const advancing = prev ? offsetPx < prev.offset - 0.5 : false;
      maxOffset = Math.max(maxOffset, offsetPx);
      lastMoveAt = tMs;
      const vel = advancing || offsetPx <= 0 ? velocityAt(tMs, offsetPx) : 0;
      samples.push({ t: tMs, offset: offsetPx });
      samples = samples.filter(s => tMs - s.t <= 220);
      if (offsetPx <= 0 && maxOffset >= C.minBackswingPx) {
        done = true;
        const power = mouseVelocityToPower(vel, sens);
        // Avanço sem velocidade mínima: CANCELA (documentado) — não taca.
        if (power <= 0) return { type: 'cancel-slow', velocity: vel, power: 0 };
        return { type: 'contact', velocity: vel, power };
      }
      return {
        type: advancing ? 'forward' : 'pull',
        velocity: vel,
        livePower: advancing ? mouseVelocityToPower(vel, sens) : 0,
        pullFrac: this.pullFrac(offsetPx),
      };
    },
  };
}

/**
 * Máquina da barra lateral (celular). pull(dyPx) com dy = quanto o dedo
 * desceu desde o toque; release() decide tacar ou cancelar.
 */
export function createBarStroke(sens = 1) {
  const C = SHOT_CONTROL;
  const travel = C.barTravelPx / clamp(sens || 1, 0.3, 2.5);
  let frac = 0, maxFrac = 0, buzzedMax = false;
  return {
    get frac() { return frac; },
    get maxFrac() { return maxFrac; },
    pull(dyPx) {
      frac = clamp((dyPx || 0) / travel, 0, 1);
      maxFrac = Math.max(maxFrac, frac);
      const hitMax = frac >= 0.999 && !buzzedMax;
      if (hitMax) buzzedMax = true;
      return { frac, power: barPullToPower(frac), hitMax };
    },
    release() {
      const power = barPullToPower(frac);
      // Abaixo do mínimo (voltou ao topo / toque acidental): cancela.
      return power > 0
        ? { type: 'shoot', frac, power }
        : { type: 'cancel', frac, power: 0 };
    },
  };
}
