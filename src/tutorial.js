// First-run interactive tutorial over a tiny hand-built dungeon.
import { TILE, idx } from "./dungeon.js";

export function createTutorialDungeon() {
  const w = 16;
  const h = 16;
  const tiles = new Uint8Array(w * h); // border walls
  for (let y = 1; y < h - 1; y++)
    for (let x = 1; x < w - 1; x++) tiles[idx(x, y, w)] = TILE.FLOOR;

  const spawn = { x: 4, y: 4 };
  const exit = { x: 4, y: 9 };
  const relic = { id: 0, x: 6, y: 4, sealed: false };
  tiles[idx(exit.x, exit.y, w)] = TILE.EXIT;

  // A trap between spawn and the relic, to demonstrate traps.
  const traps = new Set([idx(5, 4, w)]);

  return { w, h, tiles, rooms: [], spawn, exit, relics: [relic], traps, seed: "tutorial" };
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
        return "You can only see a few tiles — the dark is unknown. Describe what you see to your team!";
      case 2:
        return "Red spike tiles are TRAPS. Stepping on one hurts the whole team's HP. Avoid them!";
      case 3:
        return "Grab the yellow RELIC. Purple relics are SEALED — they need 2 players standing close together.";
      case 4:
        return "A STALKER roams the dark. You can't see it when it's near you — your team must shout warnings!";
      case 5:
        return "All relics found? The green EXIT is open. Step on it to escape together.";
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
    else if (this.step === 1 && this.moves >= 2) this.step = 2;
    else if (this.step === 2 && this.moves >= 3) this.step = 3;
    else if (this.step === 3 && (g.collected.size >= 1 || this.moves >= 5)) this.step = 4;
    else if (this.step === 4 && this.moves >= 6) this.step = 5;

    if (this.step === 5 && g.status === "ended") return true;
    return false;
  }
}