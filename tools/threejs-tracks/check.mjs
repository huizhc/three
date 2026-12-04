// Sanity-check the six exact special-track ports without a browser.
// Run: node tools/threejs-tracks/check.mjs
import assert from 'node:assert/strict';
import { VARIANTS, buildVariant, pointAt } from './path.js';

// Expected sample/curve counts derived by hand from the constructors.
const EXPECTED = {
  HILL: { segmentCount: 22, curveCount: 20, width: 8 },
  HILL4C: { segmentCount: 22, curveCount: 20, width: 4 },
  HILL4: { segmentCount: 22, curveCount: 20, width: 4 },
  VALLEY: { segmentCount: 22, curveCount: 20, width: 8 },
  VALLEY4C: { segmentCount: 22, curveCount: 20, width: 4 },
  VALLEY4: { segmentCount: 22, curveCount: 20, width: 4 },
  SBEND: { segmentCount: 26, width: 8 },
  HUMP: { segmentCount: 30, curveCount: 16, width: 3 },
  HUMPSMALL: { segmentCount: 30, curveCount: 16, width: 3 },
  DIP: { segmentCount: 22, curveCount: 20, width: 2 },
  SCREW: { segmentCount: 32, curveCount: 24, width: 3 },
  SNAKE: { segmentCount: 27, curveCount: 18, width: 4 },
};

for (const variant of VARIANTS) {
  const path = buildVariant(variant);
  const want = EXPECTED[variant.name];
  assert.ok(want, `unexpected variant ${variant.name}`);

  assert.equal(path.segmentCount, want.segmentCount, `${variant.name} segmentCount`);
  assert.equal(path.widthCells, want.width, `${variant.name} width`);
  if (want.curveCount !== undefined) {
    assert.equal(path.curveCount, want.curveCount, `${variant.name} curveCount`);
  }

  // Grid vertices and non-indexed triangle vertices.
  assert.equal(
    path.vertexCount,
    (variant.width + 1) * (path.segmentCount + 1),
    `${variant.name} vertexCount`,
  );
  const triangles = 4 * variant.width * path.segmentCount;
  assert.equal(path.positions.length / 3, triangles * 3, `${variant.name} triangles`);

  // All coordinates finite.
  for (const value of path.positions) {
    assert.ok(Number.isFinite(value), `${variant.name} finite position`);
  }
  for (const s of path.samples) {
    for (const k of ['x', 'y', 'z']) {
      assert.ok(Number.isFinite(s.position[k]), `${variant.name} sample.${k}`);
    }
  }

  // Arc length is positive and the sampler stays bounded/finite.
  assert.ok(path.totalLength > 0, `${variant.name} length`);
  for (let i = 0; i <= 20; i++) {
    const p = pointAt(path, (path.totalLength * i) / 20);
    for (const v of [p.position.x, p.position.y, p.position.z, p.up.y, p.tangent.z]) {
      assert.ok(Number.isFinite(v), `${variant.name} pointAt finite`);
    }
  }

  const { min, max } = path.bounds;
  console.log(
    `${variant.name.padEnd(11)} slot ${String(variant.slot).padEnd(2)} ` +
      `w=${variant.width} samples=${String(path.segmentCount).padEnd(2)} ` +
      `len=${path.totalLength.toFixed(2).padStart(6)} ` +
      `y=[${min.y.toFixed(2).padStart(6)}, ${max.y.toFixed(2).padStart(5)}] ` +
      `z=[${min.z.toFixed(2).padStart(6)}, ${max.z.toFixed(2).padStart(6)}]`,
  );
}

// Family-specific shape spot checks.
const hill = buildVariant(VARIANTS.find((v) => v.name === 'HILL'));
assert.ok(Math.abs(hill.bounds.max.y - 4) < 0.05, 'HILL peaks at height 4');

const valley = buildVariant(VARIANTS.find((v) => v.name === 'VALLEY'));
assert.ok(Math.abs(valley.bounds.min.y + 4) < 0.05, 'VALLEY bottoms at -4');

const sbend = buildVariant(VARIANTS.find((v) => v.name === 'SBEND'));
assert.ok(Math.abs(sbend.bounds.max.y - 8) < 0.05, 'SBEND climbs to height 8');

const hump = buildVariant(VARIANTS.find((v) => v.name === 'HUMP'));
assert.ok(Math.abs(hump.bounds.max.y - 2 * hump.wave) < 0.05, 'HUMP peak = 2*wave');

const dip = buildVariant(VARIANTS.find((v) => v.name === 'DIP'));
assert.ok(Math.abs(dip.bounds.min.y + 2 * dip.radius) < 0.05, 'DIP depth = 2*radius');

const snake = buildVariant(VARIANTS.find((v) => v.name === 'SNAKE'));
assert.ok(snake.bounds.min.y < -1.9, 'SNAKE dips below -1.9');

console.log('\nAll six special-track families verified.');
