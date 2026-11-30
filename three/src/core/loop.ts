import { FIXED_STEP, MAX_STEPS_PER_FRAME } from '../config';

export interface LoopCallbacks {
  update: (dt: number) => void;
  render: (frameDt: number) => void;
}

export function startFixedLoop(callbacks: LoopCallbacks): () => void {
  let last = performance.now();
  let accumulator = 0;
  let handle = 0;

  const frame = (now: number) => {
    handle = requestAnimationFrame(frame);

    const frameDt = Math.min((now - last) / 1000, 0.25);
    last = now;
    accumulator += frameDt;

    let steps = 0;
    while (accumulator >= FIXED_STEP && steps < MAX_STEPS_PER_FRAME) {
      callbacks.update(FIXED_STEP);
      accumulator -= FIXED_STEP;
      steps += 1;
    }
    if (steps === MAX_STEPS_PER_FRAME) accumulator = 0;

    callbacks.render(frameDt);
  };

  handle = requestAnimationFrame(frame);
  return () => cancelAnimationFrame(handle);
}
