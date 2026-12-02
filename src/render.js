// Canvas renderer: fog-of-war main view + shared minimap.
import { TILE, idx } from "./dungeon.js";

const COLORS = {
  [TILE.WALL]: "#232b45",
  [TILE.FLOOR]: "#2f3a5c",
  [TILE.WATER]: "#1d3b6b",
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
    return {
      sx: (x - this.camX) * this.tile,
      sy: (y - this.camY) * this.tile,
    };
  }

  screenToTile(px, py) {
    return {
      x: Math.floor(px / this.tile) + this.camX,
      y: Math.floor(py / this.tile) + this.camY,
    };
  }

  draw(state) {
    const { dungeon, me, revealedLocal, revealedUnion, players, pings } = state;
    const ctx = this.ctx;
    const { w, h, tiles } = dungeon;

    // Camera centers on local avatar.
    this.camX = me.x - Math.floor(this.viewW / this.tile / 2);
    this.camY = me.y - Math.floor(this.viewH / this.tile / 2);

    ctx.fillStyle = "#05070d";
    ctx.fillRect(0, 0, this.viewW, this.viewH);

    const x0 = Math.max(0, this.camX);
    const y0 = Math.max(0, this.camY);
    const x1 = Math.min(w, this.camX + Math.ceil(this.viewW / this.tile) + 1);
    const y1 = Math.min(h, this.camY + Math.ceil(this.viewH / this.tile) + 1);

    for (let y = y0; y < y1; y++) {
      for (let x = x0; x < x1; x++) {
        const i = idx(x, y, w);
        const { sx, sy } = this.worldToScreen(x, y);
        const isLocal = revealedLocal.has(i);
        const isUnion = revealedUnion.has(i);
        if (!isLocal && !isUnion) continue; // unseen = void

        ctx.globalAlpha = isLocal ? 1 : 0.28;
        ctx.fillStyle = COLORS[tiles[i]] || COLORS[TILE.WALL];
        ctx.fillRect(sx, sy, this.tile, this.tile);

        if (tiles[i] === TILE.WALL) {
          ctx.fillStyle = "rgba(0,0,0,.25)";
          ctx.fillRect(sx, sy, this.tile, 2);
        }
        ctx.globalAlpha = 1;
      }
    }

    // Relics (only if their tile is known).
    for (const r of dungeon.relics) {
      const i = idx(r.x, r.y, w);
      if (!revealedUnion.has(i)) continue;
      const { sx, sy } = this.worldToScreen(r.x, r.y);
      ctx.fillStyle = "#ffd166";
      ctx.beginPath();
      ctx.arc(sx + this.tile / 2, sy + this.tile / 2, this.tile * 0.28, 0, Math.PI * 2);
      ctx.fill();
    }

    // Other players.
    for (const p of Object.values(players)) {
      if (p.id === me.id) continue;
      const { sx, sy } = this.worldToScreen(p.x, p.y);
      ctx.globalAlpha = p.parked ? 0.35 : 1;
      ctx.fillStyle = p.color || "#5ad1ff";
      ctx.beginPath();
      ctx.arc(sx + this.tile / 2, sy + this.tile / 2, this.tile * 0.32, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
      ctx.fillStyle = "#04121c";
      ctx.font = `bold ${Math.floor(this.tile * 0.4)}px system-ui`;
      ctx.textAlign = "center";
      ctx.fillText((p.nickname || "?")[0].toUpperCase(), sx + this.tile / 2, sy + this.tile * 0.62);
    }

    // Me.
    {
      const { sx, sy } = this.worldToScreen(me.x, me.y);
      ctx.fillStyle = "#7CFFB2";
      ctx.beginPath();
      ctx.arc(sx + this.tile / 2, sy + this.tile / 2, this.tile * 0.34, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "#04121c";
      ctx.lineWidth = 2;
      ctx.stroke();
    }

    // Pings.
    for (const ping of pings) {
      const { sx, sy } = this.worldToScreen(ping.x, ping.y);
      ctx.strokeStyle = "#ffd166";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(sx + this.tile / 2, sy + this.tile / 2, this.tile * (0.4 + 0.1 * Math.sin(Date.now() / 200)), 0, Math.PI * 2);
      ctx.stroke();
    }

    this.drawMinimap(state);
  }

  drawMinimap({ dungeon, revealedUnion, players, me }) {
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
    for (const p of Object.values(players)) {
      m.fillStyle = p.id === me.id ? "#7CFFB2" : p.color || "#5ad1ff";
      m.fillRect(p.x * scale - 1, p.y * scale - 1, scale + 2, scale + 2);
    }
  }
}