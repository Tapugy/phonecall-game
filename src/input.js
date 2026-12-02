// Tap-to-move, D-pad, and keyboard input. Emits intent callbacks; no game logic.
export class Input {
  constructor(renderer, handlers) {
    this.r = renderer;
    this.h = handlers;
    this.bindBoard();
    this.bindDpad();
    this.bindKeyboard();
  }

  bindBoard() {
    const b = this.r.board;
    const onTap = (e) => {
      const rect = b.getBoundingClientRect();
      const t = this.r.screenToTile(e.clientX - rect.left, e.clientY - rect.top);
      this.h.onTapTile(t.x, t.y);
    };
    b.addEventListener("pointerdown", onTap);
  }

  bindDpad() {
    document.querySelectorAll(".dbtn").forEach((btn) => {
      const dir = btn.dataset.dir;
      const fire = (e) => {
        e.preventDefault();
        this.h.onDir(dir);
      };
      btn.addEventListener("pointerdown", fire);
      // Fallback for browsers that swallow pointerdown.
      btn.addEventListener("click", (e) => {
        e.preventDefault();
        this.h.onDir(dir);
      });
    });
  }

  bindKeyboard() {
    const map = {
      ArrowUp: "up",
      ArrowDown: "down",
      ArrowLeft: "left",
      ArrowRight: "right",
      w: "up",
      a: "left",
      s: "down",
      d: "right",
      W: "up",
      A: "left",
      S: "down",
      D: "right",
    };
    window.addEventListener("keydown", (e) => {
      if (e.key === " " || e.key === "Spacebar") {
        e.preventDefault();
        this.h.onAttack && this.h.onAttack();
        return;
      }
      if (e.key === "f" || e.key === "F") {
        e.preventDefault();
        this.h.onFlare && this.h.onFlare();
        return;
      }
      const dir = map[e.key];
      if (!dir) return;
      e.preventDefault();
      this.h.onDir(dir);
    });
  }
}