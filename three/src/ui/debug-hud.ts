export interface HudStats {
  tick: number;
  fps: number;
  level: string;
  rows: number;
  segments: number;
  calls: number;
  triangles: number;
  state: string;
  speed: number;
  lateral: number;
  progress: number;
  falls: number;
  laps: number;
  health: number;
  healthMax: number;
  lives: number;
  parcels: number;
  quota: number;
  score: number;
}

export class DebugHud {
  private readonly el: HTMLElement;
  private frames = 0;
  private elapsed = 0;
  private fps = 0;
  visible = true;

  constructor(el: HTMLElement) {
    this.el = el;
  }

  frame(frameDt: number): number {
    this.frames += 1;
    this.elapsed += frameDt;
    if (this.elapsed >= 0.5) {
      this.fps = this.frames / this.elapsed;
      this.frames = 0;
      this.elapsed = 0;
    }
    return this.fps;
  }

  update(stats: HudStats): void {
    const percent = (stats.progress * 100).toFixed(1).padStart(5);
    this.el.textContent = [
      'Snail Mail · Three.js · stage 2',
      `level    ${stats.level}`,
      `fps      ${stats.fps.toFixed(0)}`,
      `tick     ${stats.tick}`,
      `rows     ${stats.rows}   segments ${stats.segments}`,
      `draws    ${stats.calls}   tris ${stats.triangles}`,
      '',
      `state    ${stats.state}`,
      `speed    ${stats.speed.toFixed(1)}`,
      `lateral  ${stats.lateral.toFixed(2)}`,
      `progress ${percent}%`,
      `hearts   ${'♥'.repeat(Math.max(0, stats.health))}${'·'.repeat(Math.max(0, stats.healthMax - stats.health))}`,
      `lives    ${stats.lives}   falls ${stats.falls}   laps ${stats.laps}`,
      `parcels  ${stats.parcels} / ${stats.quota}   score ${stats.score}`,
      '',
      'mouse / ← →  steer    [Space] shoot    [H] overlay    [R] restart',
    ].join('\n');
  }

  toggle(): void {
    this.visible = !this.visible;
    this.el.classList.toggle('hidden', !this.visible);
  }
}
