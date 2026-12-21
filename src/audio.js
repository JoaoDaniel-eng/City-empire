// Áudio 100% sintetizado (WebAudio), sem arquivos externos.
// - Dois barramentos com volume próprio: efeitos (fx) e ambiente (amb),
//   somados num limiter (compressor) pra nunca estourar.
// - Posicionamento espacial (StereoPanner; PannerNode quando disponível)
//   nos sons da sinuca, intensidade pela força real da colisão e variação
//   aleatória de altura pra não repetir mecanicamente.
// - Ambiente de boteco sintetizado: murmúrio de conversas (ruído filtrado
//   com modulação lenta), copos ocasionais, zumbido do ventilador e a
//   progressão dedilhada tipo chorinho. Respeita os ajustes de som.
let ctx = null, master = null, fxGain = null, ambGain = null;
let musicTimer = null, chordStep = 0, ambNodes = null, ambTimer = null;
let rollNode = null;
let soundOn = true, musicOn = true, volFx = 0.9, volAmb = 0.6;

function ensure() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume().catch(() => {}); return ctx; }
  try {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -14;
    limiter.knee.value = 24;
    limiter.ratio.value = 12;
    limiter.attack.value = 0.003;
    limiter.release.value = 0.18;
    limiter.connect(ctx.destination);
    master = ctx.createGain(); master.gain.value = 0.9; master.connect(limiter);
    fxGain = ctx.createGain(); fxGain.gain.value = volFx; fxGain.connect(master);
    ambGain = ctx.createGain(); ambGain.gain.value = volAmb * 0.5; ambGain.connect(master);
  } catch (e) { ctx = null; }
  return ctx;
}

export function setAudioPrefs({ sound, music, volFx: vFx, volAmb: vAmb } = {}) {
  if (sound !== undefined) soundOn = sound !== false;
  if (music !== undefined) musicOn = music !== false;
  if (typeof vFx === 'number') volFx = Math.max(0, Math.min(1, vFx));
  if (typeof vAmb === 'number') volAmb = Math.max(0, Math.min(1, vAmb));
  if (ctx) {
    if (fxGain) fxGain.gain.setTargetAtTime(volFx, ctx.currentTime, 0.05);
    if (ambGain) ambGain.gain.setTargetAtTime(volAmb * 0.5, ctx.currentTime, 0.05);
  }
  if (!musicOn) { stopMusic(); stopAmbience(); }
  else if (ctx) { startMusic(); startAmbience(); }
}
export function unlockAudio() {
  ensure();
  if (musicOn) { startMusic(); startAmbience(); }
}

// Saída espacial: pan -1..1 (esquerda/direita na mesa).
function spatial(pan = 0) {
  if (!ctx) return fxGain;
  const p = Math.max(-0.85, Math.min(0.85, pan || 0));
  try {
    if (ctx.createStereoPanner) {
      const node = ctx.createStereoPanner();
      node.pan.value = p;
      node.connect(fxGain);
      return node;
    }
  } catch (e) { /* fallback: direto no barramento */ }
  return fxGain;
}
const vary = (f, amt = 0.06) => f * (1 + (Math.random() * 2 - 1) * amt);

function tone(freq, dur = 0.15, type = 'sine', vol = 0.5, when = 0, dest = null, slideTo = null) {
  if (!ensure()) return;
  const t = ctx.currentTime + when;
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t);
  if (slideTo) o.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), t + dur);
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(vol, t + 0.012);
  g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  o.connect(g); g.connect(dest || fxGain);
  o.start(t); o.stop(t + dur + 0.05);
}
function noise(dur = 0.1, vol = 0.3, freq = 1200, when = 0, dest = null, type = 'bandpass') {
  if (!ensure()) return;
  const t = ctx.currentTime + when;
  const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ctx.createBufferSource(); src.buffer = buf;
  const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = 0.8;
  const g = ctx.createGain(); g.gain.value = vol;
  src.connect(f); f.connect(g); g.connect(dest || fxGain); src.start(t);
}

export const sfx = {
  click() { if (soundOn) tone(vary(660, 0.03), 0.07, 'triangle', 0.25); },
  card() { if (soundOn) noise(0.09, 0.35, vary(2200)); },
  deal() { if (soundOn) { noise(0.08, 0.3, 2000); noise(0.08, 0.25, 1800, 0.09); } },
  chip() { if (soundOn) { tone(1560, 0.08, 'square', 0.12); tone(2090, 0.1, 'square', 0.1, 0.05); } },
  dose() { if (soundOn) { tone(300, 0.25, 'sine', 0.4, 0, null, 140); noise(0.15, 0.15, 900, 0.05); } },
  capotou() { if (soundOn) { tone(392, 0.3, 'triangle', 0.4); tone(330, 0.3, 'triangle', 0.4, 0.22); tone(262, 0.55, 'triangle', 0.45, 0.44); } },
  win() { if (soundOn) [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.22, 'triangle', 0.35, i * 0.11)); },
  lose() { if (soundOn) [440, 392, 330].forEach((f, i) => tone(f, 0.25, 'triangle', 0.3, i * 0.14)); },
  truco() { if (soundOn) { tone(196, 0.35, 'sawtooth', 0.22); tone(294, 0.35, 'sawtooth', 0.18, 0.03); } },
  emote() { if (soundOn) tone(880, 0.12, 'sine', 0.25, 0, null, 1320); },
  // --- sinuca (intensidade e posição reais) ---
  cue(pan = 0) { if (soundOn) noise(0.045, 0.55, vary(3200), 0, spatial(pan)); },
  ballHit(v = 0.3, pan = 0) {
    if (!soundOn) return;
    const vol = Math.min(0.6, Math.max(0.03, v));
    tone(vary(1750, 0.09), 0.055, 'sine', vol, 0, spatial(pan));
    noise(0.03, vol * 0.5, vary(4200), 0, spatial(pan));
  },
  rail(v = 0.2, pan = 0) {
    if (!soundOn) return;
    const vol = Math.min(0.4, Math.max(0.02, v));
    tone(vary(240, 0.08), 0.09, 'triangle', vol, 0, spatial(pan), 150);
    noise(0.05, vol * 0.6, vary(900), 0, spatial(pan));
  },
  pocket(pan = 0) {
    if (!soundOn) return;
    tone(vary(520), 0.18, 'sine', 0.35, 0, spatial(pan), 170);
    noise(0.14, 0.22, vary(650), 0.04, spatial(pan));
    tone(vary(980), 0.07, 'triangle', 0.14, 0.1, spatial(pan));
  },
  // Rolamento contínuo: chamar com a velocidade da bola mais rápida
  // (0 = silêncio). Nó único reaproveitado, sem alocar por frame.
  rolling(speed01 = 0) {
    if (!soundOn || !ensure()) return;
    if (!rollNode) {
      const len = ctx.sampleRate * 2;
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const d = buf.getChannelData(0);
      let last = 0;
      for (let i = 0; i < len; i++) {
        const white = Math.random() * 2 - 1;
        last = (last + 0.04 * white) / 1.04;
        d[i] = last * 3.2;
      }
      const src = ctx.createBufferSource();
      src.buffer = buf; src.loop = true;
      const f = ctx.createBiquadFilter();
      f.type = 'lowpass'; f.frequency.value = 420;
      const g = ctx.createGain(); g.gain.value = 0;
      src.connect(f); f.connect(g); g.connect(fxGain);
      src.start();
      rollNode = { src, f, g };
    }
    const v = Math.max(0, Math.min(1, speed01));
    rollNode.g.gain.setTargetAtTime(v * 0.16, ctx.currentTime, 0.06);
    rollNode.f.frequency.setTargetAtTime(300 + v * 700, ctx.currentTime, 0.06);
  },
};

// --- Ambiente do boteco: murmúrio, ventilador, copos ocasionais ---
function startAmbience() {
  if (!ensure() || ambNodes || !musicOn) return;
  try {
    const len = ctx.sampleRate * 3;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      last = (last + 0.025 * white) / 1.025;
      d[i] = last * 3.4;
    }
    // murmúrio de conversas: ruído marrom em banda de voz, respirando
    const murmur = ctx.createBufferSource();
    murmur.buffer = buf; murmur.loop = true;
    const mf = ctx.createBiquadFilter();
    mf.type = 'bandpass'; mf.frequency.value = 520; mf.Q.value = 0.55;
    const mg = ctx.createGain(); mg.gain.value = 0.11;
    const lfo = ctx.createOscillator(); lfo.frequency.value = 0.13;
    const lfoGain = ctx.createGain(); lfoGain.gain.value = 0.045;
    lfo.connect(lfoGain); lfoGain.connect(mg.gain);
    murmur.connect(mf); mf.connect(mg); mg.connect(ambGain);
    murmur.start(); lfo.start();
    // ventilador: zumbido grave baixinho
    const fan = ctx.createOscillator();
    fan.type = 'sine'; fan.frequency.value = 88;
    const fanGain = ctx.createGain(); fanGain.gain.value = 0.012;
    fan.connect(fanGain); fanGain.connect(ambGain);
    fan.start();
    ambNodes = { murmur, lfo, fan };
    // copos/garrafas de vez em quando, sem loop mecânico
    const clink = () => {
      if (!musicOn || !ctx) return;
      if (Math.random() < 0.75) {
        const pan = Math.random() * 1.4 - 0.7;
        tone(vary(2300, 0.14), 0.09, 'sine', 0.05, 0, ambGain);
        if (Math.random() < 0.4) tone(vary(3100, 0.14), 0.07, 'sine', 0.035, 0.09, ambGain);
        void pan;
      }
      ambTimer = setTimeout(clink, 2600 + Math.random() * 5200);
    };
    ambTimer = setTimeout(clink, 1800);
  } catch (e) { ambNodes = null; }
}
function stopAmbience() {
  if (ambTimer) { clearTimeout(ambTimer); ambTimer = null; }
  if (!ambNodes) return;
  try {
    ambNodes.murmur.stop(); ambNodes.lfo.stop(); ambNodes.fan.stop();
  } catch (e) { /* já parado */ }
  ambNodes = null;
}

// Música: progressão acolhedora tipo chorinho/samba de boteco, dedilhado simples.
const CHORDS = [
  [261.6, 329.6, 392.0, 493.9], // Cmaj7
  [220.0, 261.6, 329.6, 392.0], // Am7
  [293.7, 349.2, 440.0, 523.3], // Dm7
  [196.0, 246.9, 293.7, 349.2], // G7
];
function musicStep() {
  if (!ctx || !musicOn) return;
  const chord = CHORDS[Math.floor(chordStep / 8) % CHORDS.length];
  const idx = [0, 1, 2, 3, 2, 1, 2, 3][chordStep % 8];
  tone(chord[idx] * 2, 0.32, 'triangle', 0.14, 0, ambGain);
  if (chordStep % 8 === 0) tone(chord[0] / 2, 1.4, 'sine', 0.3, 0, ambGain);
  if (chordStep % 2 === 0) { // chocalho leve
    noise(0.04, 0.035, 6500, 0, ambGain, 'highpass');
  }
  chordStep++;
}
export function startMusic() {
  if (!ensure() || musicTimer || !musicOn) return;
  musicTimer = setInterval(musicStep, 300);
}
export function stopMusic() {
  if (musicTimer) { clearInterval(musicTimer); musicTimer = null; }
}
export function vibrate(pattern = 30, enabled = true) {
  if (enabled && navigator.vibrate) { try { navigator.vibrate(pattern); } catch (e) {} }
}
