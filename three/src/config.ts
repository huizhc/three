export const TRACK_COLS = 10;
export const CELL_SIZE = 1;
export const ROW_SIZE = 1;

export const FIXED_STEP = 1 / 60;
export const MAX_STEPS_PER_FRAME = 5;

// The game reports a 110° field of view; treat it as horizontal and convert per
// aspect ratio when building the perspective camera.
export const CAMERA_FOV = 110;

export const SNAIL_HEIGHT = 0.02;
export const SPEED_SCALE = 0.34;
export const LATERAL_MAX_SPEED = 10;
export const LATERAL_RESPONSE = 14;

export const CAMERA_DISTANCE = 9;
export const CAMERA_HEIGHT = 5;
export const CAMERA_LOOK_AHEAD = 9;
export const CAMERA_SMOOTH = 6;

export const FALL_TIME = 1.1;
export const FINISH_TIME = 1.4;
export const START_DISTANCE = ROW_SIZE * 2;

export const START_HEALTH = 3;
export const START_LIVES = 3;
export const MAX_LIVES = 9;
export const INVULN_TIME = 1.1;

export const SHOOT_COOLDOWN = 0.26;
export const PLAYER_BOLT_SPEED = 26;
export const SLUG_BOLT_SPEED = 16;
export const SLUG_FIRE_INTERVAL = 1.8;
export const SLUG_RANGE = 34;

export const SCORE = {
  parcel: 100,
  deliver: 100,
  slug: 500,
  lifeBonus: 50000,
} as const;

export const COLORS = {
  sky: 0x05060f,
  fog: 0x0a0f2a,
  fogNear: 45,
  fogFar: 105,
} as const;
