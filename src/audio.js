// Áudio 100% sintetizado (WebAudio): efeitos + música ambiente de boteco.
// Sem arquivos externos. Tudo respeita os ajustes de som/música.
let ctx = null, master = null, musicGain = null, musicTimer = null, chordStep = 0;
let soundOn = true, musicOn = true;

function ensure() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume().catch(() => {}); return ctx; }
  try {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    master = ctx.createGain(); master.gain.value = 0.5; master.connect(ctx.destination);
    musicGain = ctx.createGain(); musicGain.gain.value = 0.16; musicGain.connect(master);
  } catch (e) { ctx = null; }
  return ctx;
}
export function setAudioPrefs({ sound, music }) {
  soundOn = sound !== false; musicOn = music !== false;
  if (!musicOn) stopMusic(); else if (ctx) startMusic();
}
export function unlockAudio() { ensure(); if (musicOn) startMusic(); }

function tone(freq, dur = 0.15, type = 'sine', vol = 0.5, when = 0, dest = null, slideTo = null) {
  if (!ensure()) return;
  const t = ctx.currentTime + when;
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t);
  if (slideTo) o.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), t + dur);
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(vol, t + 0.012);
  g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  o.connect(g); g.connect(dest || master);
  o.start(t); o.stop(t + dur + 0.05);
}
function noise(dur = 0.1, vol = 0.3, freq = 1200, when = 0) {
  if (!ensure()) return;
  const t = ctx.currentTime + when;
  const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ctx.createBufferSource(); src.buffer = buf;
  const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = 0.8;
  const g = ctx.createGain(); g.gain.value = vol;
  src.connect(f); f.connect(g); g.connect(master); src.start(t);
}

export const sfx = {
  click() { if (soundOn) tone(660, 0.07, 'triangle', 0.25); },
  card() { if (soundOn) noise(0.09, 0.35, 2200); },
  deal() { if (soundOn) { noise(0.08, 0.3, 2000); noise(0.08, 0.25, 1800, 0.09); } },
  chip() { if (soundOn) { tone(1560, 0.08, 'square', 0.12); tone(2090, 0.1, 'square', 0.1, 0.05); } },
  dose() { if (soundOn) { tone(300, 0.25, 'sine', 0.4, 0, null, 140); noise(0.15, 0.15, 900, 0.05); } },
  capotou() { if (soundOn) { tone(392, 0.3, 'triangle', 0.4); tone(330, 0.3, 'triangle', 0.4, 0.22); tone(262, 0.55, 'triangle', 0.45, 0.44); } },
  win() { if (soundOn) [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.22, 'triangle', 0.35, i * 0.11)); },
  lose() { if (soundOn) [440, 392, 330].forEach((f, i) => tone(f, 0.25, 'triangle', 0.3, i * 0.14)); },
  truco() { if (soundOn) { tone(196, 0.35, 'sawtooth', 0.22); tone(294, 0.35, 'sawtooth', 0.18, 0.03); } },
  cue() { if (soundOn) noise(0.05, 0.5, 3000); },
  ballHit(v = 0.3) { if (soundOn) tone(1800, 0.05, 'sine', Math.min(0.5, v)); },
  pocket() { if (soundOn) { tone(500, 0.18, 'sine', 0.35, 0, null, 180); noise(0.12, 0.2, 700, 0.04); } },
  emote() { if (soundOn) tone(880, 0.12, 'sine', 0.25, 0, null, 1320); },
};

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
  tone(chord[idx] * 2, 0.32, 'triangle', 0.16, 0, musicGain);
  if (chordStep % 8 === 0) tone(chord[0] / 2, 1.4, 'sine', 0.35, 0, musicGain);
  if (chordStep % 2 === 0) { // chocalho leve
    const t = ctx.currentTime;
    const len = Math.floor(ctx.sampleRate * 0.04);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = ctx.createBufferSource(); src.buffer = buf;
    const f = ctx.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = 6000;
    const g = ctx.createGain(); g.gain.value = 0.05;
    src.connect(f); f.connect(g); g.connect(musicGain); src.start(t);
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
