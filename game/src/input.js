// input.js — keyboard and mouse, kept as plain state the game loop reads.
// No game logic lives here, only "what is the player holding right now".

export class Input {
  constructor(canvas) {
    this.keys = new Set();
    this.mouseX = 0;
    this.mouseY = 0;
    this.mouseDown = false;
    // A click the game has not consumed yet (screen coords, canvas space).
    this.clicked = null;
    this.wheelDelta = 0;
    // Edge-triggered keys: pressed once, consumed by the game loop.
    this.pressedKeys = new Set();
    this.canvas = canvas;

    window.addEventListener('keydown', (event) => {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(event.key)) {
        event.preventDefault();
      }
      if (!event.repeat) this.pressedKeys.add(event.key.toLowerCase());
      this.keys.add(event.key.toLowerCase());
    });
    window.addEventListener('keyup', (event) => {
      this.keys.delete(event.key.toLowerCase());
    });
    window.addEventListener('blur', () => {
      this.keys.clear();
    });

    canvas.addEventListener('mousemove', (event) => {
      const rect = canvas.getBoundingClientRect();
      this.mouseX = (event.clientX - rect.left) * (canvas.width / rect.width);
      this.mouseY = (event.clientY - rect.top) * (canvas.height / rect.height);
    });
    canvas.addEventListener('mousedown', (event) => {
      this.mouseDown = true;
      const rect = canvas.getBoundingClientRect();
      this.clicked = {
        x: (event.clientX - rect.left) * (canvas.width / rect.width),
        y: (event.clientY - rect.top) * (canvas.height / rect.height),
        button: event.button,
      };
    });
    window.addEventListener('mouseup', () => {
      this.mouseDown = false;
    });
    canvas.addEventListener('wheel', (event) => {
      event.preventDefault();
      this.wheelDelta += event.deltaY;
    }, { passive: false });
    canvas.addEventListener('contextmenu', (event) => event.preventDefault());
  }

  held(key) {
    return this.keys.has(key);
  }

  /** True once for the frame after the key went down. */
  pressed(key) {
    return this.pressedKeys.has(key);
  }

  /** Flight controls, read fresh every frame. */
  flightControls() {
    const left = this.held('a') || this.held('arrowleft');
    const right = this.held('d') || this.held('arrowright');
    return {
      turn: (right ? 1 : 0) - (left ? 1 : 0),
      thrust: this.held('w') || this.held('arrowup'),
      brake: this.held('s') || this.held('arrowdown'),
    };
  }

  /** Consume the click (if any) and the per-frame key presses. */
  endFrame() {
    this.clicked = null;
    this.pressedKeys.clear();
    this.wheelDelta = 0;
  }
}
