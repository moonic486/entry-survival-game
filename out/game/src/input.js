// Keyboard and mouse, kept as plain state the game reads each frame: WASD or the arrow keys to
// walk, the pointer to gather and build, and one-shot presses for eating, crafting and restarting.
export class Input {
  constructor(canvas) {
    this.canvas = canvas;
    this.keys = new Set();
    this.pressed = new Set();
    this.pointer = { x: -100, y: -100, down: false, inside: false };
    this.clicks = [];
    this.bind();
  }

  bind() {
    window.addEventListener('keydown', (event) => {
      if (event.repeat) return;
      const code = event.code;
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyE', 'KeyF', 'KeyC', 'KeyR', 'Escape', 'Enter'].includes(code)) {
        event.preventDefault();
      }
      this.keys.add(code);
      this.pressed.add(code);
    });
    window.addEventListener('keyup', (event) => {
      this.keys.delete(event.code);
    });
    window.addEventListener('blur', () => {
      this.keys.clear();
      this.pointer.down = false;
    });
    const update = (event) => {
      const rect = this.canvas.getBoundingClientRect();
      this.pointer.x = event.clientX - rect.left;
      this.pointer.y = event.clientY - rect.top;
      this.pointer.inside = true;
    };
    window.addEventListener('mousemove', update);
    window.addEventListener('mousedown', (event) => {
      update(event);
      this.pointer.down = true;
      this.clicks.push({ x: this.pointer.x, y: this.pointer.y, button: event.button });
    });
    window.addEventListener('mouseup', () => {
      this.pointer.down = false;
    });
    window.addEventListener('mouseleave', () => {
      this.pointer.inside = false;
    });
    window.addEventListener('contextmenu', (event) => event.preventDefault());
  }

  /** One frame's worth of clicks; the game empties the list as it handles them. */
  takeClicks() {
    const list = this.clicks;
    this.clicks = [];
    return list;
  }

  wasPressed(...codes) {
    return codes.some((code) => this.pressed.has(code));
  }

  isDown(...codes) {
    return codes.some((code) => this.keys.has(code));
  }

  /** Movement direction in -1..1 on each axis. */
  axis() {
    let x = 0;
    let y = 0;
    if (this.isDown('KeyA', 'ArrowLeft')) x -= 1;
    if (this.isDown('KeyD', 'ArrowRight')) x += 1;
    if (this.isDown('KeyW', 'ArrowUp')) y -= 1;
    if (this.isDown('KeyS', 'ArrowDown')) y += 1;
    return { x, y };
  }

  endFrame() {
    this.pressed.clear();
  }
}
