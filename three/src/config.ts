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

// SCREW path template: the original slot 21 is curve_source 24, width_cells 3.
// The centreline runs straight while the ribbon's basis rotates a full turn,
// so the strip twists like a rolled flat band around the rider.
export const SCREW_CURVE = 24;
export const SCREW_WIDTH = 3;
// The screw strip's centre slides steadily one way across the piece (the
// template's center_x runs +0.5 -> -0.5), carrying a rider that does not follow
// toward that same edge in a single direction. The player must steer back
// toward the centre the whole way or the snail leaves the strip and side-exits.
export const SCREW_SLIDE_ACCEL = 28;

export const FIXED_STEP = 1 / 60;
export const MAX_STEPS_PER_FRAME = 5;

// The game reports a 110° field of view; treat it as horizontal and convert per
// aspect ratio when building the perspective camera.
export const CAMERA_FOV = 110;

export const SPEED_SCALE = 0.34;
export const LATERAL_MAX_SPEED = 10;
export const LATERAL_RESPONSE = 14;

// Follow camera ported from cRCameraman::AI() (decomp update_cameraman.cpp):
// a close, low chase. The base view is pitched down CAM_BASE_PITCH_DEG; the
// camera sits CAM_BASE_HEIGHT above and only tracks CAM_HEIGHT_TRACK of the
// snail's absolute height, so it stays low and tilts up as the snail climbs
// (loops, hills). Lateral steer is followed only CAM_LATERAL_HUG of the way, so
// the snail drifts inside the frame.
export const CAM_BEHIND = 5;
export const CAM_BASE_HEIGHT = 5.5;
export const CAM_HEIGHT_TRACK = 0.35;
export const CAM_MIN_CLEARANCE = 0.6;
export const CAM_LATERAL_HUG = 0.7333;
export const CAM_BASE_PITCH_DEG = 14;
// pitch_rad = (BIAS - (height - REF_Y) * SLOPE) in degrees, clamped.
export const CAM_PITCH_BIAS_DEG = -2;
export const CAM_PITCH_SLOPE_DEG = 5;
export const CAM_PITCH_REF_Y = 0.49;
export const CAM_PITCH_CLAMP = 1.2215;
export const CAM_LATERAL_ROLL = -8 * (Math.PI / 180) * 0.17;
export const TURN_BANK_GAIN = 2.5;
export const CAM_BANK_SMOOTH = 8;
export const CAM_ROLL_BLEND = 2;
export const CAM_SMOOTH_LIVE = 22;
export const CAM_SMOOTH_FINAL = 120;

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
