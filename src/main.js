import { Net } from "./net.js";
import { PROMPTS, BOT_LIES } from "./prompts.js";
import { makeRng, shuffle } from "./rng.js";
import {
  initAudio,
  setEnabled,
  isEnabled,
  startMusic,
  stopMusic,
  sfxRelic,
  sfxWin,
  sfxLose,
  speak,
} from "./audio.js";
import { show, setMsg } from "./ui.js";

const WRITE_MS = 60000;
const VOTE_MS = 30000;
const REVEAL_MS = 9000;
const ROUNDS = 3;

const net = new Net();
let room = null;
let timer = null;
const isAuth = () => net.mode === "solo" || net.isHost;

const $ = (s) => document.querySelector(s);
const esc = (s) =>
  String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

// ---------- Home ----------
$("#btn-practice").addEventListener("click", () => {
  initAudio();
  startPractice();
});
$("#btn-create").addEventListener("click", async () => {
  const nick = $("#nickname").value.trim() || "Host";
  setMsg("#home-msg", "");
  const code = await net.createRoom(nick);
  $("#lobby-code").textContent = code;
  show("lobby");
  refreshLobby();
});
$("#btn-join").addEventListener("click", async () => {
  const nick = $("#nickname").value.trim() || "Player";
  const code = $("#join-code").value.trim();
  if (!code) return setMsg("#home-msg", "Enter a host code.");
  setMsg("#home-msg", "");
  await net.joinRoom(code, nick);
  $("#lobby-code").textContent = net.code;
  show("lobby");
  refreshLobby();
});
$("#btn-leave-lobby").addEventListener("click", leaveAll);
$("#btn-copy").addEventListener("click", async () => {
  try {
    await navigator.clipboard.writeText(net.code);
    $("#btn-copy").textContent = "Copied!";
  } catch {
    $("#btn-copy").textContent = net.code;
  }
});
$("#btn-howto").addEventListener("click", () => $("#modal-howto").classList.add("open"));
$("#btn-close-howto").addEventListener("click", () => $("#modal-howto").classList.remove("open"));
$("#btn-start").addEventListener("click", () => {
  if (!isAuth()) return;
  initAudio();
  startGame();
});
$("#btn-again").addEventListener("click", () => {
  if (!isAuth()) return;
  startGame();
});
$("#btn-leave-summary").addEventListener("click", leaveAll);

function refreshLobby() {
  const host = isAuth();
  const b = $("#btn-start");
  b.disabled = !host;
  b.textContent = host ? "Start Game" : "Waiting for host…";
  $("#lobby-hint").textContent = host ? "Share the code. Start when everyone's in." : "You're in! The host will start.";
  $("#btn-copy").textContent = "Copy code";
  renderRoster();
}
function renderRoster() {
  const ul = $("#roster");
  if (!ul) return;
  const players = room ? room.players : net.roster.map((p) => ({ id: p.id, name: p.nickname, score: 0 }));
  ul.innerHTML = players
    .map((p) => `<li><span>${esc(p.name)}</span><span class="host">${p.score || 0} pts</span></li>`)
    .join("");
}

// ---------- Networking ----------
net.on("roster", (roster) => {
  if (room && room.phase !== "summary") {
    for (const p of roster)
      if (!room.players.find((x) => x.id === p.id))
        room.players.push({ id: p.id, name: p.nickname, score: 0 });
    if (isAuth()) broadcast();
  }
  if (!room || room.phase === "lobby") renderRoster();
  if (!room) refreshLobby();
});
net.on("state", (s) => {
  room = s;
  render();
});
net.on("answer", ({ id, text }) => isAuth() && submitAnswer(id, text));
net.on("vote", ({ id, answerId }) => isAuth() && doVote(id, answerId));
net.on("next", () => isAuth() && nextRound());
net.on("again", () => isAuth() && startGame());

function broadcast() {
  if (!room) return;
  const view = {
    phase: room.phase,
    round: room.round,
    rounds: ROUNDS,
    prompt: room.prompt,
    players: room.players,
    writeEndsAt: room.writeEndsAt,
    voteEndsAt: room.voteEndsAt,
    revealEndsAt: room.revealEndsAt,
    reveal: room.reveal,
    answers:
      room.phase === "vote"
        ? room.answers.map((a) => ({ id: a.id, text: a.text }))
        : room.answers,
    votes: room.phase === "reveal" || room.phase === "summary" ? room.votes : undefined,
    myId: net.id,
  };
  net.send("state", view);
  render();
}

// ---------- Game flow ----------
function startPractice() {
  net.mode = "solo";
  net.id = net.id || "p_" + Math.random().toString(36).slice(2, 8);
  room = {
    phase: "lobby",
    round: 0,
    players: [
      { id: net.id, name: $("#nickname").value.trim() || "You", score: 0 },
      { id: "bot", name: "Fib Bot", score: 0 },
    ],
    seed: "practice:" + Date.now(),
  };
  startGame();
}

function startGame() {
  if (timer) clearInterval(timer);
  const players =
    net.mode === "solo"
      ? room.players
      : net.roster.map((p) => ({ id: p.id, name: p.nickname, score: 0 }));
  room = {
    phase: "write",
    round: 1,
    players: players.length ? players : [{ id: net.id, name: "You", score: 0 }],
    seed: room.seed || net.code || String(Date.now()),
    answers: [],
    votes: {},
  };
  initAudio();
  startMusic();
  sfxRelic();
  beginRound();
  if (timer) clearInterval(timer);
  timer = setInterval(tick, 500);
}

function beginRound() {
  const rng = makeRng(room.seed + ":" + room.round);
  const prompt = PROMPTS[Math.floor(rng() * PROMPTS.length)];
  room.prompt = prompt;
  room.phase = "write";
  room.answers = [];
  room.votes = {};
  room.reveal = null;
  room.writeEndsAt = Date.now() + WRITE_MS;
  room.roundStart = Date.now();
  broadcast();
  speak("Round " + room.round);
}

function submitAnswer(id, text) {
  if (room.phase !== "write") return;
  text = (text || "").trim().slice(0, 40);
  if (!text) return;
  if (room.answers.find((a) => a.by === id)) return;
  room.answers.push({ id: "a" + id + "_" + room.answers.length, text, by: id, truth: false });
  if (room.players.every((p) => room.answers.find((a) => a.by === p.id))) beginVote();
  else broadcast();
}

function beginVote() {
  const rng = makeRng(room.seed + ":vote:" + room.round);
  const lies = room.answers.map((a) => ({ id: a.id, text: a.text, by: a.by, truth: false }));
  const all = shuffle(rng, [{ id: "truth", text: room.prompt.a, by: null, truth: true }, ...lies]);
  room.answers = all;
  room.phase = "vote";
  room.votes = {};
  room.voteEndsAt = Date.now() + VOTE_MS;
  room.voteStart = Date.now();
  broadcast();
  speak("Vote for the truth");
}

function doVote(id, answerId) {
  if (room.phase !== "vote") return;
  if (room.votes[id]) return;
  const mine = room.answers.find((a) => a.by === id);
  if (mine && mine.id === answerId) return; // can't vote your own lie
  if (!room.answers.find((a) => a.id === answerId)) return;
  room.votes[id] = answerId;
  if (room.players.every((p) => room.votes[p.id])) tally();
  else broadcast();
}

function tally() {
  const gained = {};
  room.players.forEach((p) => (gained[p.id] = 0));
  for (const [voter, ansId] of Object.entries(room.votes)) {
    if (ansId === "truth") gained[voter] += 1000;
  }
  for (const a of room.answers) {
    if (a.truth || a.by == null) continue;
    let fooled = 0;
    for (const [voter, ansId] of Object.entries(room.votes))
      if (ansId === a.id && voter !== a.by) fooled++;
    gained[a.by] += fooled * 500;
  }
  room.players.forEach((p) => (p.score += gained[p.id] || 0));
  room.reveal = { gained };
  room.phase = "reveal";
  room.revealEndsAt = Date.now() + REVEAL_MS;
  broadcast();
  const iWon = (gained[net.id] || 0) > 0;
  iWon ? sfxWin() : sfxLose();
}

function nextRound() {
  if (room.phase !== "reveal") return;
  if (room.round >= ROUNDS) return endGame();
  room.round++;
  beginRound();
}

function endGame() {
  room.phase = "summary";
  stopMusic();
  broadcast();
  render();
}

function tick() {
  if (!room) return;
  const now = Date.now();
  // Bot behavior (solo practice).
  if (net.mode === "solo" && room.players.find((p) => p.id === "bot")) {
    if (room.phase === "write" && now - room.roundStart > 1500 && !room.answers.find((a) => a.by === "bot")) {
      submitAnswer("bot", BOT_LIES[Math.floor(Math.random() * BOT_LIES.length)]);
    }
    if (room.phase === "vote" && now - room.voteStart > 1500 && !room.votes["bot"]) {
      const opts = room.answers.filter((a) => a.by !== "bot");
      if (opts.length) doVote("bot", opts[Math.floor(Math.random() * opts.length)].id);
    }
  }
  if (room.phase === "write" && now >= room.writeEndsAt) {
    if (!room.answers.length) room.answers.push({ id: "a0", text: "a mystery", by: null, truth: false });
    beginVote();
  } else if (room.phase === "vote" && now >= room.voteEndsAt) {
    tally();
  } else if (room.phase === "reveal" && now >= room.revealEndsAt) {
    nextRound();
  }
}

// ---------- Render ----------
function render() {
  if (!room) return;
  if (room.phase === "summary") return renderSummary();
  show("play");
  const me = room.players.find((p) => p.id === net.id) || { name: "You", score: 0 };
  const timer = phaseTimer();
  let html = `<div class="top"><span>Round ${room.round}/${ROUNDS}</span><span>${me.score} pts</span></div>`;
  html += `<div class="prompt">${esc(room.prompt.q)}</div>`;

  if (room.phase === "write") {
    const mine = room.answers.find((a) => a.by === net.id);
    html += `<p class="phase">Write a believable LIE ${timer}</p>`;
    if (mine) html += `<p class="msg ok">Locked in. Waiting for others…</p>`;
    else
      html += `<input id="answer-input" maxlength="40" placeholder="Your fake answer…" autocomplete="off" />
      <button class="btn primary" id="btn-submit">Submit Lie</button>`;
  } else if (room.phase === "vote") {
    html += `<p class="phase">Which one is the TRUE answer? ${timer}</p><div class="answers">`;
    room.answers.forEach((a) => {
      const mine = a.by === net.id;
      html += `<button class="answer" data-id="${a.id}" ${mine ? "disabled" : ""}>${esc(a.text)}${mine ? " <small>(your lie)</small>" : ""}</button>`;
    });
    html += `</div>`;
  } else if (room.phase === "reveal") {
    html += `<p class="phase">The truth was: <b class="truth">${esc(room.prompt.a)}</b> ${timer}</p><div class="answers reveal">`;
    room.answers.forEach((a) => {
      const votes = Object.values(room.votes || {}).filter((v) => v === a.id).length;
      const cls = a.truth ? "answer truth" : "answer";
      const who = a.by ? room.players.find((p) => p.id === a.by)?.name : "TRUTH";
      html += `<div class="${cls}"><span>${esc(a.text)}</span><span class="who">${esc(who)} · ${votes} vote${votes === 1 ? "" : "s"}</span></div>`;
    });
    html += `</div>`;
    const gained = room.reveal?.gained?.[net.id] || 0;
    html += `<p class="phase">You gained <b>${gained}</b> points ${timer}</p>`;
    if (isAuth()) html += `<button class="btn primary" id="btn-next">Next</button>`;
  }
  $("#play-content").innerHTML = html;

  const inp = $("#answer-input");
  if (inp) {
    inp.focus();
    inp.addEventListener("keydown", (e) => {
      if (e.key === "Enter") submitMine();
    });
  }
  $("#btn-submit")?.addEventListener("click", submitMine);
  $("#btn-next")?.addEventListener("click", () => {
    net.send("next", {});
    nextRound();
  });
  document.querySelectorAll(".answer[data-id]").forEach((b) =>
    b.addEventListener("click", () => {
      const id = b.dataset.id;
      net.send("vote", { id: net.id, answerId: id });
      if (isAuth()) doVote(net.id, id);
    })
  );
}

function submitMine() {
  const v = $("#answer-input")?.value || "";
  net.send("answer", { id: net.id, text: v });
  if (isAuth()) submitAnswer(net.id, v);
}

function phaseTimer() {
  let end = 0;
  if (room.phase === "write") end = room.writeEndsAt;
  else if (room.phase === "vote") end = room.voteEndsAt;
  else if (room.phase === "reveal") end = room.revealEndsAt;
  if (!end) return "";
  const s = Math.max(0, Math.ceil((end - Date.now()) / 1000));
  return `(${s}s)`;
}

function renderSummary() {
  show("summary");
  const sorted = [...room.players].sort((a, b) => b.score - a.score);
  const win = sorted[0];
  $("#summary-title").textContent = `${win.name} wins!`;
  $("#summary-content").innerHTML = sorted
    .map((p, i) => `<div><span>#${i + 1} ${esc(p.name)}</span><b>${p.score}</b></div>`)
    .join("");
  $("#btn-again").style.display = isAuth() ? "block" : "none";
}

function leaveAll() {
  if (timer) clearInterval(timer);
  timer = null;
  room = null;
  stopMusic();
  net.leave();
  show("home");
}

// ---------- PWA / audio unlock ----------
if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => navigator.serviceWorker.register("./sw.js").catch(() => {}));
}
function unlockAudio() {
  initAudio();
  if (room && room.phase !== "summary") startMusic();
}
window.addEventListener("pointerdown", unlockAudio, { once: true });
window.addEventListener("keydown", unlockAudio, { once: true });

let deferredPrompt = null;
window.addEventListener("beforeinstallprompt", (e) => {
  e.preventDefault();
  deferredPrompt = e;
  $("#btn-install").style.display = "block";
});
$("#btn-install").addEventListener("click", async () => {
  if (!deferredPrompt) return;
  deferredPrompt.prompt();
  await deferredPrompt.userChoice;
  deferredPrompt = null;
  $("#btn-install").style.display = "none";
});

// keep timers fresh on tab focus
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible" && room && room.phase !== "summary") render();
});