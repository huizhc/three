import { ROW_SIZE } from '../config';

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export interface PathNode {
  x: number;
  y: number;
  z: number;
  distance: number;
  tangent: Vec3;
  up: Vec3;
}

export interface LoopLaneSample {
  distance: number;
  center: number;
}

export interface LoopRange {
  start: number;
  end: number;
  // True for a full vertical loop (drives the hero camera). False for other
  // special ribbons (e.g. SCREW) that only contribute a collision lane.
  hero: boolean;
  // Whether the follow camera rolls with the piece's up basis. Mirrors the
  // original cRCameraman, which rolls the view by orientation_a
  // (rotation_scalar_94): 0 over LOOPTHELOOP but a full turn over SCREW.
  rollCamera: boolean;
  radius: number;
  // Centre of the loop circle (inner hole) and the tube axis (world right).
  center: Vec3;
  axis: Vec3;
  // The narrow drivable ribbon over the whole piece: per-sample global distance
  // and the template center_x (ribbon centre) there, plus its half width. Off
  // this lane the snail falls, matching the original's side-exit rule.
  lane: LoopLaneSample[];
  halfWidth: number;
}

export interface PathSample {
  position: Vec3;
  // Horizontal facing, kept for lane-relative entities. Falls back to +Z when
  // the 3D tangent is vertical (sides of the loop).
  forward: { x: number; z: number };
  tangent: Vec3;
  up: Vec3;
  slope: number;
}

function normalize(x: number, y: number, z: number): Vec3 {
  const length = Math.hypot(x, y, z) || 1;
  return { x: x / length, y: y / length, z: z / length };
}

export class TrackPath {
  readonly nodes: PathNode[];
  readonly loops: LoopRange[];
  readonly totalLength: number;

  constructor(nodes: PathNode[], loops: LoopRange[] = []) {
    if (nodes.length < 2) throw new Error('TrackPath needs at least two nodes');
    this.nodes = nodes;
    this.loops = loops;
    this.totalLength = nodes[nodes.length - 1].distance;
  }

  sample(distance: number): PathSample {
    const clamped = Math.min(Math.max(distance, 0), this.totalLength);
    const nodes = this.nodes;
    let lo = 0;
    let hi = nodes.length - 1;
    while (lo + 1 < hi) {
      const mid = (lo + hi) >> 1;
      if (nodes[mid].distance <= clamped) lo = mid;
      else hi = mid;
    }

    const a = nodes[lo];
    const b = nodes[lo + 1];
    const span = b.distance - a.distance || ROW_SIZE;
    const t = Math.min(Math.max((clamped - a.distance) / span, 0), 1);

    const position: Vec3 = {
      x: a.x + (b.x - a.x) * t,
      y: a.y + (b.y - a.y) * t,
      z: a.z + (b.z - a.z) * t,
    };
    const tangent = normalize(
      a.tangent.x + (b.tangent.x - a.tangent.x) * t,
      a.tangent.y + (b.tangent.y - a.tangent.y) * t,
      a.tangent.z + (b.tangent.z - a.tangent.z) * t,
    );
    const up = normalize(
      a.up.x + (b.up.x - a.up.x) * t,
      a.up.y + (b.up.y - a.up.y) * t,
      a.up.z + (b.up.z - a.up.z) * t,
    );

    const horizontal = Math.hypot(tangent.x, tangent.z);
    const forward =
      horizontal > 1e-4 ? { x: tangent.x / horizontal, z: tangent.z / horizontal } : { x: 0, z: 1 };

    return { position, forward, tangent, up, slope: tangent.y };
  }

  // Active loop lane at this distance, in the same lateral coordinate the snail
  // uses. Returns the narrow ribbon's centre and half width, or null when the
  // rider is not over a special piece. Scoped to the circular section: the flat
  // lead-in/departure are at ground level, so only the climb enforces the lane
  // (leaving room to steer onto the drifting ribbon before it rises).
  loopLaneAt(distance: number): { center: number; halfWidth: number } | null {
    for (const loop of this.loops) {
      const lane = loop.lane;
      if (lane.length === 0 || distance < loop.start || distance > loop.end) continue;
      let lo = 0;
      let hi = lane.length - 1;
      while (lo + 1 < hi) {
        const mid = (lo + hi) >> 1;
        if (lane[mid].distance <= distance) lo = mid;
        else hi = mid;
      }
      const a = lane[lo];
      const b = lane[lo + 1];
      const span = b.distance - a.distance || ROW_SIZE;
      const t = Math.min(Math.max((distance - a.distance) / span, 0), 1);
      return { center: a.center + (b.center - a.center) * t, halfWidth: loop.halfWidth };
    }
    return null;
  }
}
