// Two-client E2E sync test. Requires: playwright, a running static server,
// and Supabase configured in config.js (or SUPABASE_URL/KEY env).
// Run: BASE_URL=http://localhost:8123 node tests/e2e-sync.mjs
import { chromium } from "playwright";

const BASE = process.env.BASE_URL || "http://localhost:8123";
const results = [];
const ok = (name, cond, detail = "") => results.push({ name, cond, detail });

function canvasHash(page) {
  return page.evaluate(() => {
    const c = document.getElementById("minimap");
    const d = c.getContext("2d").getImageData(0, 0, c.width, c.height).data;
    let h = 0;
    for (let i = 0; i < d.length; i += 97) h = (h * 31 + d[i]) >>> 0;
    return h;
  });
}

const browser = await chromium.launch();
const ctxA = await browser.newContext();
const ctxB = await browser.newContext();
const A = await ctxA.newPage();
const B = await ctxB.newPage();

try {
  // Host creates a room.
  await A.goto(BASE);
  await A.fill("#nickname", "Host");
  await A.click("#btn-create");
  await A.waitForSelector("#screen-lobby.active");
  const code = (await A.textContent("#lobby-code")).trim();
  ok("host got a code", /^MAP-/.test(code), code);

  // Guest joins by code.
  await B.goto(BASE);
  await B.fill("#nickname", "Guest");
  await B.fill("#join-code", code);
  await B.click("#btn-join");
  await B.waitForSelector("#screen-lobby.active");

  // Host starts.
  await A.click("#btn-start");
  await A.waitForSelector("#screen-game.active");
  await B.waitForSelector("#screen-game.active");
  ok("both reached game", true);

  // Shared reveal grows on both after a move.
  const beforeA = await canvasHash(A);
  const beforeB = await canvasHash(B);
  await A.click('.dbtn[data-dir="right"]');
  await A.waitForTimeout(400);
  const afterA = await canvasHash(A);
  const afterB = await canvasHash(B);
  ok("host minimap changed", beforeA !== afterA);
  ok("guest saw shared reveal", beforeB !== afterB, `${beforeB} -> ${afterB}`);

  // Objective banner is present.
  ok("objective banner", (await A.textContent("#objective")).length > 0);
} catch (e) {
  ok("no exception", false, String(e));
} finally {
  await browser.close();
}

const failed = results.filter((r) => !r.cond);
for (const r of results) console.log(`${r.cond ? "PASS" : "FAIL"}  ${r.name}${r.detail ? "  (" + r.detail + ")" : ""}`);
console.log(`\n${results.length - failed.length} passed, ${failed.length} failed`);
process.exit(failed.length ? 1 : 0);