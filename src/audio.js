// Synthesized SFX + procedural ambient music + read-aloud. No assets.
let ctx = null;
let enabled = true;
let music = null;

export function initAudio() {
  if (!ctx) {
    try {
      ctx = new (window.AudioContext || window.webkitAudioContext)();
    } catch {
      ctx = null;
    }
  }
  if (ctx && ctx.state === "suspended") ctx.resume();
}

export function setEnabled(v) {
  enabled = v;
  if (!v && "speechSynthesis" in window) speechSynthesis.cancel();
  if (music && ctx) music.master.gain.setTargetAtTime(v ? 0.18 : 0, ctx.currentTime, 0.2);
}
export function isEnabled() {
  return enabled;
}

function tone(freq, dur, type = "sine", gain = 0.08) {
  if (!enabled || !ctx) return;
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = type;
  o.frequency.value = freq;
  o.connect(g).connect(ctx.destination);
  const t = ctx.currentTime;
  g.gain.setValueAtTime(gain, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.start(t);
  o.stop(t + dur);
}

export function sfxRelic() {
  tone(660, 0.12, "triangle");
  setTimeout(() => tone(990, 0.16, "triangle"), 90);
}
export function sfxTrap() {
  tone(120, 0.25, "sawtooth", 0.12);
}
export function sfxExit() {
  [523, 659, 784].forEach((f, i) => setTimeout(() => tone(f, 0.18, "sine"), i * 120));
}
export function sfxWin() {
  [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => tone(f, 0.22, "triangle"), i * 140));
}
export function sfxLose() {
  [400, 300, 200].forEach((f, i) => setTimeout(() => tone(f, 0.25, "sawtooth", 0.1), i * 160));
}
export function sfxAttack() {
  tone(300, 0.08, "square", 0.06);
}
export function sfxHit() {
  tone(90, 0.18, "sawtooth", 0.14);
}
export function sfxFlare() {
  tone(500, 0.4, "sine", 0.08);
  setTimeout(() => tone(900, 0.3, "sine", 0.06), 120);
}
export function sfxRoar() {
  tone(70, 0.5, "sawtooth", 0.16);
  setTimeout(() => tone(55, 0.5, "sawtooth", 0.14), 180);
}
export function sfxDown() {
  [300, 200, 120].forEach((f, i) => setTimeout(() => tone(f, 0.3, "square", 0.1), i * 150));
}
export function sfxTopple() {
  [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => tone(f, 0.2, "square", 0.1), i * 90));
  setTimeout(() => tone(80, 0.4, "sawtooth", 0.16), 200);
}
export function sfxEnrage() {
  tone(60, 0.6, "sawtooth", 0.18);
  setTimeout(() => tone(90, 0.5, "sawtooth", 0.14), 200);
}

// ---- Procedural ambient music ----
export function startMusic() {
  if (!ctx) initAudio();
  if (!ctx || music) return;
  const master = ctx.createGain();
  master.gain.value = 0;
  master.connect(ctx.destination);
  master.gain.linearRampToValueAtTime(enabled ? 0.18 : 0, ctx.currentTime + 2);

  const filter = ctx.createBiquadFilter();
  filter.type = "lowpass";
  filter.frequency.value = 500;
  filter.connect(master);

  const oscs = [55, 82.4, 110].map((f, i) => {
    const o = ctx.createOscillator();
    o.type = i === 2 ? "triangle" : "sawtooth";
    o.frequency.value = f;
    o.detune.value = (i - 1) * 6;
    o.connect(filter);
    o.start();
    return o;
  });

  const scale = [220, 261.63, 329.63, 392, 329.63, 261.63];
  let step = 0;
  const timer = setInterval(() => {
    if (!enabled || !ctx || !music) return;
    const f = scale[step % scale.length];
    step++;
    const o = ctx.createOscillator();
    o.type = "triangle";
    o.frequency.value = f;
    const g = ctx.createGain();
    o.connect(g).connect(master);
    const t = ctx.currentTime;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.05, t + 0.05);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.6);
    o.start(t);
    o.stop(t + 0.65);
  }, 480);

  music = { master, filter, oscs, timer };
}

export function setIntensity(v) {
  if (!music || !ctx) return;
  const t = ctx.currentTime;
  music.filter.frequency.setTargetAtTime(500 + v * 1800, t, 0.3);
  if (enabled) music.master.gain.setTargetAtTime(0.16 + v * 0.12, t, 0.3);
}

export function stopMusic() {
  if (!music || !ctx) return;
  clearInterval(music.timer);
  try {
    music.oscs.forEach((o) => o.stop());
  } catch {}
  try {
    music.master.gain.setTargetAtTime(0, ctx.currentTime, 0.2);
  } catch {}
  music = null;
}

export function speak(text) {
  if (!enabled || !("speechSynthesis" in window)) return;
  try {
    const u = new SpeechSynthesisUtterance(text);
    u.rate = 1.05;
    speechSynthesis.cancel();
    speechSynthesis.speak(u);
  } catch {}
}