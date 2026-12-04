import type { Level } from './types';

export const LEVELS: Level[] = [
  {
    name: 'Tutorial',
    mode: 'tutorial',
    track: 0,
    background: 'space',
    fringe: 'default',
    parcels: 12,
    quota: 10,
    speed: 50,
    salt: 10,
    segments: [
      { segment: 'START' },
      { segment: 'PAD' },
      { segment: 'STRAIGHT' },
      { segment: 'LOOPTHELOOP' },
      { segment: 'PARCELS' },
      { segment: 'CURVE_LEFT' },
      { segment: 'HILL_UP' },
      { segment: 'SALT' },
      { segment: 'CURVE_RIGHT' },
      { segment: 'SLUGS' },
      { segment: 'HOLE' },
      { segment: 'HEALTH' },
      { segment: 'HILL_DOWN' },
      { segment: 'STRAIGHT' },
      { segment: 'SCREW' },
      { segment: 'RUN_OUT' },
      { segment: 'FINISH' },
    ],
  },
];
