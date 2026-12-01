// TypeScript port of the recovered LOOPTHELOOP path template.
//
// Source of truth: decomp/game/Path/initialize_looptheloop_path_template_pair.cpp
// and the table-based RMath trig in decomp/engine/RMaths/. The piece is the
// full template: seven straight lead-in samples, a vertical circle in the y-z
// plane at a drifting center_x, then seven straight departure samples. The
// ribbon edges are anchored at x = +/-4 (the drivable half-width) while the
// center drifts from one side to the other, so the loop visibly slides across
// the road. Net forward advance along local +z is 13.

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

export interface LoopSample {
  // Anchor on the track: the crashing-into-cells centreline with the template's
  // center_x removed, so the player rides their own lane instead of being
  // dragged sideways by the drift (matches CalcRealPos, where center_x cancels).
  position: Vec3;
  // Template center_x offset for this row; only the ribbon mesh uses it.
  driftX: number;
  up: Vec3;
  tangent: Vec3;
  distance: number;
}

export interface LoopStrip {
  positions: Float32Array;
  uvs: Float32Array;
  indices: number[];
}

export interface LoopPiece {
  samples: LoopSample[];
  strip: LoopStrip;
  curveCount: number;
  radius: number;
  length: number;
  width: number;
  // Arc length where the circular section begins (first loop sample) and ends
  // (first departure sample); used to scope the hero camera.
  loopStart: number;
  loopEnd: number;
  // Local centre of the loop circle (drifting center_x averaged, y=radius, z=7).
  center: Vec3;
}

// Local coordinates: x = lateral (right), y = up, z = forward. The caller
// transforms into world space with the track frame at the insertion point.
export function buildLoopPiece(curveSource: number, widthCells: number): LoopPiece {
  const curveCount = Math.trunc(f(curveSource * TAU_F));
  const curveCountF = f(curveCount);
  const radius = f(curveCountF * f(0.15915494));
  const wiggle = widthCells === 4 ? f(0.30000001) : 0;
  const segmentCount = curveCount + 14;

  // center_x at the two straight ends. The strip spans center +/- width/2, so
  // these put the lead-in left edge and departure right edge on x = -/+4.
  const leadCenter = f(f(widthCells * 0.5) - 4.0);
  const departCenter = f(4.0 - f(widthCells * 0.5));

  const samples: LoopSample[] = new Array(segmentCount);

  // Seven straight lead-in samples, z = 0..6.
  for (let i = 0; i < 7; i += 1) {
    const centerX = f(leadCenter - f(f(i * f(0.14285715)) * wiggle));
    samples[i] = {
      position: { x: 0, y: 0, z: i },
      driftX: centerX,
      up: { x: 0, y: 1, z: 0 },
      tangent: { x: 0, y: 0, z: 1 },
      distance: 0,
    };
  }

  // Seven straight departure samples, z = 7..13.
  for (let i = 0; i < 7; i += 1) {
    const centerX = f(f(f(1.0 - f(i * f(0.16666667))) * wiggle) + departCenter);
    samples[curveCount + 7 + i] = {
      position: { x: 0, y: 0, z: i + 7 },
      driftX: centerX,
      up: { x: 0, y: 1, z: 0 },
      tangent: { x: 0, y: 0, z: 1 },
      distance: 0,
    };
  }

  // The loop itself: a circle in the y-z plane at a drifting center_x.
  for (let i = 0; i < curveCount; i += 1) {
    const sampleF = f(i);
    const angle = f(f(sampleF * TAU_F) / curveCountF);
    const sin = rsin(angle);
    const cos = rcos(angle);
    let centerX = f(leadCenter + f(f(sampleF * f(departCenter - leadCenter)) / curveCountF));
    centerX = f(centerX + f(rsin(f(f(angle * 0.5) + f(4.712389))) * wiggle));
    samples[i + 7] = {
      position: { x: 0, y: f(radius - f(cos * radius)), z: f(f(sin * radius) + 7.0) },
      driftX: centerX,
      up: { x: 0, y: cos, z: f(-sin) },
      tangent: { x: 0, y: sin, z: cos },
      distance: 0,
    };
  }

  // Cumulative chord length, one unit per roughly-unit-spaced sample.
  let distance = 0;
  for (let i = 1; i < segmentCount; i += 1) {
    const a = samples[i - 1].position;
    const b = samples[i].position;
    distance += Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z);
    samples[i].distance = distance;
  }

  const rows = segmentCount + 1;
  const cols = widthCells + 1;
  const positions = new Float32Array(rows * cols * 3);
  const uvs = new Float32Array(rows * cols * 2);

  for (let r = 0; r < rows; r += 1) {
    let baseX: number;
    let baseY: number;
    let baseZ: number;
    if (r !== segmentCount) {
      const s = samples[r];
      baseX = s.driftX;
      baseY = s.position.y;
      baseZ = s.position.z;
    } else {
      // Last row is extrapolated one unit forward from the final sample.
      const s = samples[segmentCount - 1];
      baseX = s.driftX;
      baseY = s.position.y;
      baseZ = s.position.z + 1;
    }
    for (let c = 0; c < cols; c += 1) {
      const lateral = c - widthCells * 0.5;
      const vertex = r * cols + c;
      positions[vertex * 3] = baseX + lateral;
      positions[vertex * 3 + 1] = baseY;
      positions[vertex * 3 + 2] = baseZ;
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
    radius,
    length: distance,
    width: widthCells,
    loopStart: samples[7].distance,
    loopEnd: samples[curveCount + 7].distance,
    center: { x: f((leadCenter + departCenter) * 0.5), y: radius, z: 7 },
  };
}
