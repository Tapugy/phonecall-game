// First-run interactive tutorial for Monster Hunt.
import { TILE, idx } from "./dungeon.js";

export function createTutorialDungeon() {
  const w = 16;
  const h = 16;
  const tiles = new Uint8Array(w * h);
  for (let y = 1; y < h - 1; y++)
    for (let x = 1; x < w - 1; x++) tiles[idx(x, y, w)] = TILE.FLOOR;
  const spawn = { x: 4, y: 4 };
  return { w, h, tiles, rooms: [], spawn, exit: { x: 4, y: 4 }, relics: [], traps: new Set(), seed: "tutorial" };
}

export class Tutorial {
  constructor() {
    this.step = 0;
    this.moves = 0;
    this.last = null;
    this.flared = false;
    this.hit = false;
  }

  caption() {
    switch (this.step) {
      case 0:
        return "You are a HUNTER. Move with the on-screen arrows, tap a tile, or press WASD / arrow keys.";
      case 1:
        return "A BEAST is near. Tap FLARE (or press F) to reveal it to the whole team!";
      case 2:
        return "Now ATTACK (or press Space). Get close and strike the beast to drain its HP.";
      case 3:
        return "If a hunter goes DOWN, stand next to them to REVIVE them. Stick together!";
      case 4:
        return "Keep attacking until the beast is slain. Slay it together to win!";
      default:
        return "";
    }
  }

  update(g) {
    const me = g.me();
    if (this.last && (me.x !== this.last.x || me.y !== this.last.y)) this.moves++;
    this.last = { x: me.x, y: me.y };
    if (g.revealUntil > Date.now()) this.flared = true;
    if (g.monster && g.monster.hp < g.monster.maxHp) this.hit = true;

    if (this.step === 0 && this.moves >= 1) this.step = 1;
    else if (this.step === 1 && this.flared) this.step = 2;
    else if (this.step === 2 && this.hit) this.step = 3;
    else if (this.step === 3 && this.moves >= 4) this.step = 4;

    if (this.step === 4 && g.status === "ended") return true;
    return false;
  }
}