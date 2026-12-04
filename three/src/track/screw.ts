// TypeScript port of the recovered SCREW path template.
//
// Source of truth: decomp/game/Path/initialize_screw_path_template_pair.cpp and
// the table-based RMath trig in decomp/engine/RMaths/. Three straight lead-in
// samples, then a run whose basis_up rotates a full turn around the straight
// centreline (right = up x forward), then five straight departure samples. The
// ribbon therefore twists like a rolled flat strip along local +z while the
// centreline itself stays put. Net forward advance is curve_count + 8.

import type { Vec3 } from '../data/types';

const f = Math.fround;
const TAU_F = f(6.2831855);

const TRIG_COUNT = 0x2000;
const SIN_TABLE = new Float32Array(TRIG_COUNT);
const COS_TABLE = new Float32Array(TRIG_COUNT);
for (let i = 0; i < TRIG_COUNT; i += 1) {
  const angle = f(f(i) * f(0.00012207031) * TAU_F);
  SIN_TABLE[i] = f(Math.sin(angle));
  COS_TABLE[i] = f(Math.cos(angle));
}

function rsin(angle: number): number {
  const scaled = f(angle * f(0.159154937));
  return SIN_TABLE[Math.trunc(f(scaled * 8192)) & 0x1fff];
}

function rcos(angle: number): number {
  const scaled = f(angle * f(0.159154937));
  return COS_TABLE[Math.trunc(f(scaled * 8192)) & 0x1fff];
}

function normalize(x: number, y: number, z: number): Vec3 {
  const length = Math.hypot(x, y, z) || 1;
  return { x: x / length, y: y / length, z: z / length };
}

function cross(a: Vec3, b: Vec3): Vec3 {
  return {
    x: a.y * b.z - a.z * b.y,
    y: a.z * b.x - a.x * b.z,
    z: a.x * b.y - a.y * b.x,
  };
}

export interface ScrewSample {
  // Anchor on the track: the centreline with the template's center_x removed,
  // so the player rides their own lane while the ribbon twists around them.
  position: Vec3;
  // Template center_x for this row; only the ribbon mesh uses it.
  driftX: number;
  // Local frame for the strip surface (basis_up / basis_right).
  up: Vec3;
  right: Vec3;
  tangent: Vec3;
  distance: number;
}

export interface ScrewStrip {
  positions: Float32Array;
  uvs: Float32Array;
  indices: number[];
}

export interface ScrewPiece {
  samples: ScrewSample[];
  strip: ScrewStrip;
  curveCount: number;
  length: number;
  width: number;
  // Arc length where the rotating section begins and ends; the flat lead-in and
  // departure stay full width, so the lane only bites over the twist.
  laneStart: number;
  laneEnd: number;
}

// Local coordinates: x = lateral (right), y = up, z = forward. The caller
// transforms into world space with the track frame at the insertion point.
export function buildScrewPiece(curveCount: number, widthCells: number): ScrewPiece {
  const leadCount = 3;
  const segmentCount = curveCount + 8;
  const departStart = curveCount + leadCount;
  const curveCountF = f(curveCount);

  interface Raw {
    pos: Vec3;
    right: Vec3;
    up: Vec3;
    forward: Vec3;
  }

  const raw: Raw[] = new Array(segmentCount);
  const identity = (cx: number, z: number): Raw => ({
    pos: { x: cx, y: 0, z },
    right: { x: 1, y: 0, z: 0 },
    up: { x: 0, y: 1, z: 0 },
    forward: { x: 0, y: 0, z: 1 },
  });

  // Three lead-in samples at center_x = +0.5, z = 0..2.
  for (let i = 0; i < leadCount; i += 1) raw[i] = identity(0.5, i);

  // Five departure samples at center_x = -0.5, z = departStart..segmentCount-1.
  for (let i = departStart; i < segmentCount; i += 1) raw[i] = identity(-0.5, i);

  // The twist: center_x wobbles cos(angle/2)*0.5 while basis_up spins a full
  // turn. Each step orients the *previous* sample from the current angle.
  for (let i = 0; i < curveCount; i += 1) {
    const s = i + leadCount;
    const angle = f(f(f(i) * TAU_F) / curveCountF);
    const cx = f(rcos(f(angle * 0.5)) * f(0.5));
    raw[s] = identity(cx, s);

    if (i === 0) {
      // Leave sample leadCount-1 at identity (matches RotIdentity()).
      continue;
    }
    const prev = raw[s - 1];
    const cur = raw[s];
    prev.up = { x: f(-rsin(angle)), y: rcos(angle), z: 0 };
    prev.forward = normalize(
      f(cur.pos.x - prev.pos.x),
      f(cur.pos.y - prev.pos.y),
      f(cur.pos.z - prev.pos.z),
    );
    prev.right = cross(prev.up, prev.forward);
  }

  const samples: ScrewSample[] = new Array(segmentCount);
  for (let i = 0; i < segmentCount; i += 1) {
    const r = raw[i];
    samples[i] = {
      position: { x: 0, y: 0, z: i },
      driftX: r.pos.x,
      right: r.right,
      up: r.up,
      tangent: { x: 0, y: 0, z: 1 },
      distance: i,
    };
  }

  // Strip mesh: (width+1) columns; each vertex is the row's center_x position
  // offset along that row's (rotating) basis_right. Last row extrapolated +z1.
  const rows = segmentCount + 1;
  const cols = widthCells + 1;
  const positions = new Float32Array(rows * cols * 3);
  const uvs = new Float32Array(rows * cols * 2);

  for (let r = 0; r < rows; r += 1) {
    let baseX: number;
    let baseY: number;
    let baseZ: number;
    let right: Vec3;
    if (r !== segmentCount) {
      const src = raw[r];
      baseX = src.pos.x;
      baseY = src.pos.y;
      baseZ = src.pos.z;
      right = src.right;
    } else {
      const last = raw[segmentCount - 1];
      baseX = last.pos.x;
      baseY = last.pos.y;
      baseZ = last.pos.z + 1;
      right = last.right;
    }
    for (let c = 0; c < cols; c += 1) {
      const lateral = c - widthCells * 0.5;
      const vertex = r * cols + c;
      positions[vertex * 3] = baseX + right.x * lateral;
      positions[vertex * 3 + 1] = baseY + right.y * lateral;
      positions[vertex * 3 + 2] = baseZ + right.z * lateral;
      uvs[vertex * 2] = c;
      uvs[vertex * 2 + 1] = r;
    }
  }

  const indices: number[] = [];
  for (let r = 0; r < segmentCount; r += 1) {
    for (let c = 0; c < widthCells; c += 1) {
      const i0 = r * cols + c;
      const i1 = r * cols + c + 1;
      const i2 = (r + 1) * cols + c + 1;
      const i3 = (r + 1) * cols + c;
      indices.push(i0, i2, i1, i0, i3, i2);
    }
  }

  return {
    samples,
    strip: { positions, uvs, indices },
    curveCount,
    length: segmentCount - 1,
    width: widthCells,
    laneStart: samples[leadCount].distance,
    laneEnd: samples[departStart].distance,
  };
}
