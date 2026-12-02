// Run state machine: generation, movement, reveals, relics, traps, win/lose.
import { generateDungeon, computeReveal, idx, TILE } from "./dungeon.js";

export const MAX_COLLAPSE = 5;
export const RUN_MS = 8 * 60 * 1000;
const PALETTE = ["#5ad1ff", "#ffd166", "#ff8fab", "#b28dff", "#7CFFB2", "#ff9f5a", "#6ee7ff", "#f472b6"];

export class Game {
  constructor({ seed, relicCount, localId, emit }) {
    this.dungeon = generateDungeon(seed, relicCount);
    this.localId = localId;
    this.emit = emit || (() => {});
    this.players = {};
    this.revealedLocal = new Set();
    this.revealedUnion = new Set();
    this.collected = new Set();
    this.triggered = new Set();
    this.pings = [];
    this.collapse = 0;
    this.status = "running";
    this.startedAt = Date.now();
    this.endsAt = this.startedAt + RUN_MS;
    this.relicTotal = this.dungeon.relics.length;
  }

  addPlayer({ id, nickname, isHost }) {
    const color = PALETTE[Object.keys(this.players).length % PALETTE.length];
    const spawn = this.dungeon.spawn;
    this.players[id] = {
      id,
      nickname: nickname || "Player",
      isHost: !!isHost,
      x: spawn.x,
      y: spawn.y,
      color,
      parked: false,
    };
    if (id === this.localId) this.revealAround();
  }

  removePlayer(id) {
    if (this.players[id]) this.players[id].parked = true;
  }

  me() {
    return this.players[this.localId];
  }

  exitUnlocked() {
    return this.collected.size >= this.relicTotal && this.relicTotal > 0;
  }

  revealAround() {
    const me = this.me();
    if (!me) return;
    const revealed = computeReveal(this.dungeon, me.x, me.y, 3);
    const fresh = [];
    for (const i of revealed) {
      if (!this.revealedLocal.has(i)) {
        this.revealedLocal.add(i);
        fresh.push(i);
      }
      this.revealedUnion.add(i);
    }
    if (fresh.length) this.emit("reveal", { tiles: fresh });
  }

  applyRemoteReveal(tiles) {
    for (const i of tiles) this.revealedUnion.add(i);
  }

  // Full-state resync (late joiner / reconnect / anti-desync).
  applySync(s) {
    if (s.revealed) for (const i of s.revealed) this.revealedUnion.add(i);
    if (s.collected) for (const id of s.collected) this.collected.add(id);
    if (s.triggered) for (const t of s.triggered) this.triggered.add(t);
    if (typeof s.collapse === "number") this.collapse = Math.max(this.collapse, s.collapse);
    if (s.endsAt) this.endsAt = s.endsAt;
    if (s.players) {
      for (const p of s.players) {
        if (!this.players[p.id]) this.addPlayer(p);
        else {
          this.players[p.id].x = p.x;
          this.players[p.id].y = p.y;
          this.players[p.id].nickname = p.nickname;
        }
      }
    }
    this.revealAround();
  }

  setRemotePos(id, x, y) {
    const p = this.players[id];
    if (!p) return;
    p.x = x;
    p.y = y;
    p.parked = false;
  }

  addPing(id, x, y) {
    this.pings.push({ id, x, y, t: Date.now() });
  }

  canWalk(x, y) {
    const { w, h, tiles } = this.dungeon;
    if (x < 0 || y < 0 || x >= w || y >= h) return false;
    const t = tiles[idx(x, y, w)];
    return t === TILE.FLOOR || t === TILE.EXIT;
  }

  moveBy(dx, dy) {
    if (this.status !== "running") return;
    const me = this.me();
    if (!me) return;
    const nx = me.x + dx;
    const ny = me.y + dy;
    if (!this.canWalk(nx, ny)) return;
    me.x = nx;
    me.y = ny;
    this.afterMove();
  }

  stepToward(tx, ty) {
    if (this.status !== "running") return;
    const me = this.me();
    if (!me) return;
    const dx = tx - me.x;
    const dy = ty - me.y;
    if (dx === 0 && dy === 0) return;
    if (Math.abs(dx) >= Math.abs(dy)) this.moveBy(Math.sign(dx), 0);
    else this.moveBy(0, Math.sign(dy));
  }

  afterMove() {
    const me = this.me();
    const i = idx(me.x, me.y, this.dungeon.w);
    this.revealAround();
    this.emit("pos", { id: this.localId, x: me.x, y: me.y });

    // Relic pickup.
    for (const r of this.dungeon.relics) {
      if (r.x === me.x && r.y === me.y && !this.collected.has(r.id)) {
        this.collected.add(r.id);
        this.emit("relic", { id: r.id });
      }
    }
    // Trap trigger.
    if (this.dungeon.traps.has(i) && !this.triggered.has(i)) {
      this.triggered.add(i);
      this.collapse++;
      this.emit("trap", { tile: i });
      if (this.collapse >= MAX_COLLAPSE) this.end("collapse");
    }
    // Exit.
    if (this.dungeon.tiles[i] === TILE.EXIT && this.exitUnlocked()) {
      this.end("win");
    }
  }

  end(reason) {
    if (this.status === "ended") return;
    this.status = "ended";
    this.endReason = reason;
    this.emit("end", { reason, stats: this.stats(), seed: this.dungeon.seed });
  }

  stats() {
    return {
      mapped: Math.round((this.revealedUnion.size / (this.dungeon.w * this.dungeon.h)) * 100),
      relics: this.collected.size,
      relicTotal: this.relicTotal,
      collapse: this.collapse,
      ms: Date.now() - this.startedAt,
    };
  }

  tick() {
    if (this.status !== "running") return;
    this.pings = this.pings.filter((p) => Date.now() - p.t < 4000);
    if (Date.now() >= this.endsAt) this.end("timeout");
  }

  remainingMs() {
    return Math.max(0, this.endsAt - Date.now());
  }
}