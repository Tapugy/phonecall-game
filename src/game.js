// Run state machine: generation, movement, reveals, relics, traps, the Stalker,
// sealed (co-op) relics, team HP, win/lose.
import { generateDungeon, computeReveal, idx, TILE } from "./dungeon.js";

export const MAX_HP = 5;
export const BLIND_RADIUS = 5; // a player cannot see the Stalker within this range
export const SEAL_RADIUS = 2; // sealed relics need 2 players this close
const STALKER_MOVE_MS = 950;
const RUN_MS = 8 * 60 * 1000;
const PALETTE = ["#5ad1ff", "#ffd166", "#ff8fab", "#b28dff", "#7CFFB2", "#ff9f5a", "#6ee7ff", "#f472b6"];

export class Game {
  constructor({ seed, relicCount, localId, emit }) {
    this.dungeon = generateDungeon(seed, relicCount);
    // Mark some relics as sealed (co-op): every other one.
    this.dungeon.relics.forEach((r, i) => (r.sealed = i % 2 === 1));
    this.localId = localId;
    this.emit = emit || (() => {});
    this.players = {};
    this.revealedLocal = new Set();
    this.revealedUnion = new Set();
    this.collected = new Set();
    this.triggered = new Set();
    this.pings = [];
    this.hp = MAX_HP;
    this.status = "running";
    this.startedAt = Date.now();
    this.endsAt = this.startedAt + RUN_MS;
    this.relicTotal = this.dungeon.relics.length;
    this.stalker = null;
    this._nextStalker = 0;
  }

  initStalker() {
    // Spawn the Stalker on the floor tile farthest from the exit.
    const { w, h, tiles } = this.dungeon;
    let best = { x: 1, y: 1 };
    let bd = -1;
    for (let y = 1; y < h - 1; y++)
      for (let x = 1; x < w - 1; x++) {
        if (tiles[idx(x, y, w)] !== TILE.FLOOR) continue;
        const d = (x - this.dungeon.exit.x) ** 2 + (y - this.dungeon.exit.y) ** 2;
        if (d > bd) {
          bd = d;
          best = { x, y };
        }
      }
    this.stalker = { x: best.x, y: best.y };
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

  canSeeStalker(p) {
    if (!this.stalker || !p) return false;
    const d = Math.max(Math.abs(p.x - this.stalker.x), Math.abs(p.y - this.stalker.y));
    return d > BLIND_RADIUS;
  }

  stalkerProximity() {
    const me = this.me();
    if (!this.stalker || !me) return 0;
    const d = Math.max(Math.abs(me.x - this.stalker.x), Math.abs(me.y - this.stalker.y));
    return Math.max(0, Math.min(1, 1 - d / 12));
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

  applySync(s) {
    if (s.revealed) for (const i of s.revealed) this.revealedUnion.add(i);
    if (s.collected) for (const id of s.collected) this.collected.add(id);
    if (s.triggered) for (const t of s.triggered) this.triggered.add(t);
    if (typeof s.hp === "number") this.hp = Math.min(this.hp, s.hp);
    if (s.endsAt) this.endsAt = s.endsAt;
    if (s.stalker) this.stalker = { x: s.stalker.x, y: s.stalker.y };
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

  setStalker(x, y) {
    if (this.stalker) {
      this.stalker.x = x;
      this.stalker.y = y;
    }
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

    // Unsealed relic pickup (walk onto it).
    for (const r of this.dungeon.relics) {
      if (!r.sealed && r.x === me.x && r.y === me.y && !this.collected.has(r.id)) {
        this.collected.add(r.id);
        this.emit("relic", { id: r.id });
      }
    }
    // Trap trigger.
    if (this.dungeon.traps.has(i) && !this.triggered.has(i)) {
      this.triggered.add(i);
      this.emit("trap", { tile: i });
      this.damage(1, "trap");
    }
    // Exit.
    if (this.dungeon.tiles[i] === TILE.EXIT && this.exitUnlocked()) {
      this.end("win");
    }
  }

  damage(n, reason) {
    if (this.status !== "running") return;
    this.hp -= n;
    this.emit("damage", { hp: this.hp, reason });
    if (this.hp <= 0) this.end("collapse");
  }

  // Authority-only: move the Stalker, handle catches, and sealed relics.
  updateAuthority(now) {
    if (this.status !== "running") return;
    // Sealed relics: need 2 players close.
    for (const r of this.dungeon.relics) {
      if (!r.sealed || this.collected.has(r.id)) continue;
      let c = 0;
      for (const p of Object.values(this.players))
        if (!p.parked && Math.max(Math.abs(p.x - r.x), Math.abs(p.y - r.y)) <= SEAL_RADIUS) c++;
      if (c >= 2) {
        this.collected.add(r.id);
        this.emit("relic", { id: r.id });
      }
    }
    // Stalker movement.
    if (this.stalker && now >= this._nextStalker) {
      this._nextStalker = now + STALKER_MOVE_MS;
      this.moveStalker();
    }
  }

  moveStalker() {
    const s = this.stalker;
    const players = Object.values(this.players).filter((p) => !p.parked);
    if (!players.length) return;
    let target = players[0];
    let bd = Infinity;
    for (const p of players) {
      const d = Math.abs(p.x - s.x) + Math.abs(p.y - s.y);
      if (d < bd) {
        bd = d;
        target = p;
      }
    }
    const dx = Math.sign(target.x - s.x);
    const dy = Math.sign(target.y - s.y);
    const tries =
      Math.abs(target.x - s.x) >= Math.abs(target.y - s.y)
        ? [[dx, 0], [0, dy]]
        : [[0, dy], [dx, 0]];
    for (const [mx, my] of tries) {
      if ((mx || my) && this.canWalk(s.x + mx, s.y + my)) {
        s.x += mx;
        s.y += my;
        break;
      }
    }
    this.emit("stalker", { x: s.x, y: s.y });
    // Catch?
    for (const p of players) {
      if (p.x === s.x && p.y === s.y) {
        this.catchPlayer(p.id);
        break;
      }
    }
  }

  catchPlayer(id) {
    const p = this.players[id];
    this.damage(1, "stalker");
    this.emit("catch", { id });
    if (p) {
      p.x = this.dungeon.spawn.x;
      p.y = this.dungeon.spawn.y;
      this.emit("pos", { id, x: p.x, y: p.y });
    }
    // Retreat the Stalker to the exit area.
    if (this.stalker) {
      this.stalker.x = this.dungeon.exit.x;
      this.stalker.y = this.dungeon.exit.y;
      this.emit("stalker", { x: this.stalker.x, y: this.stalker.y });
    }
  }

  // Non-authority: apply a catch broadcast.
  applyCatch(id) {
    this.damage(1, "stalker");
    const p = this.players[id];
    if (p) {
      p.x = this.dungeon.spawn.x;
      p.y = this.dungeon.spawn.y;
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
      hp: this.hp,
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