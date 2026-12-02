import { Net } from "./net.js";
import { Renderer } from "./render.js";
import { Input } from "./input.js";
import { Game } from "./game.js";
import { Tutorial, createTutorialDungeon } from "./tutorial.js";
import {
  initAudio,
  setEnabled,
  isEnabled,
  startMusic,
  stopMusic,
  setIntensity,
  sfxRelic,
  sfxTrap,
  sfxExit,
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
let prevExitOpen = false;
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
  startRun("practice:" + Date.now(), 3);
});

document.getElementById("btn-howto").addEventListener("click", startTutorial);

document.getElementById("btn-daily").addEventListener("click", () => {
  initAudio();
  setMsg("#home-msg", "");
  startRun("daily:" + new Date().toISOString().slice(0, 10), 3);
});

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
  startBtn.textContent = host ? "Start Run" : "Waiting for host…";
  document.getElementById("lobby-hint").textContent = host
    ? "Share this code. When everyone's in, tap Start Run."
    : "You're in! The host will start the run.";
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

// ---------- Lobby ----------
document.getElementById("btn-start").addEventListener("click", () => {
  if (!net.isHost && net.mode === "realtime") return;
  initAudio();
  const seed = net.code + ":" + Date.now();
  net.send("start", { seed, relicCount: 4 });
  startRun(seed, 4);
});

// ---------- Summary ----------
document.getElementById("btn-newdungeon").addEventListener("click", () => {
  if (!net.isHost && net.mode === "realtime") return;
  initAudio();
  const seed = net.code + ":" + Date.now();
  net.send("start", { seed, relicCount: 4 });
  startRun(seed, 4);
});
document.getElementById("btn-leave-summary").addEventListener("click", leaveAll);

// ---------- Networking events ----------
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
    collected: [...game.collected],
    triggered: [...game.triggered],
    hp: game.hp,
    endsAt: game.endsAt,
    stalker: game.stalker,
    players: Object.values(game.players).map((p) => ({
      id: p.id,
      nickname: p.nickname,
      x: p.x,
      y: p.y,
      isHost: p.isHost,
    })),
  });
}

net.on("start", ({ seed, relicCount }) => startRun(seed, relicCount || 4));
net.on("pos", ({ id, x, y }) => game && game.setRemotePos(id, x, y));
net.on("reveal", ({ tiles }) => game && game.applyRemoteReveal(tiles));
net.on("relic", ({ id }) => {
  if (!game) return;
  game.collected.add(id);
  handleRelic(id);
});
net.on("trap", ({ tile }) => {
  if (game) game.triggered.add(tile);
});
net.on("damage", ({ hp }) => {
  if (!game || isAuth()) return;
  game.hp = hp;
  renderer.addShake(8);
  if (hp <= 0) game.end("collapse");
});
net.on("catch", ({ id }) => {
  if (!game || isAuth()) return;
  game.applyCatch(id);
  renderer.addShake(16);
});
net.on("stalker", ({ x, y }) => game && game.setStalker(x, y));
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
  game = new Game({ seed: "tutorial", relicCount: 1, localId: net.id, emit: (t, p) => localSfx(t, p) });
  game.dungeon = createTutorialDungeon();
  game.relicTotal = game.dungeon.relics.length;
  game.endsAt = Date.now() + 10 * 60 * 1000;
  game.isTutorial = true;
  game.addPlayer({ id: net.id, nickname: "You", isHost: true });
  game.initStalker();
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
  setMsg("#home-msg", skipped ? "Tutorial skipped. Pick Practice or Create a room." : "You're ready! Pick Practice or Create a room.");
}

// ---------- Game lifecycle ----------
function handleRelic(id) {
  const r = game && game.dungeon.relics.find((x) => x.id === id);
  sfxRelic();
  speak("Relic found");
  if (r) renderer.burst(r.x, r.y, r.sealed ? "#b28dff" : "#ffd166", 16);
}

function localSfx(t, p) {
  if (t === "relic") {
    handleRelic(p.id);
  } else if (t === "trap") {
    sfxTrap();
    renderer.addShake(8);
    speak("Trap");
  } else if (t === "damage") {
    renderer.addShake(6);
  } else if (t === "catch") {
    renderer.addShake(16);
    speak("Caught");
  } else if (t === "end") {
    if (p.reason === "win") {
      sfxWin();
      speak("You escaped");
    } else {
      sfxLose();
      speak("Run over");
    }
  }
}

function startRun(seed, relicCount) {
  if (raf) cancelAnimationFrame(raf);
  finished = false;
  tutorial = null;
  document.getElementById("btn-skip-tutorial").style.display = "none";
  game = new Game({
    seed,
    relicCount,
    localId: net.id,
    emit: (t, p) => {
      net.send(t, p);
      localSfx(t, p);
    },
  });
  game.initStalker();
  prevExitOpen = false;
  renderer.particles = [];
  for (const p of net.roster) game.addPlayer(p);
  if (!game.players[net.id]) game.addPlayer({ id: net.id, nickname: "You", isHost: net.isHost });
  initAudio();
  startMusic();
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
      stalker: game.stalker,
      stalkerVisible: game.canSeeStalker(game.me()),
      collected: game.collected,
    });
    setHud({ relics: game.collected.size, relicTotal: game.relicTotal, hp: game.hp, remainingMs: game.remainingMs() });
    setIntensity(0.2);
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
    stalker: game.stalker,
    stalkerVisible: game.canSeeStalker(game.me()),
    collected: game.collected,
  });
  setHud({ relics: game.collected.size, relicTotal: game.relicTotal, hp: game.hp, remainingMs: game.remainingMs() });
  setObjective(objectiveText(game));
  const open = game.exitUnlocked();
  if (open && !prevExitOpen) {
    sfxExit();
    speak("Exit open");
  }
  prevExitOpen = open;
  setIntensity(game.stalkerProximity());
  raf = requestAnimationFrame(loop);
}

function objectiveText(g) {
  if (g.relicTotal > 0 && g.collected.size >= g.relicTotal)
    return "Exit is open! Find the green tile and step on it.";
  if (g.hp <= 2) return "Team HP is low! Avoid traps and the Stalker — stick together.";
  if (g.collected.size === 0)
    return "Find the relics. You can only see nearby tiles — say what you see!";
  return `${g.collected.size}/${g.relicTotal} relics found. Where are the others?`;
}

// ---------- Input ----------
new Input(renderer, {
  onTapTile: (x, y) => game && game.stepToward(x, y),
  onDir: (dir) => {
    if (!game) return;
    const d = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] }[dir];
    if (d) game.moveBy(d[0], d[1]);
  },
});

document.getElementById("btn-ping").addEventListener("click", () => {
  if (!game) return;
  const me = game.me();
  game.addPing(net.id, me.x, me.y);
  net.send("ping", { id: net.id, x: me.x, y: me.y });
});
document.getElementById("btn-exit-game").addEventListener("click", leaveAll);
document.getElementById("btn-help-game").addEventListener("click", startTutorial);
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

// First gesture unlocks audio (browsers block audio before interaction).
function unlockAudio() {
  initAudio();
  if (game) startMusic();
}
window.addEventListener("pointerdown", unlockAudio, { once: true });
window.addEventListener("keydown", unlockAudio, { once: true });

// First launch: auto-run the interactive tutorial once.
window.addEventListener("load", () => {
  let done = false;
  try {
    done = localStorage.getItem(TUTORIAL_KEY);
  } catch {}
  if (!done) startTutorial();
});

// PWA install prompt.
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

// Update toast: a new service worker is waiting.
if ("serviceWorker" in navigator) {
  navigator.serviceWorker.addEventListener("controllerchange", () => {
    setMsg("#home-msg", "Update ready — refresh to get the latest.");
  });
}