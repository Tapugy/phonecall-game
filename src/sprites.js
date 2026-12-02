// Pixel-art sprites defined as character maps + palettes.
// '.' = transparent. Each sprite is drawn scaled to a tile.

export const HUNTER = [
  "....kkkk....",
  "...kaaaak...",
  "..kaaaaaak..",
  "..kaseesak..",
  "..kaaaaaak..",
  "...kaaaak...",
  "..kkaaaakk..",
  ".kwwwwwwwwk.",
  "..kwwwwwwk..",
  "...kwwwwk...",
  "...kb..bk...",
  "..kk....kk..",
];

export const HUNTER_PALETTE = {
  k: "#0a0a12",
  a: "#5ad1ff", // tinted per class
  s: "#f2c9a0",
  e: "#0a0a12",
  w: "#cfd6e6",
  b: "#2a1a10",
};

export const MONSTER = [
  "..h........h..",
  "..hh......hh..",
  "..khkkkkkkhk..",
  ".kkmmmmmmmmkk.",
  ".kmmmmmmmmmmk.",
  "kmmmeemmeemmk.",
  "kmmmeemmeemmk.",
  "kmmmmmmmmmmmmk",
  "kmmmmddddmmmmk",
  ".kmmmddddmmmk.",
  ".kmmmmmmmmmmk.",
  "..kmmmmmmmmk..",
  "..kmmkmmkmmk..",
  ".kcck.kk.kcck.",
  "..............",
  "..............",
];

export const MONSTER_PALETTE = {
  h: "#e8e0c8",
  k: "#0a0a12",
  m: "#7a2b3a",
  e: "#ffd23f",
  d: "#3a1620",
  c: "#e8e0c8",
};

export function drawSprite(ctx, sprite, palette, px, py, size) {
  const w = sprite[0].length;
  const h = sprite.length;
  const pw = size / w;
  const ph = size / h;
  for (let y = 0; y < h; y++) {
    const row = sprite[y];
    for (let x = 0; x < w; x++) {
      const ch = row[x];
      if (ch === ".") continue;
      const color = palette[ch];
      if (!color) continue;
      ctx.fillStyle = color;
      ctx.fillRect(px + x * pw, py + y * ph, Math.ceil(pw), Math.ceil(ph));
    }
  }
}