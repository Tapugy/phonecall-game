// Regression / smoke tests. Zero-dependency, run with: npm test
import { generateDungeon, computeReveal, TILE, idx } from "../src/dungeon.js";
import { createTutorialDungeon } from "../src/tutorial.js";

let passed = 0;
let failed = 0;
const fails = [];

function ok(name, cond, detail = "") {
  if (cond) {
    passed++;
  } else {
    failed++;
    fails.push(`${name}${detail ? " — " + detail : ""}`);
  }
}

function reachable(d) {
  const { w, h, tiles, spawn, exit } = d;
  const seen = new Uint8Array(w * h);
  const q = [idx(spawn.x, spawn.y, w)];
  seen[q[0]] = 1;
  while (q.length) {
    const cur = q.pop();
    const cx = cur % w;
    const cy = (cur / w) | 0;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = cx + dx;
      const ny = cy + dy;
      if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
      const ni = idx(nx, ny, w);
      if (seen[ni]) continue;
      const t = tiles[ni];
      if (t === TILE.FLOOR || t === TILE.EXIT) {
        seen[ni] = 1;
        q.push(ni);
      }
    }
  }
  return seen;
}

const SEEDS = ["MAP-AAAA", "MAP-4F2K", "MAP-ZZZZ", "MAP-TEST", "hello"];
for (const seed of SEEDS) {
  const d = generateDungeon(seed, 4);

  // Determinism
  const d2 = generateDungeon(seed, 4);
  ok(`[${seed}] deterministic tiles`, Buffer.compare(Buffer.from(d.tiles), Buffer.from(d2.tiles)) === 0);
  ok(`[${seed}] deterministic relics`, JSON.stringify(d.relics) === JSON.stringify(d2.relics));

  // Spawn is walkable floor
  ok(`[${seed}] spawn is floor`, d.tiles[idx(d.spawn.x, d.spawn.y, d.w)] === TILE.FLOOR);

  // Exit present and distinct from spawn
  ok(`[${seed}] exit is EXIT tile`, d.tiles[idx(d.exit.x, d.exit.y, d.w)] === TILE.EXIT);
  ok(`[${seed}] exit != spawn`, d.exit.x !== d.spawn.x || d.exit.y !== d.spawn.y);

  // Relic count sane
  ok(`[${seed}] relic count`, d.relics.length >= 1 && d.relics.length <= 4, `got ${d.relics.length}`);

  // Traps never on reserved tiles
  const reserved = new Set([idx(d.spawn.x, d.spawn.y, d.w), idx(d.exit.x, d.exit.y, d.w)]);
  for (const r of d.relics) reserved.add(idx(r.x, r.y, d.w));
  let trapsOk = true;
  for (const t of d.traps) if (reserved.has(t)) trapsOk = false;
  ok(`[${seed}] traps off reserved`, trapsOk);

  // Exit reachable from spawn
  const seen = reachable(d);
  ok(`[${seed}] exit reachable`, seen[idx(d.exit.x, d.exit.y, d.w)] === 1);

  // Reveal non-empty and within radius
  const rev = computeReveal(d, d.spawn.x, d.spawn.y, 3);
  ok(`[${seed}] reveal non-empty`, rev.length > 0);
  ok(
    `[${seed}] reveal within radius`,
    rev.every((i) => {
      const x = i % d.w;
      const y = (i / d.w) | 0;
      return (x - d.spawn.x) ** 2 + (y - d.spawn.y) ** 2 <= 10 + 1;
    })
  );
}

// Different seeds should (almost always) differ
const a = generateDungeon("MAP-AAAA", 4);
const b = generateDungeon("MAP-BBBB", 4);
ok("different seeds differ", Buffer.compare(Buffer.from(a.tiles), Buffer.from(b.tiles)) !== 0);

// Tutorial dungeon sanity
{
  const t = createTutorialDungeon();
  ok("tutorial spawn is floor", t.tiles[idx(t.spawn.x, t.spawn.y, t.w)] === TILE.FLOOR);
  ok("tutorial exit is EXIT", t.tiles[idx(t.exit.x, t.exit.y, t.w)] === TILE.EXIT);
  ok("tutorial has 1 relic", t.relics.length === 1);
  const seen = reachable(t);
  ok("tutorial exit reachable", seen[idx(t.exit.x, t.exit.y, t.w)] === 1);
  ok(
    "tutorial relic reachable",
    seen[idx(t.relics[0].x, t.relics[0].y, t.w)] === 1
  );
}

console.log(`\n${passed} passed, ${failed} failed`);
if (failed) {
  console.error("FAILURES:\n" + fails.map((f) => "  - " + f).join("\n"));
  process.exit(1);
}
console.log("All smoke tests passed.");