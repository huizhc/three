export const TRACK_COLS = 10;
export const CELL_SIZE = 1;
export const ROW_SIZE = 1;

// LOOPTHELOOP path template (name-table slot 0 in
// initialize_game_assets_and_world.cpp): curve_source 6.0, width_cells 3 ->
// 37 loop segments, radius ~5.889. The template anchors the lead-in's left edge
// and the departure's right edge at +/-4 while the centre drifts between them.
// Width 3 (< the 5-unit drift span) keeps the entrance and exit ribbons apart;
// a wider ribbon would make the drifting ends overlap at the loop base.
export const LOOP_CURVE = 6;
export const LOOP_WIDTH = 3;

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

// Loop-the-loop camera: stay level and behind the ring's fixed entry heading,
// but pull back and lift so the whole loop and the snail stay in frame (a close
// chase lets the near arc hide the snail at the top). Height follows the snail
// so the camera rises with it. Blend spans LOOP_CAM_BLEND at each end.
export const LOOP_CAM_DISTANCE = 16;
export const LOOP_CAM_HEIGHT = 10;
export const LOOP_CAM_BLEND = 5;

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
