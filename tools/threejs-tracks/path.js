// Exact JavaScript ports of six recovered special-track path templates.
//
// Sources (decomp/ is the recovered VC6 source of truth):
//   decomp/game/Path/initialize_hill_valley_path_template_pair.cpp
//   decomp/game/Path/initialize_sbend_path_template_pair.cpp
//   decomp/game/Path/initialize_hump_path_template_pair.cpp
//   decomp/game/Path/initialize_dip_path_template_pair.cpp
//   decomp/game/Path/initialize_screw_path_template_pair.cpp
//   decomp/game/Path/initialize_snake_path_template_pair.cpp
//   decomp/include/path_helpers.h            (strip mesh + delta helpers)
//   decomp/engine/RMaths/                    (table-based Sin/Cos)
//   decomp/game/Game/initialize_game_assets_and_world.cpp (slot parameters)
//
// Only the primary sample bank is needed to draw the visible strip. Each builder
// mirrors the constructor sample-for-sample (float32 at field stores, 1/8 UV
// tiles, two oppositely wound quads per cell) so the mesh matches the port.

const f = Math.fround;
const TAU_F = f(6.2831855);

// RMath trig tables: 0x2000 entries, table lookup with float32 indexing. See
// tools/threejs-loops/path.js for the derivation from decomp/engine/RMaths/.
const TRIG_COUNT = 0x2000;
const SIN_TABLE = new Float32Array(TRIG_COUNT);
const COS_TABLE = new Float32Array(TRIG_COUNT);
for (let i = 0; i < TRIG_COUNT; i++) {
  const angle = f(f(i) * f(0.00012207031) * TAU_F);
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

const vec = (x = 0, y = 0, z = 0) => ({ x, y, z });

function sub(a, b) {
  return vec(a.x - b.x, a.y - b.y, a.z - b.z);
}

function cross(a, b) {
  return vec(
    a.y * b.z - a.z * b.y,
    a.z * b.x - a.x * b.z,
    a.x * b.y - a.y * b.x,
  );
}

// Normalize in place (matching Vector3::Normalize, which returns the pre-scale
// length) and hand back the vector for convenience.
function normalize(v) {
  const length = Math.sqrt(v.x * v.x + v.y * v.y + v.z * v.z);
  if (length === 0) return v;
  const scale = 1.0 / length;
  v.x = f(scale * v.x);
  v.y = f(scale * v.y);
  v.z = f(scale * v.z);
  return v;
}

function normalizeDelta(from, to) {
  return normalize(sub(to, from));
}

// transform.Identity(): right/up/forward = +x/+y/+z, position defaults to x=0.
function sample(centerX, y, z) {
  return {
    centerX,
    position: vec(centerX, y, z),
    right: vec(1, 0, 0),
    up: vec(0, 1, 0),
    forward: vec(0, 0, 1),
  };
}

function identityBasis(s) {
  s.right = vec(1, 0, 0);
  s.up = vec(0, 1, 0);
  s.forward = vec(0, 0, 1);
}

// orient_previous_*: set the basis of the sample before `current` from the
// forward delta to `current`. The `>` (not `>=`) threshold means the first
// curved step leaves its predecessor at identity, matching the source.
function orientPrevRight(samples, current) {
  const prev = samples[current - 1];
  const cur = samples[current];
  prev.right = vec(1, 0, 0);
  prev.forward = normalizeDelta(prev.position, cur.position);
  prev.up = cross(prev.forward, prev.right); // up = forward × right
}

function computeDeltas(samples) {
  const n = samples.length;
  for (let i = 0; i < n - 1; i++) {
    const a = samples[i].position;
    const b = samples[i + 1].position;
    const delta = sub(b, a);
    samples[i].deltaLength = Math.sqrt(
      delta.x * delta.x + delta.y * delta.y + delta.z * delta.z,
    );
    normalize(delta);
    samples[i].delta = delta;
  }
  samples[n - 1].delta = vec(0, 0, 1);
  samples[n - 1].deltaLength = 1;
}

function assemble(samples, widthCells, extra) {
  computeDeltas(samples);
  const segmentCount = samples.length;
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

  return {
    widthCells,
    segmentCount,
    samples,
    centerline,
    cumulative,
    totalLength: cumulative[segmentCount - 1],
    positions,
    uvs,
    groups,
    vertexCount,
    bounds: computeBounds(positions),
    ...extra,
  };
}

// --- HILL / VALLEY -------------------------------------------------------
// initialize_hill_valley_path_template_pair(width_cells_, height, length,
//   centered, ...). steps = (int)length; samples 0..steps+1. y is one raised
// cosine bump (negative height = valley) over a straight z run.
export function buildHillValley(widthCells, height, length, centered) {
  const steps = Math.trunc(length);
  const segmentCount = steps + 2;
  const center0 = centered ? 0 : f(f(widthCells * 0.5) - 4.0);
  const samples = new Array(segmentCount);

  samples[0] = sample(center0, 0, 0);
  samples[steps + 1] = sample(center0, 0, steps + 1);

  for (let i = 0; i < steps; i++) {
    const sampleIndex = i + 1;
    const phase = f(f(f(i) * TAU_F) / f(steps));
    const y = f(f(f(1.0 - Cos(phase)) * f(0.5)) * height);
    samples[sampleIndex] = sample(center0, y, sampleIndex);
    if (i === 0) {
      identityBasis(samples[0]);
    } else {
      orientPrevRight(samples, sampleIndex);
    }
  }

  return assemble(samples, widthCells, {
    family: 'hill',
    steps,
    curveCount: steps,
    height,
  });
}

// --- SBEND ---------------------------------------------------------------
// initialize_sbend_path_template_pair(width_cells_, height, z_amplitude,
//   centered, ...). steps = (int)(height * pi); one sample per step plus the
// entry. y climbs while z sweeps an S (forward, back, forward) — a vertical
// S-bend.
export function buildSBend(widthCells, height, zAmplitude, centered) {
  const steps = Math.trunc(f(height * f(3.1415927)));
  const segmentCount = steps + 1;
  const center0 = centered ? 0 : f(f(widthCells * 0.5) - 4.0);
  const samples = new Array(segmentCount);

  samples[0] = sample(center0, 0, 0);

  for (let i = 0; i < steps; i++) {
    const s = i + 1;
    const phase = f(f(f(i) * TAU_F) / f(steps));
    const y = f(f(f(1.0 - Cos(f(phase * 0.5))) * f(0.5)) * height);
    let z = f(f(1.0 - Cos(f(phase * f(1.5)))) * f(0.5));
    z = f(f(z * zAmplitude * f(0.33333334)) + f(1.0));

    const cur = sample(center0, y, z);
    // basis_up = fixed (1,0,0), then up = forward × right.
    cur.up = vec(1, 0, 0);
    cur.forward = normalizeDelta(samples[i].position, cur.position);
    cur.up = cross(cur.forward, cur.right);
    samples[s] = cur;
  }

  return assemble(samples, widthCells, {
    family: 'sbend',
    steps,
    height,
    zAmplitude,
  });
}

// --- HUMP / HUMPSMALL ----------------------------------------------------
// initialize_hump_path_template_pair(curve_source, height_scale, width_cells_,
//   ...). curve_count = (int)(curve_source*4); a 7-sample lead-in, one raised
// cosine bump drifting across from x=width/2-4 to x=4-width/2, then a 7-sample
// departure.
export function buildHump(curveSource, heightScale, widthCells) {
  const curveCount = Math.trunc(f(curveSource * f(4.0)));
  const leadCount = 7;
  const departureIndex = curveCount + leadCount;
  const segmentCount = departureIndex + leadCount;
  const wave = f(f(curveCount) * f(0.095492966)); // reassigned curve_source
  const center0 = f(f(widthCells * 0.5) - 4.0);
  const departCenter = f(4.0 - f(widthCells * 0.5));
  const samples = new Array(segmentCount);

  for (let i = 0; i < leadCount; i++) samples[i] = sample(center0, 0, i);
  for (let i = departureIndex; i < segmentCount; i++) {
    samples[i] = sample(departCenter, 0, i);
  }

  for (let i = 0; i < curveCount; i++) {
    const s = i + leadCount;
    const angle = f(f(f(i) * TAU_F) / f(curveCount));
    const cx = f(Cos(f(angle * 0.5)) * center0);
    const y = f(f(f(1.0 - Cos(angle)) * wave) * heightScale);
    samples[s] = sample(cx, y, s);
    if (i === 0) {
      identityBasis(samples[leadCount - 1]);
    } else {
      orientPrevRight(samples, s);
    }
  }

  return assemble(samples, widthCells, {
    family: 'hump',
    curveCount,
    wave,
  });
}

// --- DIP -----------------------------------------------------------------
// initialize_dip_path_template_pair(curve_source, width_cells_, ...).
// curve_count = (int)(curve_source*5); a centered negative raised-cosine dip
// of depth 2*radius (radius = curve_count*0.15/pi). Note the source reuses the
// width argument as the loop bound, so the dip is one sample per curve step.
export function buildDip(curveSource, widthCells) {
  const curveCount = Math.trunc(f(curveSource * f(5.0)));
  const endpoint = curveCount + 1;
  const segmentCount = endpoint + 1;
  const radius = f(f(curveCount) * f(f(f(0.6) * f(0.5)) / TAU_F));
  const samples = new Array(segmentCount);

  samples[0] = sample(0, 0, 0);
  samples[endpoint] = sample(0, 0, endpoint);

  for (let i = 0; i < curveCount; i++) {
    const s = i + 1;
    const angle = f(f(f(i) * TAU_F) / f(curveCount));
    const y = f(-f(f(1.0 - Cos(angle)) * radius));
    samples[s] = sample(0, y, s);
    if (i === 0) {
      identityBasis(samples[0]);
    } else {
      orientPrevRight(samples, s);
    }
  }

  return assemble(samples, widthCells, {
    family: 'dip',
    curveCount,
    radius,
  });
}

// --- SCREW ---------------------------------------------------------------
// initialize_screw_path_template_pair(curve_source, width_cells_, ...).
// curve_count = curve_source (int); 3 lead + curve + 5 departure samples. The
// centreline is straight in z but the basis_up rotates a full turn around it,
// twisting the ribbon (right = up × forward).
export function buildScrew(curveSource, widthCells) {
  const curveCount = curveSource;
  const leadCount = 3;
  const segmentCount = curveCount + 8;
  const samples = new Array(segmentCount);
  const departStart = curveCount + leadCount;

  for (let i = 0; i < leadCount; i++) samples[i] = sample(0.5, 0, i);
  for (let i = departStart; i < segmentCount; i++) {
    samples[i] = sample(-0.5, 0, i);
  }

  for (let i = 0; i < curveCount; i++) {
    const s = i + leadCount;
    const angle = f(f(f(i) * TAU_F) / f(curveCount));
    const cx = f(Cos(f(angle * 0.5)) * f(0.5));
    samples[s] = sample(cx, 0, s);
    if (i === 0) {
      identityBasis(samples[leadCount - 1]);
    } else {
      const prev = samples[s - 1];
      const cur = samples[s];
      prev.up = vec(f(-Sin(angle)), Cos(angle), 0);
      prev.forward = normalizeDelta(prev.position, cur.position);
      prev.right = cross(prev.up, prev.forward);
    }
  }

  return assemble(samples, widthCells, {
    family: 'screw',
    curveCount,
  });
}

// --- SNAKE ---------------------------------------------------------------
// initialize_snake_path_template_pair(scale_arg, width_cells_, ...). Fixed 27
// samples: 6 lead + 18 curve + 3 departure. The curve dips (y) while drifting
// from x=0 toward the departure centre x=4-width/2.
export function buildSnake(scaleArg, widthCells) {
  const segmentCount = 27;
  const leadCount = 6;
  const curveCount = 18;
  const departIndex = 24;
  const departCenter = f(4.0 - f(widthCells * 0.5));
  const samples = new Array(segmentCount);

  for (let i = 0; i < leadCount; i++) samples[i] = sample(0, 0, i);
  for (let i = departIndex; i < segmentCount; i++) {
    samples[i] = sample(departCenter, 0, i);
  }

  for (let ci = 0; ci < curveCount; ci++) {
    const s = ci + leadCount;
    const angle = f(f(ci) * f(0.34906587)); // 2*pi/18
    const cx = f(
      f(f(0.5) - f(Cos(f(angle * 0.5)) * f(0.5))) *
        samples[departIndex].centerX,
    );
    const y = f(-f(1.0 - Cos(angle)));
    samples[s] = sample(cx, y, s);
    if (ci === 0) {
      identityBasis(samples[leadCount - 1]);
    } else {
      orientPrevRight(samples, s);
    }
  }

  return assemble(samples, widthCells, {
    family: 'snake',
    curveCount,
    departCenter,
  });
}

// --- variants ------------------------------------------------------------
// Slot parameters from initialize_game_assets_and_world.cpp. HILL/VALLEY are
// slots 8-13, SBEND 14, HUMP/HUMPSMALL 16/18, DIP 20, SCREW 21, SNAKE 29.

export const VARIANTS = [
  { name: 'HILL', slot: 8, family: 'hill', width: 8, height: 4, length: 20, centered: true },
  { name: 'HILL4C', slot: 9, family: 'hill', width: 4, height: 4, length: 20, centered: true },
  { name: 'HILL4', slot: 10, family: 'hill', width: 4, height: 4, length: 20, centered: false },
  { name: 'VALLEY', slot: 11, family: 'hill', width: 8, height: -4, length: 20, centered: true },
  { name: 'VALLEY4C', slot: 12, family: 'hill', width: 4, height: -4, length: 20, centered: true },
  { name: 'VALLEY4', slot: 13, family: 'hill', width: 4, height: -4, length: 20, centered: false },
  { name: 'SBEND', slot: 14, family: 'sbend', width: 8, height: 8, zAmp: 14, centered: true },
  { name: 'HUMP', slot: 16, family: 'hump', width: 3, curve: 4, height: 1 },
  { name: 'HUMPSMALL', slot: 18, family: 'hump', width: 3, curve: 4, height: 0.3 },
  { name: 'DIP', slot: 20, family: 'dip', width: 2, curve: 4 },
  { name: 'SCREW', slot: 21, family: 'screw', width: 3, curve: 24 },
  { name: 'SNAKE', slot: 29, family: 'snake', width: 4, scale: 2 },
];

export const FAMILY_LABELS = {
  hill: 'HILL / VALLEY',
  sbend: 'SBEND',
  hump: 'HUMP',
  dip: 'DIP',
  screw: 'SCREW',
  snake: 'SNAKE',
};

export function buildVariant(variant) {
  let path;
  switch (variant.family) {
    case 'hill':
      path = buildHillValley(variant.width, variant.height, variant.length, variant.centered);
      break;
    case 'sbend':
      path = buildSBend(variant.width, variant.height, variant.zAmp, variant.centered);
      break;
    case 'hump':
      path = buildHump(variant.curve, variant.height, variant.width);
      break;
    case 'dip':
      path = buildDip(variant.curve, variant.width);
      break;
    case 'screw':
      path = buildScrew(variant.curve, variant.width);
      break;
    case 'snake':
      path = buildSnake(variant.scale, variant.width);
      break;
    default:
      throw new Error(`unknown family ${variant.family}`);
  }
  path.name = variant.name;
  path.slot = variant.slot;
  path.paramText = describeParams(variant);
  return path;
}

function describeParams(v) {
  switch (v.family) {
    case 'hill':
      return `width=${v.width} height=${v.height} length=${v.length} centered=${v.centered ? 1 : 0}`;
    case 'sbend':
      return `width=${v.width} height=${v.height} zAmp=${v.zAmp} centered=${v.centered ? 1 : 0}`;
    case 'hump':
      return `curve=${v.curve} height=${v.height} width=${v.width}`;
    case 'dip':
      return `curve=${v.curve} width=${v.width}`;
    case 'screw':
      return `curve=${v.curve} width=${v.width}`;
    case 'snake':
      return `scale=${v.scale} width=${v.width}`;
    default:
      return '';
  }
}

// --- strip mesh ----------------------------------------------------------
// Mirrors build_strip_mesh / the inline dip/snake/screw copies: (width+1)*
// (segment+1) grid vertices, last row extrapolated one unit along +z, and two
// oppositely wound quads per cell (front = face 0, back = face 1). Emitted as
// two non-indexed groups so the demo can shade the two faces differently.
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
      const lateral = f(col - widthCells * 0.5);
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

// Sample the primary centerline by arc length, returning position, up, and
// tangent interpolated between two samples.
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
