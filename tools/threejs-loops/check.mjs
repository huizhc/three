// Sanity-check the exact LOOPTHELOOP port without a browser.
// Run: node tools/threejs-loops/check.mjs
import assert from 'node:assert/strict';
import { VARIANTS, buildLoop, pointAt } from './path.js';

const EXPECTED = {
  LOOPTHELOOP: { curveCount: 37, segmentCount: 51, width: 3 },
  LOOPTHELOOP2: { curveCount: 37, segmentCount: 51, width: 2 },
  LOOPTHELOOP4: { curveCount: 50, segmentCount: 64, width: 4 },
  LOOPTHELOOPT2: { curveCount: 18, segmentCount: 32, width: 2 },
  LOOPTHELOOPT3: { curveCount: 18, segmentCount: 32, width: 3 },
  LOOPTHELOOPT4: { curveCount: 18, segmentCount: 32, width: 4 },
};

for (const variant of VARIANTS) {
  const path = buildLoop(variant.curve, variant.width);
  const want = EXPECTED[variant.name];
  assert.equal(path.curveCount, want.curveCount, `${variant.name} curveCount`);
  assert.equal(path.segmentCount, want.segmentCount, `${variant.name} segmentCount`);
  assert.equal(path.widthCells, want.width);

  // Grid vertices and non-indexed triangle vertices.
  assert.equal(path.vertexCount, (variant.width + 1) * (path.segmentCount + 1));
  const triangles = 2 * 2 * variant.width * path.segmentCount;
  assert.equal(path.positions.length / 3, triangles * 3, `${variant.name} triangles`);

  // Every coordinate must be finite.
  for (const value of path.positions) assert.ok(Number.isFinite(value), `${variant.name} finite`);
  for (const sample of path.samples) {
    assert.ok(Number.isFinite(sample.position.x));
    assert.ok(Number.isFinite(sample.position.y));
    assert.ok(Number.isFinite(sample.position.z));
  }

  // The loop closes back onto the departure line at z = 7.
  const entry = path.samples[7].position;
  const exit = path.samples[path.curveCount + 7].position;
  assert.ok(Math.abs(entry.z - 7) < 1e-3, `${variant.name} loop entry z`);
  assert.ok(Math.abs(exit.z - 7) < 1e-3, `${variant.name} loop exit z`);
  assert.ok(Math.abs(entry.y) < 1e-3 && Math.abs(exit.y) < 1e-3);

  // Arc-length sampling stays bounded and finite.
  for (let i = 0; i <= 20; i++) {
    const p = pointAt(path, (path.totalLength * i) / 20);
    for (const v of [p.position.x, p.position.y, p.position.z, p.up.x, p.tangent.z]) {
      assert.ok(Number.isFinite(v));
    }
  }

  const { min, max } = path.bounds;
  console.log(
    `${variant.name.padEnd(16)} curve=${String(path.curveValue).padEnd(3)} ` +
      `width=${variant.width} R=${path.radius.toFixed(4)} ` +
      `samples=${path.segmentCount} loop=${path.curveCount} ` +
      `len=${path.totalLength.toFixed(2)} ` +
      `y=[${min.y.toFixed(2)}, ${max.y.toFixed(2)}] ` +
      `z=[${min.z.toFixed(2)}, ${max.z.toFixed(2)}]`,
  );
}

console.log('\nAll LOOPTHELOOP variants verified.');
