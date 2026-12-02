// Seeded dungeon generation. Pure + deterministic: same seed => identical map.
import { makeRng, randInt, shuffle } from "./rng.js";

export const TILE = { WALL: 0, FLOOR: 1, WATER: 2, EXIT: 3 };

export function idx(x, y, w) {
  return y * w + x;
}

export function generateDungeon(seed, relicCount = 4) {
  const rng = makeRng(seed);
  const w = 48;
  const h = 48;
  const tiles = new Uint8Array(w * h); // default WALL (0)

  const rooms = [];
  const attempts = 60;
  const targetRooms = randInt(rng, 8, 12);
  for (let a = 0; a < attempts && rooms.length < targetRooms; a++) {
    const rw = randInt(rng, 5, 9);
    const rh = randInt(rng, 5, 9);
    const rx = randInt(rng, 1, w - rw - 1);
    const ry = randInt(rng, 1, h - rh - 1);
    const room = { x: rx, y: ry, w: rw, h: rh, cx: rx + (rw >> 1), cy: ry + (rh >> 1) };
    const overlaps = rooms.some(
      (r) => rx < r.x + r.w + 1 && rx + rw + 1 > r.x && ry < r.y + r.h + 1 && ry + rh + 1 > r.y
    );
    if (overlaps) continue;
    rooms.push(room);
    for (let y = ry; y < ry + rh; y++)
      for (let x = rx; x < rx + rw; x++) tiles[idx(x, y, w)] = TILE.FLOOR;
  }

  // Connect rooms in order with L-corridors.
  const carve = (x, y) => {
    if (x > 0 && y > 0 && x < w - 1 && y < h - 1 && tiles[idx(x, y, w)] === TILE.WALL)
      tiles[idx(x, y, w)] = TILE.FLOOR;
  };
  for (let i = 1; i < rooms.length; i++) {
    const a = rooms[i - 1];
    const b = rooms[i];
    let x = a.cx;
    let y = a.cy;
    while (x !== b.cx) {
      carve(x, y);
      x += Math.sign(b.cx - x);
    }
    while (y !== b.cy) {
      carve(x, y);
      y += Math.sign(b.cy - y);
    }
    carve(b.cx, b.cy);
  }

  const spawn = { x: rooms[0].cx, y: rooms[0].cy };

  // Exit = room farthest (euclidean) from spawn.
  let far = rooms[0];
  let best = -1;
  for (const r of rooms) {
    const d = (r.cx - spawn.x) ** 2 + (r.cy - spawn.y) ** 2;
    if (d > best) {
      best = d;
      far = r;
    }
  }
  const exit = { x: far.cx, y: far.cy };
  tiles[idx(exit.x, exit.y, w)] = TILE.EXIT;

  // Relics in distinct rooms, farthest-first, excluding spawn & exit rooms.
  const relicRooms = shuffle(
    rng,
    rooms.filter((r) => r !== rooms[0] && r !== far)
  ).sort((p, q) => {
    const dp = (p.cx - spawn.x) ** 2 + (p.cy - spawn.y) ** 2;
    const dq = (q.cx - spawn.x) ** 2 + (q.cy - spawn.y) ** 2;
    return dq - dp;
  });
  const relics = [];
  const n = Math.min(relicCount, relicRooms.length);
  for (let i = 0; i < n; i++) {
    relics.push({ id: i, x: relicRooms[i].cx, y: relicRooms[i].cy });
  }

  // Traps on random floor tiles away from spawn/exit/relics.
  const reserved = new Set([idx(spawn.x, spawn.y, w), idx(exit.x, exit.y, w)]);
  for (const r of relics) reserved.add(idx(r.x, r.y, w));
  const traps = new Set();
  const floorTiles = [];
  for (let y = 1; y < h - 1; y++)
    for (let x = 1; x < w - 1; x++) {
      const i = idx(x, y, w);
      if (tiles[i] === TILE.FLOOR && !reserved.has(i)) floorTiles.push(i);
    }
  const trapCount = Math.floor(floorTiles.length / 34);
  for (const i of shuffle(rng, floorTiles).slice(0, trapCount)) traps.add(i);

  return { w, h, tiles, rooms, spawn, exit, relics, traps, seed };
}

// Reveal radius with simple line-of-sight (Bresenham) blocked by walls.
export function computeReveal(dungeon, px, py, radius = 3) {
  const { w, h, tiles } = dungeon;
  const out = [];
  const inRadius = (x, y) => x >= 0 && y >= 0 && x < w && y < h;
  for (let y = py - radius; y <= py + radius; y++) {
    for (let x = px - radius; x <= px + radius; x++) {
      if (!inRadius(x, y)) continue;
      const dx = x - px;
      const dy = y - py;
      if (dx * dx + dy * dy > radius * radius + 1) continue;
      if (lineOfSight(tiles, w, px, py, x, y)) out.push(idx(x, y, w));
    }
  }
  return out;
}

function lineOfSight(tiles, w, x0, y0, x1, y1) {
  let dx = Math.abs(x1 - x0);
  let dy = Math.abs(y1 - y0);
  let sx = x0 < x1 ? 1 : -1;
  let sy = y0 < y1 ? 1 : -1;
  let err = dx - dy;
  let x = x0;
  let y = y0;
  while (true) {
    if (x === x1 && y === y1) return true;
    if (!(x === x0 && y === y0) && tiles[y * w + x] === TILE.WALL) return false;
    const e2 = 2 * err;
    if (e2 > -dy) {
      err -= dy;
      x += sx;
    }
    if (e2 < dx) {
      err += dx;
      y += sy;
    }
  }
}