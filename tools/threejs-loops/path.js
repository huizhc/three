// Exact JavaScript port of the recovered LOOPTHELOOP family constructor.
//
// Sources (decomp/ is the recovered VC6 source of truth):
//   decomp/game/Path/initialize_looptheloop_path_template_pair.cpp
//   decomp/include/path_helpers.h            (sample + strip-mesh helpers)
//   decomp/engine/RMaths/sine.cpp            (table-based Sin)
//   decomp/engine/RMaths/cosine.cpp          (table-based Cos)
//   decomp/engine/RMaths/initialize_trigonometry_tables.cpp
//   decomp/game/Game/initialize_game_assets_and_world.cpp (slot parameters)
//
// The constructor only writes the primary sample bank; the secondary bank and
// Mirror() are not needed to draw the visible strip. Geometry is generated
// exactly as the game does (float32 at field stores, 1/8 UV tiles, checker
// material split) so the mesh matches the port's strip mesh.

const f = Math.fround;
const TAU_F = f(6.2831855);

// RMath trig tables. RMathInit runs before Direct3D 8 lowers x87 to 24-bit
// precision, so the SNAIL_PORT branch stores the angle as a double; we mirror
// that here. The table is 0x2000 entries.
const TRIG_COUNT = 0x2000;
const SIN_TABLE = new Float32Array(TRIG_COUNT);
const COS_TABLE = new Float32Array(TRIG_COUNT);
for (let i = 0; i < TRIG_COUNT; i++) {
  const angle = f(i) * f(0.00012207031) * TAU_F;
  SIN_TABLE[i] = f(Math.sin(angle));
  COS_TABLE[i] = f(Math.cos(angle));
}

export function Sin(angle) {
  const scaled = f(angle * f(0.159154937));
  return SIN_TABLE[Math.trunc(f(scaled * 8192.0)) & 0x1fff];
}

export function Cos(angle) {
  const scaled = f(angle * f(0.159154937));
  return COS_TABLE[Math.trunc(f(scaled * 8192.0)) & 0x1fff];
}

// The Windows slots that use initialize_looptheloop_path_template_pair.
// LOOPTHELOOPW uses a different constructor and is intentionally excluded.
export const VARIANTS = [
  { name: 'LOOPTHELOOP', slot: 0, curve: 6.0, width: 3 },
  { name: 'LOOPTHELOOP2', slot: 1, curve: 6.0, width: 2 },
  { name: 'LOOPTHELOOP4', slot: 2, curve: 8.0, width: 4 },
  { name: 'LOOPTHELOOPT2', slot: 3, curve: 3.0, width: 2 },
  { name: 'LOOPTHELOOPT3', slot: 4, curve: 3.0, width: 3 },
  { name: 'LOOPTHELOOPT4', slot: 5, curve: 3.0, width: 4 },
];

const vec = (x = 0, y = 0, z = 0) => ({ x, y, z });

function cross(a, b) {
  return vec(
    a.y * b.z - a.z * b.y,
    a.z * b.x - a.x * b.z,
    a.x * b.y - a.y * b.x,
  );
}

function normalize(v) {
  const length = Math.sqrt(v.x * v.x + v.y * v.y + v.z * v.z);
  if (length === 0) return 0;
  const scale = 1.0 / length;
  v.x = f(scale * v.x);
  v.y = f(scale * v.y);
  v.z = f(scale * v.z);
  return length;
}

function straightSample(centerX, z) {
  return {
    position: vec(f(centerX), 0, f(z)),
    right: vec(1, 0, 0),
    up: vec(0, 1, 0),
    forward: vec(0, 0, 1),
    centerX,
    delta: vec(0, 0, 1),
    deltaLength: 1,
  };
}

// Mirrors cRPath::initialize_looptheloop_path_template_pair(curve_source,
// width_cells_, ...). Texture arguments do not affect geometry.
export function buildLoop(curveSource, widthCells) {
  const curveCount = Math.trunc(f(curveSource * TAU_F)); // (int)(curve_source * 2*pi)
  const curveCountF = f(curveCount);
  const loopWiggle = widthCells === 4 ? f(0.30000001) : 0;
  const segmentCount = curveCount + 14;
  // curve_source = curve_count * (1 / 2*pi)
  const radius = f(curveCountF * f(0.15915494));

  const samples = new Array(segmentCount);

  // Seven straight lead-in samples, z = 0..6.
  for (let i = 0; i < 7; i++) {
    const centerX = f(
      f(f(widthCells * 0.5) - 4.0) - f(f(i * f(0.14285715)) * loopWiggle),
    );
    samples[i] = straightSample(centerX, i);
  }

  // Seven straight departure samples, z = 7..13.
  for (let i = 0; i < 7; i++) {
    const centerX = f(
      f(f(1.0 - f(i * f(0.16666667))) * loopWiggle) +
        f(4.0 - f(widthCells * 0.5)),
    );
    samples[curveCount + 7 + i] = straightSample(centerX, i + 7);
  }

  // The loop itself: a circle in the y-z plane at a drifting center_x.
  const center0 = samples[0].centerX;
  const centerLast = samples[segmentCount - 1].centerX;
  for (let i = 0; i < curveCount; i++) {
    const sampleF = f(i);
    const angle = f(f(sampleF * TAU_F) / curveCountF);

    let centerX = f(
      center0 +
        f(f(sampleF * f(centerLast - center0)) / curveCountF),
    );
    centerX = f(
      centerX +
        f(Sin(f(f(angle * 0.5) + f(4.712389))) * loopWiggle),
    );

    const positionY = f(radius - f(Cos(angle) * radius));
    const positionZ = f(f(Sin(angle) * radius) + 7.0);

    const sample = straightSample(centerX, 0);
    sample.position = vec(centerX, positionY, positionZ);

    // orient_sample(): right is fixed +x, up points at (0, R, 7).
    sample.right = vec(1, 0, 0);
    sample.up = vec(0, f(radius - positionY), f(7.0 - positionZ));
    normalize(sample.up);
    sample.forward = cross(sample.right, sample.up);

    samples[i + 7] = sample;
  }

  // compute_terminal_deltas() over the primary bank.
  for (let i = 0; i < segmentCount - 1; i++) {
    const a = samples[i].position;
    const b = samples[i + 1].position;
    const delta = vec(b.x - a.x, b.y - a.y, b.z - a.z);
    samples[i].delta = delta;
    samples[i].deltaLength = normalize(delta);
  }
  samples[segmentCount - 1].delta = vec(0, 0, 1);
  samples[segmentCount - 1].deltaLength = 1;

  const { positions, uvs, groups, vertexCount } = buildStrip(
    samples,
    widthCells,
    segmentCount,
  );

  const centerline = samples.map((s) => ({ ...s.position }));
  const cumulative = new Float64Array(segmentCount);
  for (let i = 1; i < segmentCount; i++) {
    cumulative[i] = cumulative[i - 1] + samples[i - 1].deltaLength;
  }
  const totalLength = cumulative[segmentCount - 1];

  const bounds = computeBounds(positions);

  return {
    widthCells,
    curveValue: curveSource,
    curveCount,
    segmentCount,
    radius,
    loopWiggle,
    samples,
    centerline,
    cumulative,
    totalLength,
    positions,
    uvs,
    groups,
    vertexCount,
    bounds,
  };
}

function buildStrip(samples, widthCells, segmentCount) {
  const stride = widthCells + 1;
  const vertexCount = stride * (segmentCount + 1);
  const positions = new Float32Array(vertexCount * 3);

  for (let row = 0; row <= segmentCount; row++) {
    let base;
    let right;
    if (row !== segmentCount) {
      base = samples[row].position;
      right = samples[row].right;
    } else {
      const last = samples[segmentCount - 1];
      base = vec(last.position.x, last.position.y, last.position.z + 1.0);
      right = last.right;
    }
    for (let col = 0; col <= widthCells; col++) {
      const lateral = col - widthCells * 0.5;
      const index = col + row * stride;
      positions[index * 3 + 0] = f(base.x + right.x * lateral);
      positions[index * 3 + 1] = f(base.y + right.y * lateral);
      positions[index * 3 + 2] = f(base.z + right.z * lateral);
    }
  }

  const aPos = [];
  const aUV = [];
  const bPos = [];
  const bUV = [];

  const readVertex = (index) => [
    positions[index * 3],
    positions[index * 3 + 1],
    positions[index * 3 + 2],
  ];

  const pushFace = (dstPos, dstUV, indices, uv) => {
    const [i0, i1, i2, i3] = indices;
    const tri = (a, b, c, ua, ub, uc) => {
      dstPos.push(...readVertex(a), ...readVertex(b), ...readVertex(c));
      dstUV.push(ua[0], ua[1], ub[0], ub[1], uc[0], uc[1]);
    };
    tri(i0, i1, i2, uv[0], uv[1], uv[2]);
    tri(i0, i2, i3, uv[0], uv[2], uv[3]);
  };

  for (let row = 0; row < segmentCount; row++) {
    const v0 = (row % 8) * 0.125;
    const v1 = ((row % 8) + 1) * 0.125;
    for (let col = 0; col < widthCells; col++) {
      const u0 = col * 0.125;
      const u1 = (col + 1) * 0.125;
      const i0 = col + row * stride;
      const i1 = row * stride + col + 1;
      const i2 = (row + 1) * stride + col + 1;
      const i3 = col + (row + 1) * stride;

      pushFace(aPos, aUV, [i0, i1, i2, i3], [
        [u0, v0], [u1, v0], [u1, v1], [u0, v1],
      ]);
      pushFace(bPos, bUV, [i1, i0, i3, i2], [
        [u1, v0], [u0, v0], [u0, v1], [u1, v1],
      ]);
    }
  }

  const total = aPos.length + bPos.length;
  const mergedPositions = new Float32Array(total);
  mergedPositions.set(aPos, 0);
  mergedPositions.set(bPos, aPos.length);
  const mergedUV = new Float32Array(total);
  mergedUV.set(aUV, 0);
  mergedUV.set(bUV, aUV.length);

  const aCount = aPos.length / 3;
  const bCount = bPos.length / 3;
  return {
    positions: mergedPositions,
    uvs: mergedUV,
    vertexCount,
    groups: [
      { start: 0, count: aCount, materialIndex: 0 },
      { start: aCount, count: bCount, materialIndex: 1 },
    ],
  };
}

function computeBounds(positions) {
  const min = vec(Infinity, Infinity, Infinity);
  const max = vec(-Infinity, -Infinity, -Infinity);
  for (let i = 0; i < positions.length; i += 3) {
    const x = positions[i];
    const y = positions[i + 1];
    const z = positions[i + 2];
    if (x < min.x) min.x = x;
    if (y < min.y) min.y = y;
    if (z < min.z) min.z = z;
    if (x > max.x) max.x = x;
    if (y > max.y) max.y = y;
    if (z > max.z) max.z = z;
  }
  return { min, max };
}

// Sample the primary centerline by arc length. Returns the position, the
// track up vector, and the tangent, all interpolated between two samples.
export function pointAt(path, distance) {
  const { samples, cumulative, segmentCount, totalLength } = path;
  if (totalLength <= 0) {
    return { position: { ...samples[0].position }, up: vec(0, 1, 0), tangent: vec(0, 0, 1) };
  }
  let d = distance % totalLength;
  if (d < 0) d += totalLength;

  let lo = 0;
  let hi = segmentCount - 1;
  while (lo + 1 < hi) {
    const mid = (lo + hi) >> 1;
    if (cumulative[mid] <= d) lo = mid;
    else hi = mid;
  }

  const span = cumulative[lo + 1] - cumulative[lo];
  const t = span > 0 ? (d - cumulative[lo]) / span : 0;
  const a = samples[lo];
  const b = samples[lo + 1];

  const position = vec(
    a.position.x + (b.position.x - a.position.x) * t,
    a.position.y + (b.position.y - a.position.y) * t,
    a.position.z + (b.position.z - a.position.z) * t,
  );
  const up = vec(
    a.up.x + (b.up.x - a.up.x) * t,
    a.up.y + (b.up.y - a.up.y) * t,
    a.up.z + (b.up.z - a.up.z) * t,
  );
  normalize(up);
  const tangent = vec(
    b.position.x - a.position.x,
    b.position.y - a.position.y,
    b.position.z - a.position.z,
  );
  normalize(tangent);

  return { position, up, tangent };
}
