import * as THREE from 'three';
import { CELL_SIZE, ROW_SIZE, TRACK_COLS } from '../config';
import { cellKind, normalizeRow } from '../data/glyphs';
import type { CellKind, LevelInstance } from '../data/types';
import { TrackPath } from './path';
import type { PathNode } from './path';

const RAMP_STEP = 0.32;

const PALETTE: Record<CellKind, THREE.Color> = {
  road: new THREE.Color(0x323a63),
  wall: new THREE.Color(0x7d8fff),
  gap: new THREE.Color(0x000000),
  start: new THREE.Color(0x2fe08a),
  finish: new THREE.Color(0xffd24a),
  rampUp: new THREE.Color(0x3a4676),
  rampDown: new THREE.Color(0x3a4676),
  parcel: new THREE.Color(0x3a3f6b),
  salt: new THREE.Color(0x46527c),
  slug: new THREE.Color(0x353d66),
  health: new THREE.Color(0x2e5f66),
};

export interface BuiltTrack {
  group: THREE.Group;
  rowCount: number;
  length: number;
  path: TrackPath;
  start: { x: number; y: number; z: number };
}

export function buildTrack(instance: LevelInstance, cellTexture: THREE.Texture): BuiltTrack {
  const cellsByRow = instance.rows.map((row) => normalizeRow(row.cells));

  const nodes: PathNode[] = [];
  let x = 0;
  let y = 0;
  let z = 0;
  let angle = 0;
  nodes.push({ x, y, z, angle, distance: 0 });

  for (let r = 0; r < instance.rows.length; r += 1) {
    const cells = cellsByRow[r];
    if (cells.includes('^')) y += RAMP_STEP;
    if (cells.includes('v')) y -= RAMP_STEP;

    const turn = ((instance.turns[r] ?? 0) * Math.PI) / 180;
    const mid = angle + turn / 2;
    x += Math.sin(mid) * ROW_SIZE;
    z += Math.cos(mid) * ROW_SIZE;
    angle += turn;

    nodes.push({ x, y, z, angle, distance: (r + 1) * ROW_SIZE });
  }

  const positions: number[] = [];
  const colors: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const grid: number[] = [];

  for (let r = 0; r < instance.rows.length; r += 1) {
    const cells = cellsByRow[r];
    const a = nodes[r];
    const b = nodes[r + 1];
    const mid = a.angle + (b.angle - a.angle) / 2;
    const rightX = -Math.cos(mid);
    const rightZ = Math.sin(mid);

    for (let c = 0; c < TRACK_COLS; c += 1) {
      const kind = cellKind(cells[c] ?? ' ');
      if (kind === 'gap') continue;

      const u0 = (c - TRACK_COLS / 2) * CELL_SIZE;
      const u1 = u0 + CELL_SIZE;

      const ax0 = a.x + rightX * u0;
      const az0 = a.z + rightZ * u0;
      const ax1 = a.x + rightX * u1;
      const az1 = a.z + rightZ * u1;
      const bx0 = b.x + rightX * u0;
      const bz0 = b.z + rightZ * u0;
      const bx1 = b.x + rightX * u1;
      const bz1 = b.z + rightZ * u1;

      const base = positions.length / 3;
      positions.push(
        ax0, a.y, az0,
        ax1, a.y, az1,
        bx1, b.y, bz1,
        bx0, b.y, bz0,
      );

      const color = PALETTE[kind];
      for (let i = 0; i < 4; i += 1) colors.push(color.r, color.g, color.b);
      uvs.push(0, 0, 1, 0, 1, 1, 0, 1);
      indices.push(base, base + 2, base + 1, base, base + 3, base + 2);

      const gy0 = a.y + 0.02;
      const gy1 = b.y + 0.02;
      grid.push(
        ax0, gy0, az0, ax1, gy0, az1,
        ax1, gy0, az1, bx1, gy1, bz1,
        bx1, gy1, bz1, bx0, gy1, bz0,
        bx0, gy1, bz0, ax0, gy0, az0,
      );
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();

  const mesh = new THREE.Mesh(
    geometry,
    new THREE.MeshBasicMaterial({ map: cellTexture, vertexColors: true, side: THREE.DoubleSide }),
  );

  const gridGeometry = new THREE.BufferGeometry();
  gridGeometry.setAttribute('position', new THREE.Float32BufferAttribute(grid, 3));
  const gridLines = new THREE.LineSegments(
    gridGeometry,
    new THREE.LineBasicMaterial({
      color: 0x9fb4ff,
      transparent: true,
      opacity: 0.3,
      depthWrite: false,
    }),
  );

  const group = new THREE.Group();
  group.add(mesh, gridLines);

  const path = new TrackPath(nodes);
  const startNode = nodes[Math.min(2, nodes.length - 1)];

  return {
    group,
    rowCount: instance.rows.length,
    length: path.totalLength,
    path,
    start: { x: startNode.x, y: startNode.y, z: startNode.z },
  };
}
