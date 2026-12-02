// Lightweight WebAudio SFX + read-aloud. No assets; all synthesized.
let ctx = null;
let enabled = true;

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

export function speak(text) {
  if (!enabled || !("speechSynthesis" in window)) return;
  try {
    const u = new SpeechSynthesisUtterance(text);
    u.rate = 1.05;
    speechSynthesis.cancel();
    speechSynthesis.speak(u);
  } catch {}
}