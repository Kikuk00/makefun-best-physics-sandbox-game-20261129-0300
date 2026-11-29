// Bridgewright — input: mouse, touch and keyboard on the canvas.
// One job: turn raw pointer and key events into Toolbelt calls and game commands.
// No simulation logic here; main.js owns what each command does.

export class Input {
  constructor(canvas, hooks) {
    this.canvas = canvas;
    this.hooks = hooks; // { press, move, release, key }
    this.down = false;
    this.bind();
  }

  /** Canvas coordinates of a pointer event (the canvas is 1280x800 logical). */
  point(event) {
    const rect = this.canvas.getBoundingClientRect();
    return {
      x: ((event.clientX - rect.left) / rect.width) * this.canvas.width,
      y: ((event.clientY - rect.top) / rect.height) * this.canvas.height,
    };
  }

  bind() {
    this.canvas.addEventListener('pointerdown', (event) => {
      event.preventDefault();
      this.canvas.setPointerCapture(event.pointerId);
      this.down = true;
      const p = this.point(event);
      this.hooks.press(p.x, p.y);
    });
    this.canvas.addEventListener('pointermove', (event) => {
      const p = this.point(event);
      if (this.down) this.hooks.move(p.x, p.y, true);
      else this.hooks.move(p.x, p.y, false);
    });
    const up = (event) => {
      if (!this.down) return;
      this.down = false;
      const p = this.point(event);
      this.hooks.release(p.x, p.y);
    };
    this.canvas.addEventListener('pointerup', up);
    this.canvas.addEventListener('pointercancel', () => {
      this.down = false;
      this.hooks.cancel();
    });
    window.addEventListener('keydown', (event) => {
      if (event.target && (event.target.tagName === 'INPUT' || event.target.tagName === 'SELECT')) return;
      this.hooks.key(event.key.toLowerCase(), event);
    });
  }
}
