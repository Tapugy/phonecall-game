// Tap-to-move + D-pad input. Emits intent callbacks; no game logic here.
export class Input {
  constructor(renderer, handlers) {
    this.r = renderer;
    this.h = handlers;
    this.bindBoard();
    this.bindDpad();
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
    });
  }
}