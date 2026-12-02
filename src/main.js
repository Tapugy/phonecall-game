import { Net } from "./net.js";
import { Renderer } from "./render.js";
import { Input } from "./input.js";
import { Game, CLASSES, WEAKNESSES } from "./game.js";
import { Tutorial, createTutorialDungeon } from "./tutorial.js";
import {
  initAudio,
  setEnabled,
  isEnabled,
  startMusic,
  stopMusic,
  setIntensity,
  sfxAttack,
  sfxHit,
  sfxFlare,
  sfxRoar,
  sfxDown,
  sfxTopple,
  sfxEnrage,
  sfxWin,
  sfxLose,
  speak,
} from "./audio.js";
import { show, setMsg, renderRoster, setHud, setObjective, showSummary } from "./ui.js";

const net = new Net();
let game = null;
let renderer = null;
let raf = null;
let lastFrame = 0;
let finished = false;
let tutorial = null;
const TUTORIAL_KEY = "bc_tutorial_done";

const isAuth = () => net.mode === "solo" || net.isHost;

const board = document.getElementById("board");
const minimap = document.getElementById("minimap");
renderer = new Renderer(board, minimap);
renderer.resize();
window.addEventListener("resize", () => renderer.resize());

// ---------- Home ----------
document.getElementById("btn-practice").addEventListener("click", () => {
  initAudio();
  setMsg("#home-msg", "");
  startRun("practice:" + Date.now());
});
document.getElementById("btn-howto").addEventListener("click", startTutorial);
document.getElementById("btn-daily").addEventListener("click", () => {
  initAudio();
  setMsg("#home-msg", "");
  startRun("daily:" + new Date().toISOString().slice(0, 10));
});
document.getElementById("btn-bestiary").addEventListener("click", () =>
  document.getElementById("modal-bestiary").classList.add("open")
);
document.getElementById("btn-close-bestiary").addEventListener("click", () =>
  document.getElementById("modal-bestiary").classList.remove("open")
);
document.getElementById("btn-copy-seed").addEventListener("click", async () => {
  const seed = (document.getElementById("summary-seed").textContent || "").replace(/^Seed:\s*/, "");
  try {
    await navigator.clipboard.writeText(seed);
    document.getElementById("btn-copy-seed").textContent = "Copied!";
  } catch {}
});
document.getElementById("btn-skip-tutorial").addEventListener("click", () => completeTutorial(true));

document.getElementById("btn-create").addEventListener("click", async () => {
  const nick = document.getElementById("nickname").value.trim() || "Host";
  setMsg("#home-msg", "");
  const code = await net.createRoom(nick);
  document.getElementById("lobby-code").textContent = code;
  show("lobby");
  refreshLobby();
});
document.getElementById("btn-join").addEventListener("click", async () => {
  const nick = document.getElementById("nickname").value.trim() || "Player";
  const code = document.getElementById("join-code").value.trim();
  if (!code) return setMsg("#home-msg", "Enter a host code.");
  setMsg("#home-msg", "");
  await net.joinRoom(code, nick);
  document.getElementById("lobby-code").textContent = net.code;
  show("lobby");
  refreshLobby();
});
document.getElementById("btn-leave-lobby").addEventListener("click", leaveAll);

function refreshLobby() {
  const host = net.isHost || net.mode === "solo";
  const startBtn = document.getElementById("btn-start");
  startBtn.disabled = !host;
  startBtn.textContent = host ? "Start Hunt" : "Waiting for host…";
  document.getElementById("lobby-hint").textContent = host
    ? "Share this code. When everyone's in, tap Start Hunt."
    : "You're in! The host will start the hunt.";
  document.getElementById("btn-copy").textContent = "Copy code";
}
document.getElementById("btn-copy").addEventListener("click", async () => {
  try {
    await navigator.clipboard.writeText(net.code);
    document.getElementById("btn-copy").textContent = "Copied!";
  } catch {
    document.getElementById("btn-copy").textContent = net.code;
  }
});

// ---------- Lobby / Summary ----------
document.getElementById("btn-start").addEventListener("click", () => {
  if (!net.isHost && net.mode === "realtime") return;
  initAudio();
  const seed = net.code + ":" + Date.now();
  net.send("start", { seed });
  startRun(seed);
});
document.getElementById("btn-newdungeon").addEventListener("click", () => {
  if (!net.isHost && net.mode === "realtime") return;
  initAudio();
  const seed = net.code + ":" + Date.now();
  net.send("start", { seed });
  startRun(seed);
});
document.getElementById("btn-leave-summary").addEventListener("click", leaveAll);

// ---------- Networking ----------
net.on("roster", (roster) => {
  if (game) {
    for (const p of roster) if (!game.players[p.id]) game.addPlayer(p);
    for (const id of Object.keys(game.players))
      if (!roster.find((p) => p.id === id)) game.removePlayer(id);
    if (net.isHost) broadcastSync();
  }
  renderRoster(roster, net.id);
  if (!game) refreshLobby();
});
net.on("sync", (s) => game && game.applySync(s));
net.on("needSync", () => {
  if (net.isHost) broadcastSync();
});

function broadcastSync() {
  if (!game || !net.isHost) return;
  net.send("sync", {
    revealed: [...game.revealedUnion],
    endsAt: game.endsAt,
    revealUntil: game.revealUntil,
    reviveTokens: game.reviveTokens,
    monster: game.monster,
    players: Object.values(game.players).map((p) => ({
      id: p.id,
      nickname: p.nickname,
      x: p.x,
      y: p.y,
      isHost: p.isHost,
      hp: p.hp,
      downed: p.downed,
    })),
  });
}

net.on("start", ({ seed }) => startRun(seed));
net.on("pos", ({ id, x, y }) => game && game.setRemotePos(id, x, y));
net.on("reveal", ({ tiles }) => game && game.applyRemoteReveal(tiles));
net.on("monster", ({ x, y }) => game && game.setMonster(x, y));
net.on("monsterHit", ({ dmg, x, y }) => {
  if (!game || isAuth()) return;
  game.applyMonsterHit(dmg, x, y);
  sfxHit();
  renderer.addShake(6);
  renderer.burst(x, y, "#ff2d55", 12);
});
net.on("partHit", ({ part, dmg, x, y }) => {
  if (!game || isAuth()) return;
  game.applyPartHit(part, dmg);
  sfxHit();
  renderer.addShake(5);
  renderer.burst(x, y, "#ffd166", 10);
});
net.on("topple", ({ part }) => {
  if (!game || isAuth()) return;
  game.applyTopple(part);
  sfxTopple();
  renderer.addShake(16);
  speak("Toppled");
});
net.on("enrage", () => {
  if (!game || isAuth()) return;
  game.applyEnrage();
  sfxEnrage();
  speak("Enraged");
});
net.on("hunterHit", ({ id, hp, downed }) => {
  if (!game || isAuth()) return;
  const p = game.players[id];
  if (p) {
    p.hp = hp;
    p.downed = downed;
  }
  if (downed) sfxDown();
  else sfxHit();
  renderer.addShake(10);
});
net.on("flare", ({ until }) => {
  if (!game) return;
  game.revealUntil = until;
  sfxFlare();
});
net.on("revive", ({ id, tokens }) => {
  if (!game) return;
  if (typeof tokens === "number" && !isAuth()) game.reviveTokens = tokens;
  const p = game.players[id];
  if (p) {
    p.downed = false;
    p.hp = 1;
  }
  speak("Revived");
});
net.on("ping", ({ id, x, y }) => game && game.addPing(id, x, y));
net.on("end", ({ reason, stats, seed }) => {
  if (reason && stats) {
    if (reason === "win") sfxWin();
    else sfxLose();
    finishRun(reason, stats, seed);
  }
});

// ---------- Tutorial ----------
function startTutorial() {
  if (raf) cancelAnimationFrame(raf);
  finished = false;
  tutorial = new Tutorial();
  game = new Game({ seed: "tutorial", localId: net.id, emit: (t, p) => localSfx(t, p) });
  game.dungeon = createTutorialDungeon();
  game.addPlayer({ id: net.id, nickname: "You", isHost: true });
  game.initMonster();
  game.monster.x = game.dungeon.spawn.x + 3;
  game.monster.y = game.dungeon.spawn.y;
  game.monster.maxHp = 9;
  game.monster.hp = 9;
  game.isTutorial = true;
  document.getElementById("btn-skip-tutorial").style.display = "block";
  show("game");
  setMsg("#game-msg", "");
  lastFrame = performance.now();
  loop();
}
function completeTutorial(skipped) {
  try {
    localStorage.setItem(TUTORIAL_KEY, "1");
  } catch {}
  if (raf) cancelAnimationFrame(raf);
  raf = null;
  game = null;
  tutorial = null;
  stopMusic();
  setObjective("");
  document.getElementById("btn-skip-tutorial").style.display = "none";
  show("home");
  setMsg("#home-msg", skipped ? "Hunt skipped. Pick Practice or Create a room." : "You're ready! Pick Practice or Create a room.");
}

// ---------- Lifecycle ----------
function localSfx(t, p) {
  if (t === "monsterHit") {
    sfxHit();
    renderer.addShake(6);
    renderer.burst(p.x, p.y, "#ff2d55", 12);
  } else if (t === "partHit") {
    sfxHit();
    renderer.addShake(5);
    renderer.burst(p.x, p.y, "#ffd166", 10);
  } else if (t === "topple") {
    sfxTopple();
    renderer.addShake(16);
    speak("Toppled");
  } else if (t === "enrage") {
    sfxEnrage();
    speak("Enraged");
  } else if (t === "partWait") {
    speak("Needs two hunters");
  } else if (t === "hunterHit") {
    if (p.downed) sfxDown();
    else sfxHit();
    renderer.addShake(10);
  } else if (t === "flare") {
    sfxFlare();
  } else if (t === "revive") {
    speak("Revived");
  } else if (t === "end") {
    if (p.reason === "win") {
      sfxWin();
      speak("Beast slain");
    } else {
      sfxLose();
      speak("Hunt failed");
    }
  }
}

function startRun(seed) {
  if (raf) cancelAnimationFrame(raf);
  finished = false;
  tutorial = null;
  document.getElementById("btn-skip-tutorial").style.display = "none";
  game = new Game({
    seed,
    localId: net.id,
    emit: (t, p) => {
      net.send(t, p);
      localSfx(t, p);
    },
  });
  game.initMonster();
  renderer.particles = [];
  for (const p of net.roster) game.addPlayer(p);
  if (!game.players[net.id]) game.addPlayer({ id: net.id, nickname: "You", isHost: net.isHost });
  initAudio();
  startMusic();
  sfxRoar();
  show("game");
  setMsg("#game-msg", "");
  if (net.isHost) broadcastSync();
  else net.send("needSync", {});
  lastFrame = performance.now();
  loop();
}

function finishRun(reason, stats, seed) {
  if (finished && !game) return;
  finished = true;
  if (raf) cancelAnimationFrame(raf);
  raf = null;
  stopMusic();
  setObjective("");
  showSummary(stats, reason, seed || "");
  show("summary");
}

function loop() {
  if (!game) return;
  const now = performance.now();
  const dt = Math.min(0.05, (now - lastFrame) / 1000 || 0.016);
  lastFrame = now;
  game.tick();
  renderer.updateParticles(dt);

  if (game.isTutorial) {
    const done = tutorial.update(game);
    setObjective(tutorial.caption());
    renderer.draw({
      dungeon: game.dungeon,
      me: game.me(),
      revealedLocal: game.revealedLocal,
      revealedUnion: game.revealedUnion,
      players: game.players,
      pings: game.pings,
      monster: game.monster,
      monsterVisible: game.canSeeMonster(game.me()),
      revealUntil: game.revealUntil,
    });
    setHud({ hp: game.me().hp, maxHp: game.me().maxHp, monster: game.monster, remainingMs: game.remainingMs() });
    setIntensity(0.3);
    if (done || game.status === "ended") {
      completeTutorial(false);
      return;
    }
    raf = requestAnimationFrame(loop);
    return;
  }

  if (isAuth()) game.updateAuthority(now);
  if (game.status === "ended" && !finished) {
    finished = true;
    finishRun(game.endReason || "resolve", game.stats(), game.dungeon.seed);
    return;
  }
  renderer.draw({
    dungeon: game.dungeon,
    me: game.me(),
    revealedLocal: game.revealedLocal,
    revealedUnion: game.revealedUnion,
    players: game.players,
    pings: game.pings,
    monster: game.monster,
    monsterVisible: game.canSeeMonster(game.me()),
    revealUntil: game.revealUntil,
  });
  setHud({ hp: game.me().hp, maxHp: game.me().maxHp, monster: game.monster, remainingMs: game.remainingMs() });
  setObjective(objectiveText(game));
  const prox = game.monster ? Math.max(0, 1 - Math.max(Math.abs(game.me().x - game.monster.x), Math.abs(game.me().y - game.monster.y)) / 10) : 0;
  setIntensity(prox);
  raf = requestAnimationFrame(loop);
}

function objectiveText(g) {
  const me = g.me();
  if (me.downed) return "You're DOWN — a teammate must reach you (uses a revive token)!";
  const downed = Object.values(g.players).find((p) => p.downed);
  if (downed) return `${downed.nickname} is DOWN — get close to revive them (${g.reviveTokens} tokens)!`;
  if (g.monster && g.monster.hp <= 0) return "Beast slain!";
  if (g.monster && Date.now() < g.monster.toppledUntil) return "TOPPLED! Hit it now for bonus damage!";
  if (g.revealUntil > Date.now()) return "Beast revealed! Break a part — 2 hunters hit the same part!";
  const wk = WEAKNESSES[g.weakness];
  if (me.tracker) return `You are the TRACKER — the beast is on your minimap. ${wk.desc}`;
  return `Hunt: FLARE, then 2 hunters hit the same part. Weakness: ${wk.name}.`;
}

// ---------- Input ----------
new Input(renderer, {
  onTapTile: (x, y) => game && game.stepToward(x, y),
  onDir: (dir) => {
    if (!game) return;
    const d = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] }[dir];
    if (d) game.moveBy(d[0], d[1]);
  },
  onAttack: () => {
    if (!game) return;
    sfxAttack();
    game.attack();
  },
  onFlare: () => game && game.flare(),
});

document.getElementById("btn-attack").addEventListener("click", () => {
  if (!game) return;
  sfxAttack();
  game.attack();
});
document.getElementById("btn-flare").addEventListener("click", () => game && game.flare());
document.getElementById("btn-exit-game").addEventListener("click", leaveAll);
document.getElementById("btn-sound").addEventListener("click", () => {
  initAudio();
  setEnabled(!isEnabled());
  document.getElementById("btn-sound").textContent = "Sound: " + (isEnabled() ? "on" : "off");
});

function leaveAll() {
  if (raf) cancelAnimationFrame(raf);
  raf = null;
  game = null;
  stopMusic();
  setObjective("");
  net.leave();
  show("home");
}

// ---------- PWA ----------
if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => navigator.serviceWorker.register("./sw.js").catch(() => {}));
}
function unlockAudio() {
  initAudio();
  if (game) startMusic();
}
window.addEventListener("pointerdown", unlockAudio, { once: true });
window.addEventListener("keydown", unlockAudio, { once: true });

window.addEventListener("load", () => {
  let done = false;
  try {
    done = localStorage.getItem(TUTORIAL_KEY);
  } catch {}
  if (!done) startTutorial();
});

let deferredPrompt = null;
window.addEventListener("beforeinstallprompt", (e) => {
  e.preventDefault();
  deferredPrompt = e;
  document.getElementById("btn-install").style.display = "block";
});
document.getElementById("btn-install").addEventListener("click", async () => {
  if (!deferredPrompt) return;
  deferredPrompt.prompt();
  await deferredPrompt.userChoice;
  deferredPrompt = null;
  document.getElementById("btn-install").style.display = "none";
});
if ("serviceWorker" in navigator) {
  navigator.serviceWorker.addEventListener("controllerchange", () => {
    setMsg("#home-msg", "Update ready — refresh to get the latest.");
  });
}