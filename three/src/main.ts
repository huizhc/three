import './style.css';
import { startFixedLoop } from './core/loop';
import { Game } from './game';
import type { RunResult } from './game';
import { DebugHud } from './ui/debug-hud';

const canvas = document.querySelector<HTMLCanvasElement>('#game');
const hudElement = document.querySelector<HTMLElement>('#hud');
const bannerElement = document.querySelector<HTMLElement>('#banner');
if (!canvas || !hudElement || !bannerElement) throw new Error('Expected #game, #hud and #banner');

const banner: HTMLElement = bannerElement;
const game = new Game(canvas);
const hud = new DebugHud(hudElement);

window.addEventListener('resize', () => game.resize());
window.addEventListener('keydown', (event) => {
  if (event.repeat) return;
  if (event.code === 'KeyH') hud.toggle();
  if (event.code === 'KeyR') game.restart();
});

function renderBanner(result: RunResult | null): void {
  if (!result) {
    banner.classList.add('hidden');
    return;
  }
  banner.classList.remove('hidden');
  banner.textContent = [
    result.success ? 'DELIVERY COMPLETE' : 'DELIVERY FAILED',
    '',
    `delivered   ${result.delivered} / ${result.quota}`,
    `score       ${result.score}`,
    `time        ${result.time.toFixed(1)}s`,
    '',
    result.success
      ? '[R] run it again'
      : result.delivered >= result.quota
        ? 'out of lives — [R] retry'
        : 'quota not met — [R] retry',
  ].join('\n');
}

startFixedLoop({
  update: (dt) => game.update(dt),
  render: (frameDt) => {
    game.render();
    hud.update({
      tick: game.tick,
      fps: hud.frame(frameDt),
      level: game.levelName,
      rows: game.rowCount,
      segments: game.segmentCount,
      calls: game.drawCalls,
      triangles: game.triangles,
      state: game.driveState,
      speed: game.speed,
      lateral: game.lateralOffset,
      progress: game.progress,
      falls: game.fallCount,
      laps: game.lapCount,
      health: game.health,
      healthMax: game.maxHealth,
      lives: game.lives,
      parcels: game.parcels,
      quota: game.quotaCount,
      score: game.score,
    });
    renderBanner(game.result);
  },
});
