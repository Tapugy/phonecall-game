// Canvas renderer: atmospheric fog-of-war + pixel-art hunters and beast.
import { TILE, idx } from "./dungeon.js";
import { HUNTER, HUNTER_PALETTE, MONSTER, MONSTER_PALETTE, drawSprite } from "./sprites.js";

const COLORS = {
  [TILE.WALL]: "#20264a",
  [TILE.FLOOR]: "#2f3a63",
  [TILE.WATER]: "#16305e",
  [TILE.EXIT]: "#7CFFB2",
};

export class Renderer {
  constructor(board, minimap) {
    this.board = board;
    this.ctx = board.getContext("2d");
    this.mini = minimap;
    this.mctx = minimap.getContext("2d", { willReadFrequently: true });
    this.tile = 24;
    this.camX = 0;
    this.camY = 0;
    this.particles = [];
    this.shake = 0;
    this.t = 0;
  }

  resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.board.width = Math.floor(window.innerWidth * dpr);
    this.board.height = Math.floor(window.innerHeight * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.viewW = window.innerWidth;
    this.viewH = window.innerHeight;
    this.tile = Math.max(22, Math.floor(Math.min(this.viewW, this.viewH) / 10));
  }

  worldToScreen(x, y) {
    return { sx: (x - this.camX) * this.tile, sy: (y - this.camY) * this.tile };
  }
  screenToTile(px, py) {
    return { x: Math.floor(px / this.tile) + this.camX, y: Math.floor(py / this.tile) + this.camY };
  }
  addShake(v) {
    this.shake = Math.min(20, this.shake + v);
  }
  burst(x, y, color, count = 16) {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const s = 0.6 + Math.random() * 2;
      this.particles.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 1, color });
    }
  }
  updateParticles(dt) {
    for (const p of this.particles) {
      p.x += p.vx * dt * 8;
      p.y += p.vy * dt * 8;
      p.life -= dt * 1.6;
    }
    this.particles = this.particles.filter((p) => p.life > 0);
  }

  draw(state) {
    const { dungeon, me, revealedLocal, revealedUnion, players, pings, monster, monsterVisible, revealUntil } = state;
    const ctx = this.ctx;
    const { w, h, tiles } = dungeon;
    this.t += 0.016;
    const T = this.tile;

    this.camX = me.x - Math.floor(this.viewW / T / 2);
    this.camY = me.y - Math.floor(this.viewH / T / 2);

    const bg = ctx.createLinearGradient(0, 0, 0, this.viewH);
    bg.addColorStop(0, "#0a0f1e");
    bg.addColorStop(1, "#05070f");
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, this.viewW, this.viewH);

    ctx.save();
    if (this.shake > 0.2) {
      ctx.translate((Math.random() - 0.5) * this.shake, (Math.random() - 0.5) * this.shake);
      this.shake *= 0.88;
    }

    const x0 = Math.max(0, this.camX);
    const y0 = Math.max(0, this.camY);
    const x1 = Math.min(w, this.camX + Math.ceil(this.viewW / T) + 1);
    const y1 = Math.min(h, this.camY + Math.ceil(this.viewH / T) + 1);

    for (let y = y0; y < y1; y++) {
      for (let x = x0; x < x1; x++) {
        const i = idx(x, y, w);
        const isLocal = revealedLocal.has(i);
        const isUnion = revealedUnion.has(i);
        if (!isLocal && !isUnion) continue;
        const { sx, sy } = this.worldToScreen(x, y);
        const t = tiles[i];
        ctx.globalAlpha = isLocal ? 1 : 0.2;
        ctx.fillStyle = COLORS[t] || COLORS[TILE.WALL];
        ctx.fillRect(sx, sy, T, T);

        if (t === TILE.FLOOR) {
          // stone speckle
          if ((x * 7 + y * 13) % 4 === 0) {
            ctx.fillStyle = "rgba(255,255,255,.05)";
            ctx.fillRect(sx + (x % T), sy + (y % T), 3, 3);
          }
          ctx.strokeStyle = "rgba(0,0,0,.18)";
          ctx.strokeRect(sx + 0.5, sy + 0.5, T - 1, T - 1);
        } else if (t === TILE.WALL) {
          // brick rows
          ctx.fillStyle = "rgba(0,0,0,.25)";
          ctx.fillRect(sx, sy + T / 2, T, 2);
          ctx.fillRect(sx + (y % 2 ? T / 3 : T / 2), sy, 2, T / 2);
          ctx.fillRect(sx + (y % 2 ? T / 2 : T / 3), sy + T / 2, 2, T / 2);
        } else if (t === TILE.WATER) {
          ctx.fillStyle = "rgba(120,200,255,.1)";
          ctx.fillRect(sx, sy + (Math.sin(this.t * 2 + x) * 2 + T / 2), T, 2);
        } else if (t === TILE.EXIT) {
          ctx.fillStyle = "#7CFFB2";
          ctx.fillRect(sx + 2, sy + 2, T - 4, T - 4);
        }
        ctx.globalAlpha = 1;
      }
    }

    // Flare marker.
    if (monster && Date.now() < revealUntil) {
      const { sx, sy } = this.worldToScreen(monster.x, monster.y);
      const p = 0.5 + 0.5 * Math.sin(this.t * 6);
      ctx.strokeStyle = `rgba(255,210,63,${0.4 + p * 0.4})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(sx + T / 2, sy + T / 2, T * (1.1 + p * 0.2), 0, Math.PI * 2);
      ctx.stroke();
    }

    // Monster.
    if (monster && monsterVisible) {
      const { sx, sy } = this.worldToScreen(monster.x, monster.y);
      const size = T * 1.7;
      ctx.save();
      if (monster.enraged) {
        ctx.shadowColor = "#ff2d55";
        ctx.shadowBlur = 30;
      } else {
        ctx.shadowColor = "#ff2d55";
        ctx.shadowBlur = 18;
      }
      drawSprite(ctx, MONSTER, MONSTER_PALETTE, sx + T / 2 - size / 2, sy + T / 2 - size / 2, size);
      ctx.restore();
      // HP bar above beast.
      const bw = T * 1.6;
      const bx = sx + T / 2 - bw / 2;
      const by = sy - T * 0.5;
      ctx.fillStyle = "rgba(0,0,0,.6)";
      ctx.fillRect(bx, by, bw, 5);
      ctx.fillStyle = monster.enraged ? "#ff2d55" : "#ff6b3d";
      ctx.fillRect(bx, by, bw * Math.max(0, monster.hp / monster.maxHp), 5);
      // Part pips.
      if (monster.parts) {
        const pw = bw / monster.parts.length;
        monster.parts.forEach((part, i) => {
          const px = bx + i * pw;
          const py = by + 7;
          ctx.fillStyle = "rgba(0,0,0,.6)";
          ctx.fillRect(px, py, pw - 2, 4);
          ctx.fillStyle = part.broken ? "#555" : part.kind === "legs" ? "#ffd166" : "#7CFFB2";
          ctx.fillRect(px, py, (pw - 2) * Math.max(0, part.hp / part.maxHp), 4);
        });
      }
      if (Date.now() < monster.toppledUntil) {
        ctx.fillStyle = "#ffd166";
        ctx.font = `bold ${Math.floor(T * 0.5)}px system-ui`;
        ctx.textAlign = "center";
        ctx.fillText("TOPPLED!", sx + T / 2, sy - T * 0.9);
      }
    }

    // Hunters.
    for (const p of Object.values(players)) {
      const { sx, sy } = this.worldToScreen(p.x, p.y);
      const size = T * 1.1;
      const pal = { ...HUNTER_PALETTE, a: p.downed ? "#555" : p.color };
      ctx.globalAlpha = p.downed ? 0.5 : p.parked ? 0.3 : 1;
      drawSprite(ctx, HUNTER, pal, sx + T / 2 - size / 2, sy + T / 2 - size / 2, size);
      ctx.globalAlpha = 1;
      if (p.downed) {
        ctx.fillStyle = "#ff5d6c";
        ctx.font = `bold ${Math.floor(T * 0.5)}px system-ui`;
        ctx.textAlign = "center";
        ctx.fillText("DOWN", sx + T / 2, sy - 2);
      }
    }

    // Particles.
    for (const pt of this.particles) {
      const { sx, sy } = this.worldToScreen(pt.x, pt.y);
      ctx.globalAlpha = Math.max(0, pt.life);
      ctx.fillStyle = pt.color;
      ctx.fillRect(sx + T / 2 + pt.vx * 4, sy + T / 2 + pt.vy * 4, 3, 3);
    }
    ctx.globalAlpha = 1;

    // Pings.
    for (const ping of pings) {
      const { sx, sy } = this.worldToScreen(ping.x, ping.y);
      ctx.strokeStyle = "#ffd166";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(sx + T / 2, sy + T / 2, T * (0.4 + 0.1 * Math.sin(this.t * 6)), 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.restore();

    // Lantern light + vignette.
    const mx = (me.x - this.camX) * T + T / 2;
    const my = (me.y - this.camY) * T + T / 2;
    const light = ctx.createRadialGradient(mx, my, T, mx, my, Math.min(this.viewW, this.viewH) * 0.8);
    light.addColorStop(0, "rgba(0,0,0,0)");
    light.addColorStop(0.55, "rgba(0,0,0,0.3)");
    light.addColorStop(1, "rgba(0,0,0,0.85)");
    ctx.fillStyle = light;
    ctx.fillRect(0, 0, this.viewW, this.viewH);

    this.drawMinimap(state);
  }

  drawMinimap({ dungeon, revealedUnion, players, me, monster, monsterVisible }) {
    const { w, h, tiles } = dungeon;
    const scale = 3;
    if (this.mini.width !== w * scale) {
      this.mini.width = w * scale;
      this.mini.height = h * scale;
    }
    const m = this.mctx;
    m.clearRect(0, 0, this.mini.width, this.mini.height);
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const i = idx(x, y, w);
        if (!revealedUnion.has(i)) continue;
        m.fillStyle = COLORS[tiles[i]] || COLORS[TILE.WALL];
        m.fillRect(x * scale, y * scale, scale, scale);
      }
    if (monster && (monsterVisible || me.tracker)) {
      m.fillStyle = "#ff2d55";
      m.fillRect(monster.x * scale - 1, monster.y * scale - 1, scale + 2, scale + 2);
    }
    for (const p of Object.values(players)) {
      m.fillStyle = p.downed ? "#555" : p.id === me.id ? "#7CFFB2" : p.color;
      m.fillRect(p.x * scale - 1, p.y * scale - 1, scale + 2, scale + 2);
    }
  }
}