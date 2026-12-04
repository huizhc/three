export class Input {
  private pointerX = 0;
  private readonly keys = new Set<string>();

  constructor() {
    // window.addEventListener('pointermove', (event) => {
    //   const normalized = (event.clientX / window.innerWidth) * 2 - 1;
    //   this.pointerX = Math.max(-1, Math.min(1, normalized));
    // });
    // window.addEventListener('pointerleave', () => {
    //   this.pointerX = 0;
    // });
    window.addEventListener('keydown', (event) => {
      if (
        event.code === 'ArrowLeft' ||
        event.code === 'ArrowRight' ||
        event.code === 'KeyA' ||
        event.code === 'KeyD' ||
        event.code === 'Space'
      ) {
        event.preventDefault();
      }
      this.keys.add(event.code);
    });
    window.addEventListener('keyup', (event) => {
      this.keys.delete(event.code);
    });
    window.addEventListener('blur', () => {
      this.keys.clear();
      this.pointerX = 0;
    });
  }

  get shootHeld(): boolean {
    return this.keys.has('Space');
  }

  get steer(): number {
    const left = this.keys.has('ArrowLeft') || this.keys.has('KeyA');
    const right = this.keys.has('ArrowRight') || this.keys.has('KeyD');
    if (left !== right) return right ? 1 : -1;

    const deadZone = 0.07;
    const magnitude = Math.abs(this.pointerX);
    if (magnitude <= deadZone) return 0;
    const signed = Math.sign(this.pointerX);
    return signed * Math.min(1, (magnitude - deadZone) / (1 - deadZone));
  }
}
