// Monster Hunt: co-op beast slaying. No traps.
// Core co-op hook: the beast is only visible when close OR when a teammate
// fires a Flare. Hunters have classes; downed hunters must be revived.
import { generateDungeon, computeReveal, idx, TILE } from "./dungeon.js";

export const SIGHT = 4; // beast visible within this range
export const FLARE_MS = 5000;
const MOVE_MS = 850;
const RUN_MS = 8 * 60 * 1000;

export const CLASSES = [
  { id: "blade", name: "Blade", range: 1, dmg: 3, cd: 420, color: "#5ad1ff" },
  { id: "bow", name: "Bow", range: 3, dmg: 1, cd: 300, color: "#7CFFB2" },
  { id: "hammer", name: "Hammer", range: 1, dmg: 5, cd: 780, color: "#ffd166" },
];

export class Game {
  constructor({ seed, localId, emit }) {
    this.dungeon = generateDungeon(seed, 0);
    this.localId = localId;
    this.emit = emit || (() => {});
    this.players = {};
    this.revealedLocal = new Set();
    this.revealedUnion = new Set();
    this.pings = [];
    this.status = "running";
    this.startedAt = Date.now();
    this.endsAt = this.startedAt + RUN_MS;
    this.revealUntil = 0;
    this.monster = null;
    this._nextMove = 0;
  }

  initMonster() {
    const { w, h, tiles } = this.dungeon;
    let best = { x: 1, y: 1 };
    let bd = -1;
    for (let y = 1; y < h - 1; y++)
      for (let x = 1; x < w - 1; x++) {
        if (tiles[idx(x, y, w)] !== TILE.FLOOR) continue;
        const d = (x - this.dungeon.spawn.x) ** 2 + (y - this.dungeon.spawn.y) ** 2;
        if (d > bd) {
          bd = d;
          best = { x, y };
        }
      }
    const maxHp = 24 + Object.keys(this.players).length * 6;
    this.monster = { x: best.x, y: best.y, hp: maxHp, maxHp };
  }

  addPlayer({ id, nickname, isHost }) {
    const idx = Object.keys(this.players).length;
    const cls = CLASSES[idx % CLASSES.length];
    const spawn = this.dungeon.spawn;
    this.players[id] = {
      id,
      nickname: nickname || "Hunter",
      isHost: !!isHost,
      x: spawn.x,
      y: spawn.y,
      color: cls.color,
      cls: cls.id,
      hp: 3,
      maxHp: 3,
      downed: false,
      atkCd: 0,
    };
    if (id === this.localId) this.revealAround();
  }

  removePlayer(id) {
    if (this.players[id]) this.players[id].parked = true;
  }
  me() {
    return this.players[this.localId];
  }
  cls() {
    return CLASSES.find((c) => c.id === this.me()?.cls) || CLASSES[0];
  }

  canSeeMonster(p) {
    if (!this.monster || !p) return false;
    const d = Math.max(Math.abs(p.x - this.monster.x), Math.abs(p.y - this.monster.y));
    return d <= SIGHT || Date.now() < this.revealUntil;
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
    if (s.endsAt) this.endsAt = s.endsAt;
    if (typeof s.revealUntil === "number") this.revealUntil = s.revealUntil;
    if (s.monster) this.monster = { ...this.monster, x: s.monster.x, y: s.monster.y, hp: s.monster.hp, maxHp: s.monster.maxHp };
    if (s.players) {
      for (const p of s.players) {
        if (!this.players[p.id]) this.addPlayer(p);
        else Object.assign(this.players[p.id], {
          x: p.x,
          y: p.y,
          nickname: p.nickname,
          hp: p.hp,
          downed: p.downed,
        });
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
  setMonster(x, y) {
    if (this.monster) {
      this.monster.x = x;
      this.monster.y = y;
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
    if (!me || me.downed) return;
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
    this.revealAround();
    this.emit("pos", { id: this.localId, x: me.x, y: me.y });
    // Auto-revive adjacent downed teammate.
    this.tryRevive(me);
  }

  tryRevive(me) {
    for (const p of Object.values(this.players)) {
      if (p.id !== me.id && p.downed && Math.max(Math.abs(p.x - me.x), Math.abs(p.y - me.y)) <= 1) {
        p.downed = false;
        p.hp = 1;
        this.emit("revive", { id: p.id });
      }
    }
  }

  attack() {
    if (this.status !== "running") return;
    const me = this.me();
    const m = this.monster;
    if (!me || me.downed || !m) return;
    const now = Date.now();
    if (now < me.atkCd) return;
    const cls = this.cls();
    const d = Math.max(Math.abs(me.x - m.x), Math.abs(me.y - m.y));
    if (d > cls.range) return;
    me.atkCd = now + cls.cd;
    this.damageMonster(cls.dmg);
  }

  flare() {
    if (this.status !== "running") return;
    this.revealUntil = Date.now() + FLARE_MS;
    this.emit("flare", { until: this.revealUntil });
    if (this.monster) this.emit("monster", { x: this.monster.x, y: this.monster.y });
  }

  damageMonster(n) {
    const m = this.monster;
    if (!m) return;
    m.hp -= n;
    this.emit("monsterHit", { dmg: n, hp: m.hp, x: m.x, y: m.y });
    if (m.hp <= 0) this.end("win");
  }

  // Non-authority / remote: apply an attack broadcast.
  applyMonsterHit(n, x, y) {
    const m = this.monster;
    if (!m || this.status !== "running") return;
    m.hp -= n;
    if (m.hp <= 0) this.end("win");
  }

  hitHunter(id) {
    const p = this.players[id];
    if (!p || p.downed) return;
    p.hp -= 1;
    if (p.hp <= 0) {
      p.hp = 0;
      p.downed = true;
    }
    this.emit("hunterHit", { id, hp: p.hp, downed: p.downed });
    if (Object.values(this.players).every((q) => q.downed)) this.end("lose");
  }

  // Authority-only.
  updateAuthority(now) {
    if (this.status !== "running") return;
    if (this.monster && now >= this._nextMove) {
      this._nextMove = now + MOVE_MS;
      this.moveMonster();
    }
  }

  moveMonster() {
    const m = this.monster;
    const hunters = Object.values(this.players).filter((p) => !p.downed && !p.parked);
    const any = hunters.length ? hunters : Object.values(this.players).filter((p) => !p.parked);
    if (!any.length) return;
    let target = any[0];
    let bd = Infinity;
    for (const p of any) {
      const d = Math.abs(p.x - m.x) + Math.abs(p.y - m.y);
      if (d < bd) {
        bd = d;
        target = p;
      }
    }
    const dx = Math.sign(target.x - m.x);
    const dy = Math.sign(target.y - m.y);
    const tries =
      Math.abs(target.x - m.x) >= Math.abs(target.y - m.y)
        ? [[dx, 0], [0, dy]]
        : [[0, dy], [dx, 0]];
    for (const [mx, my] of tries) {
      if ((mx || my) && this.canWalk(m.x + mx, m.y + my)) {
        m.x += mx;
        m.y += my;
        break;
      }
    }
    this.emit("monster", { x: m.x, y: m.y });
    // Attack adjacent hunter.
    for (const p of any) {
      if (Math.max(Math.abs(p.x - m.x), Math.abs(p.y - m.y)) <= 1) {
        this.hitHunter(p.id);
        break;
      }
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
      monsterHp: Math.max(0, this.monster ? this.monster.hp : 0),
      monsterMax: this.monster ? this.monster.maxHp : 1,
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