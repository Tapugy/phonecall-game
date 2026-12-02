// Screen router + small DOM helpers.
export const $ = (sel) => document.querySelector(sel);

export function show(id) {
  document.querySelectorAll(".screen").forEach((s) => s.classList.remove("active"));
  $(`#screen-${id}`).classList.add("active");
}

export function setMsg(id, text) {
  const el = $(id);
  if (el) el.textContent = text || "";
}

export function renderRoster(roster, localId) {
  const ul = $("#roster");
  ul.innerHTML = "";
  for (const p of roster) {
    const li = document.createElement("li");
    const name = document.createElement("span");
    name.textContent = p.nickname + (p.id === localId ? " (you)" : "");
    const tag = document.createElement("span");
    if (p.isHost) {
      tag.className = "host";
      tag.textContent = "HOST";
    }
    li.append(name, tag);
    ul.append(li);
  }
}

export function setObjective(text) {
  const el = $("#objective");
  if (el && el.textContent !== text) el.textContent = text || "";
}

export function setHud({ relics, relicTotal, collapse, remainingMs }) {
  $("#hud-relics").textContent = `Relics ${relics}/${relicTotal}`;
  $("#hud-collapse").textContent = `Collapse ${collapse}`;
  const s = Math.ceil(remainingMs / 1000);
  $("#hud-timer").textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

export function showSummary(stats, reason, seed) {
  const titles = { win: "You Escaped!", collapse: "The Dungeon Collapsed", timeout: "Time's Up" };
  $("#summary-title").textContent = titles[reason] || "Run Complete";
  const box = $("#summary-stats");
  box.innerHTML = `
    <div><span>Mapped</span><b>${stats.mapped}%</b></div>
    <div><span>Relics</span><b>${stats.relics}/${stats.relicTotal}</b></div>
    <div><span>Traps hit</span><b>${stats.collapse}</b></div>
    <div><span>Time</span><b>${Math.round(stats.ms / 1000)}s</b></div>`;
  const seedEl = $("#summary-seed");
  if (seedEl) seedEl.textContent = seed ? `Seed: ${seed}` : "";
  const copyBtn = $("#btn-copy-seed");
  if (copyBtn) copyBtn.style.display = seed ? "block" : "none";
}