// Monster Hunt: co-op beast slaying.
// Co-op hooks: the beast is only visible when close OR when flared; parts take
// damage only when 2+ hunters strike within a window (solo-relaxed); one hunter
// is the Tracker (sees the beast on the minimap at any range); revives are a
// shared team resource.
import { generateDungeon, computeReveal, idx, TILE } from "./dungeon.js";
import { xmur3 } from "./rng.js";

export const SIGHT = 4;
export const FLARE_MS = 5000;
export const TOPPLE_MS = 4000;
const PART_WINDOW = 3000;
const MOVE_MS = 850;
const RUN_MS = 8 * 60 * 1000;

export const CLASSES = [
  { id: "blade", name: "Blade", range: 1, dmg: 3, cd: 420, color: "#5ad1ff", perk: "Balanced" },
  { id: "bow", name: "Bow", range: 3, dmg: 1, cd: 300, color: "#7CFFB2", perk: "Ranged" },
  { id: "hammer", name: "Hammer", range: 1, dmg: 4, cd: 760, color: "#ffd166", perk: "Breaks parts" },
];

export const WEAKNESSES = {
  armor: { name: "Armored", desc: "Front is armored — strike from BEHIND for double damage." },
  fear: { name: "Fearful", desc: "Enrages early (at 60% HP) and moves faster." },
  sound: { name: "Blind", desc: "Hunts by sound — it targets whoever moved most recently." },
};

function hashSeed(seed) {
  return xmur3(String(seed))();
}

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
    this.reviveTokens = 2;
    this.monster = null;
    this._nextMove = 0;
    this._lastMover = null;
    const wk = Object.keys(WEAKNESSES);
    this.weakness = wk[hashSeed(seed) % wk.length];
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
    const players = Object.keys(this.players).length || 1;
    const maxHp = 24 + players * 6;
    const scale = 1 + (players - 1) * 0.15;
    this.monster = {
      x: best.x,
      y: best.y,
      hp: maxHp,
      maxHp,
      facing: { x: 0, y: 1 },
      toppledUntil: 0,
      enraged: false,
      parts: [
        { id: "head", name: "Head", kind: "head", hp: Math.round(6 * scale), maxHp: Math.round(6 * scale), broken: false, hits: [] },
        { id: "legs", name: "Legs", kind: "legs", hp: Math.round(8 * scale), maxHp: Math.round(8 * scale), broken: false, hits: [] },
        { id: "tail", name: "Tail", kind: "tail", hp: Math.round(5 * scale), maxHp: Math.round(5 * scale), broken: false, hits: [] },
      ],
    };
  }

  addPlayer({ id, nickname, isHost }) {
    const n = Object.keys(this.players).length;
    const cls = CLASSES[n % CLASSES.length];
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
      tracker: n === 0, // first hunter is the Tracker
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

  partAnchors() {
    const m = this.monster;
    return [
      { id: "head", name: "Head", kind: "head", x: m.x + m.facing.x, y: m.y + m.facing.y },
      { id: "legs", name: "Legs", kind: "legs", x: m.x - m.facing.x, y: m.y - m.facing.y },
      { id: "tail", name: "Tail", kind: "tail", x: m.x + m.facing.y, y: m.y - m.facing.x },
    ];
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
    if (typeof s.reviveTokens === "number") this.reviveTokens = s.reviveTokens;
    if (s.monster) this.monster = { ...this.monster, ...s.monster };
    if (s.players) {
      for (const p of s.players) {
        if (!this.players[p.id]) this.addPlayer(p);
        else Object.assign(this.players[p.id], { x: p.x, y: p.y, nickname: p.nickname, hp: p.hp, downed: p.downed });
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
    this._lastMover = me.id;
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
    this.tryRevive(me);
  }

  tryRevive(me) {
    if (this.reviveTokens <= 0) return;
    for (const p of Object.values(this.players)) {
      if (p.id !== me.id && p.downed && Math.max(Math.abs(p.x - me.x), Math.abs(p.y - me.y)) <= 1) {
        p.downed = false;
        p.hp = 1;
        this.reviveTokens--;
        this.emit("revive", { id: p.id, tokens: this.reviveTokens });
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

    // Pick the nearest unbroken part.
    const anchors = this.partAnchors();
    let target = null;
    let bd = Infinity;
    for (const a of anchors) {
      const part = m.parts.find((p) => p.id === a.id);
      if (!part || part.broken) continue;
      const dd = Math.max(Math.abs(me.x - a.x), Math.abs(me.y - a.y));
      if (dd < bd) {
        bd = dd;
        target = { a, part };
      }
    }
    if (!target) return;
    const { a, part } = target;

    part.hits.push({ by: me.id, t: now });
    part.hits = part.hits.filter((h) => now - h.t <= PART_WINDOW);
    const distinct = new Set(part.hits.map((h) => h.by)).size;
    const onlyOne = Object.keys(this.players).length <= 1;
    if (distinct < 2 && !onlyOne) {
      this.emit("partWait", { part: part.id });
      return;
    }

    // Damage calc.
    let dmg = cls.dmg;
    if (cls.id === "hammer" && part.kind === "legs") dmg = Math.round(dmg * 1.5);
    if (now < m.toppledUntil) dmg = Math.round(dmg * 1.5);
    if (this.weakness === "armor") {
      const vx = me.x - m.x;
      const vy = me.y - m.y;
      const front = vx * m.facing.x + vy * m.facing.y > 0;
      dmg = front ? Math.max(1, Math.round(dmg * 0.5)) : dmg * 2;
    }
    part.hp -= dmg;
    m.hp -= dmg;
    this.emit("partHit", { part: part.id, hp: part.hp, dmg, x: a.x, y: a.y });

    if (part.hp <= 0 && !part.broken) {
      part.broken = true;
      m.toppledUntil = now + TOPPLE_MS;
      m.hp -= 4; // topple bonus
      this.emit("topple", { part: part.id, x: m.x, y: m.y });
    }
    if (m.hp <= 0) this.end("win");
  }

  applyPartHit(partId, dmg) {
    const m = this.monster;
    if (!m) return;
    const part = m.parts.find((p) => p.id === partId);
    if (part) part.hp -= dmg;
    m.hp -= dmg;
    if (m.hp <= 0) this.end("win");
  }
  applyTopple(partId) {
    const m = this.monster;
    if (!m) return;
    const part = m.parts.find((p) => p.id === partId);
    if (part) part.broken = true;
    m.toppledUntil = Date.now() + TOPPLE_MS;
  }
  applyEnrage() {
    if (this.monster) this.monster.enraged = true;
  }
  applyRevive(id, tokens) {
    const p = this.players[id];
    if (p) {
      p.downed = false;
      p.hp = 1;
    }
    this.reviveTokens = tokens;
  }

  flare() {
    if (this.status !== "running") return;
    this.revealUntil = Date.now() + FLARE_MS;
    this.emit("flare", { until: this.revealUntil });
    if (this.monster) this.emit("monster", { x: this.monster.x, y: this.monster.y });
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

  updateAuthority(now) {
    if (this.status !== "running") return;
    const m = this.monster;
    if (!m) return;
    // Enrage.
    const threshold = this.weakness === "fear" ? 0.6 : 0.5;
    if (!m.enraged && m.hp <= m.maxHp * threshold) {
      m.enraged = true;
      this.emit("enrage");
    }
    if (now >= this._nextMove && now >= m.toppledUntil) {
      this._nextMove = now + (m.enraged ? MOVE_MS * 0.6 : MOVE_MS);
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
      let d = Math.abs(p.x - m.x) + Math.abs(p.y - m.y);
      if (this.weakness === "sound" && p.id === this._lastMover) d -= 100; // prioritize last mover
      if (d < bd) {
        bd = d;
        target = p;
      }
    }
    const dx = Math.sign(target.x - m.x);
    const dy = Math.sign(target.y - m.y);
    m.facing = { x: dx, y: dy };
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