// Canvas renderer: atmospheric fog-of-war main view + shared minimap.
import { TILE, idx } from "./dungeon.js";

const COLORS = {
  [TILE.WALL]: "#1b2340",
  [TILE.FLOOR]: "#2a3560",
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
    this.tile = Math.max(20, Math.floor(Math.min(this.viewW, this.viewH) / 11));
  }

  worldToScreen(x, y) {
    return { sx: (x - this.camX) * this.tile, sy: (y - this.camY) * this.tile };
  }
  screenToTile(px, py) {
    return { x: Math.floor(px / this.tile) + this.camX, y: Math.floor(py / this.tile) + this.camY };
  }

  addShake(v) {
    this.shake = Math.min(18, this.shake + v);
  }
  burst(x, y, color, count = 14) {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const s = 0.6 + Math.random() * 1.8;
      this.particles.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 1, color });
    }
  }

  draw(state) {
    const { dungeon, me, revealedLocal, revealedUnion, players, pings, stalker, stalkerVisible } = state;
    const ctx = this.ctx;
    const { w, h, tiles } = dungeon;
    this.t += 0.016;

    this.camX = me.x - Math.floor(this.viewW / this.tile / 2);
    this.camY = me.y - Math.floor(this.viewH / this.tile / 2);

    // Background.
    const bg = ctx.createLinearGradient(0, 0, 0, this.viewH);
    bg.addColorStop(0, "#070b16");
    bg.addColorStop(1, "#04060c");
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, this.viewW, this.viewH);

    ctx.save();
    if (this.shake > 0.2) {
      ctx.translate((Math.random() - 0.5) * this.shake, (Math.random() - 0.5) * this.shake);
      this.shake *= 0.88;
    }

    const x0 = Math.max(0, this.camX);
    const y0 = Math.max(0, this.camY);
    const x1 = Math.min(w, this.camX + Math.ceil(this.viewW / this.tile) + 1);
    const y1 = Math.min(h, this.camY + Math.ceil(this.viewH / this.tile) + 1);
    const T = this.tile;

    for (let y = y0; y < y1; y++) {
      for (let x = x0; x < x1; x++) {
        const i = idx(x, y, w);
        const isLocal = revealedLocal.has(i);
        const isUnion = revealedUnion.has(i);
        if (!isLocal && !isUnion) continue;
        const { sx, sy } = this.worldToScreen(x, y);
        const t = tiles[i];
        ctx.globalAlpha = isLocal ? 1 : 0.22;
        ctx.fillStyle = COLORS[t] || COLORS[TILE.WALL];
        ctx.fillRect(sx, sy, T, T);
        // Texture.
        if ((x * 13 + y * 7) % 3 === 0) {
          ctx.fillStyle = "rgba(255,255,255,.03)";
          ctx.fillRect(sx, sy, T, T);
        }
        if (t === TILE.WALL) {
          ctx.fillStyle = "rgba(0,0,0,.28)";
          ctx.fillRect(sx, sy, T, 3);
        }
        if (t === TILE.WATER) {
          ctx.fillStyle = "rgba(120,200,255,.08)";
          ctx.fillRect(sx, sy + (Math.sin(this.t * 2 + x) * 2 + 2), T, 2);
        }
        ctx.globalAlpha = 1;
      }
    }

    // Exit glow.
    {
      const i = idx(dungeon.exit.x, dungeon.exit.y, w);
      if (revealedUnion.has(i)) {
        const { sx, sy } = this.worldToScreen(dungeon.exit.x, dungeon.exit.y);
        const pulse = 0.5 + 0.5 * Math.sin(this.t * 3);
        ctx.save();
        ctx.shadowColor = "#7CFFB2";
        ctx.shadowBlur = 20 + pulse * 20;
        ctx.fillStyle = "#7CFFB2";
        ctx.fillRect(sx + 3, sy + 3, T - 6, T - 6);
        ctx.restore();
        ctx.strokeStyle = "rgba(124,255,178,.5)";
        ctx.strokeRect(sx + 1, sy + 1, T - 2, T - 2);
      }
    }

    // Relics.
    for (const r of dungeon.relics) {
      const i = idx(r.x, r.y, w);
      if (!revealedUnion.has(i) || state.collected?.has(r.id)) continue;
      const { sx, sy } = this.worldToScreen(r.x, r.y);
      const cx = sx + T / 2;
      const cy = sy + T / 2;
      const pulse = 0.5 + 0.5 * Math.sin(this.t * 4 + r.id);
      ctx.save();
      ctx.shadowColor = r.sealed ? "#b28dff" : "#ffd166";
      ctx.shadowBlur = 14 + pulse * 12;
      ctx.fillStyle = r.sealed ? "#b28dff" : "#ffd166";
      ctx.beginPath();
      ctx.arc(cx, cy, T * 0.26, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      if (r.sealed) {
        ctx.strokeStyle = "rgba(178,141,255,.8)";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(cx, cy, T * (0.4 + pulse * 0.06), 0, Math.PI * 2);
        ctx.stroke();
      }
    }

    // Other players.
    for (const p of Object.values(players)) {
      if (p.id === me.id) continue;
      const { sx, sy } = this.worldToScreen(p.x, p.y);
      ctx.globalAlpha = p.parked ? 0.3 : 1;
      ctx.save();
      ctx.shadowColor = p.color || "#5ad1ff";
      ctx.shadowBlur = 12;
      ctx.fillStyle = p.color || "#5ad1ff";
      ctx.beginPath();
      ctx.arc(sx + T / 2, sy + T / 2, T * 0.3, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      ctx.globalAlpha = 1;
      ctx.fillStyle = "#04121c";
      ctx.font = `bold ${Math.floor(T * 0.4)}px system-ui`;
      ctx.textAlign = "center";
      ctx.fillText((p.nickname || "?")[0].toUpperCase(), sx + T / 2, sy + T * 0.62);
    }

    // Stalker (only if the local player can see it).
    if (stalker && stalkerVisible) {
      const { sx, sy } = this.worldToScreen(stalker.x, stalker.y);
      const cx = sx + T / 2;
      const cy = sy + T / 2;
      const pulse = 0.5 + 0.5 * Math.sin(this.t * 8);
      ctx.save();
      ctx.shadowColor = "#ff2d55";
      ctx.shadowBlur = 25 + pulse * 25;
      ctx.fillStyle = "#ff2d55";
      ctx.beginPath();
      for (let k = 0; k < 10; k++) {
        const ang = (k / 10) * Math.PI * 2;
        const rad = T * (k % 2 ? 0.22 : 0.42) * (1 + pulse * 0.15);
        const px = cx + Math.cos(ang) * rad;
        const py = cy + Math.sin(ang) * rad;
        k ? ctx.lineTo(px, py) : ctx.moveTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = "#1a0008";
      ctx.beginPath();
      ctx.arc(cx, cy, T * 0.14, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Me (lantern).
    {
      const { sx, sy } = this.worldToScreen(me.x, me.y);
      ctx.save();
      ctx.shadowColor = "#7CFFB2";
      ctx.shadowBlur = 18;
      ctx.fillStyle = "#7CFFB2";
      ctx.beginPath();
      ctx.arc(sx + T / 2, sy + T / 2, T * 0.32, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      ctx.strokeStyle = "#04121c";
      ctx.lineWidth = 2;
      ctx.stroke();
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
    const light = ctx.createRadialGradient(mx, my, T, mx, my, Math.min(this.viewW, this.viewH) * 0.75);
    light.addColorStop(0, "rgba(0,0,0,0)");
    light.addColorStop(0.6, "rgba(0,0,0,0.35)");
    light.addColorStop(1, "rgba(0,0,0,0.82)");
    ctx.fillStyle = light;
    ctx.fillRect(0, 0, this.viewW, this.viewH);

    this.drawMinimap(state);
  }

  updateParticles(dt) {
    for (const p of this.particles) {
      p.x += p.vx * dt * 8;
      p.y += p.vy * dt * 8;
      p.life -= dt * 1.6;
    }
    this.particles = this.particles.filter((p) => p.life > 0);
  }

  drawMinimap({ dungeon, revealedUnion, players, me, stalker, stalkerVisible, collected }) {
    const { w, h, tiles } = dungeon;
    const scale = 3;
    if (this.mini.width !== w * scale) {
      this.mini.width = w * scale;
      this.mini.height = h * scale;
    }
    const m = this.mctx;
    m.clearRect(0, 0, this.mini.width, this.mini.height);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = idx(x, y, w);
        if (!revealedUnion.has(i)) continue;
        m.fillStyle = COLORS[tiles[i]] || COLORS[TILE.WALL];
        m.fillRect(x * scale, y * scale, scale, scale);
      }
    }
    for (const r of dungeon.relics) {
      if (collected?.has(r.id)) continue;
      m.fillStyle = r.sealed ? "#b28dff" : "#ffd166";
      m.fillRect(r.x * scale, r.y * scale, scale, scale);
    }
    if (stalker && stalkerVisible) {
      m.fillStyle = "#ff2d55";
      m.fillRect(stalker.x * scale - 1, stalker.y * scale - 1, scale + 2, scale + 2);
    }
    for (const p of Object.values(players)) {
      m.fillStyle = p.id === me.id ? "#7CFFB2" : p.color || "#5ad1ff";
      m.fillRect(p.x * scale - 1, p.y * scale - 1, scale + 2, scale + 2);
    }
  }
}