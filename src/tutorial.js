// First-run interactive tutorial over a tiny hand-built dungeon.
import { TILE, idx } from "./dungeon.js";

export function createTutorialDungeon() {
  const w = 16;
  const h = 16;
  const tiles = new Uint8Array(w * h); // border walls
  for (let y = 1; y < h - 1; y++)
    for (let x = 1; x < w - 1; x++) tiles[idx(x, y, w)] = TILE.FLOOR;

  const spawn = { x: 4, y: 4 };
  const exit = { x: 4, y: 8 };
  const relic = { id: 0, x: 6, y: 4 };
  tiles[idx(exit.x, exit.y, w)] = TILE.EXIT;

  return { w, h, tiles, rooms: [], spawn, exit, relics: [relic], traps: new Set(), seed: "tutorial" };
}

export class Tutorial {
  constructor() {
    this.step = 0;
    this.moves = 0;
    this.last = null;
    this.t0 = Date.now();
  }

  caption() {
    switch (this.step) {
      case 0:
        return "This green dot is you. Move with the on-screen arrows, tap a tile, or press WASD / arrow keys.";
      case 1:
        return "You can only see a few tiles — the dark is unknown. Tell your team what you see!";
      case 2:
        return "Walk onto the glowing yellow relic to collect it.";
      case 3:
        return "Got it! Now step on the green exit tile to escape.";
      default:
        return "";
    }
  }

  // Returns true when the tutorial is finished.
  update(g) {
    const me = g.me();
    if (this.last && (me.x !== this.last.x || me.y !== this.last.y)) {
      this.moves++;
      this.last = { x: me.x, y: me.y };
    } else if (!this.last) {
      this.last = { x: me.x, y: me.y };
    }

    if (this.step === 0 && this.moves >= 1) this.step = 1;
    else if (this.step === 1 && (this.moves >= 2 || Date.now() - this.t0 > 6000)) this.step = 2;
    else if (this.step === 2 && g.collected.size >= 1) this.step = 3;

    if (this.step === 3 && g.status === "ended") return true;
    return false;
  }
}