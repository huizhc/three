import * as THREE from 'three';
import {
  CELL_SIZE,
  LOOP_CURVE,
  LOOP_WIDTH,
  ROW_SIZE,
  SCREW_CURVE,
  SCREW_WIDTH,
  TRACK_COLS,
} from '../config';
import { cellKind, normalizeRow } from '../data/glyphs';
import type { CellKind, LevelInstance } from '../data/types';
import { buildLoopPiece } from './loop';
import type { LoopPiece } from './loop';
import { buildScrewPiece } from './screw';
import type { ScrewPiece } from './screw';
import { TrackPath } from './path';
import type { LoopRange, PathNode } from './path';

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

interface Vec3 {
  x: number;
  y: number;
  z: number;
}

function cross(a: Vec3, b: Vec3): Vec3 {
  return {
    x: a.y * b.z - a.z * b.y,
    y: a.z * b.x - a.x * b.z,
    z: a.x * b.y - a.y * b.x,
  };
}

function normalize(v: Vec3): Vec3 {
  const length = Math.hypot(v.x, v.y, v.z) || 1;
  return { x: v.x / length, y: v.y / length, z: v.z / length };
}

function forwardForAngle(angle: number): Vec3 {
  return { x: Math.sin(angle), y: 0, z: Math.cos(angle) };
}

export function buildTrack(instance: LevelInstance, cellTexture: THREE.Texture): BuiltTrack {
  const cellsByRow = instance.rows.map((row) => normalizeRow(row.cells));

  const nodes: PathNode[] = [
    { x: 0, y: 0, z: 0, distance: 0, tangent: forwardForAngle(0), up: { x: 0, y: 1, z: 0 } },
  ];
  const positions: number[] = [];
  const colors: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const grid: number[] = [];
  const loopMeshes: THREE.Mesh[] = [];
  const loops: LoopRange[] = [];

  const pose = { x: 0, y: 0, z: 0, angle: 0 };
  let activeSpecial: string | undefined;

  for (let r = 0; r < instance.rows.length; r += 1) {
    const special = instance.paths[r];
    if (special) {
      if (special !== activeSpecial) {
        activeSpecial = special;
        if (special === 'SCREW') {
          appendScrew(buildScrewPiece(SCREW_CURVE, SCREW_WIDTH), pose, nodes, loopMeshes, loops, cellTexture);
        } else {
          appendLoop(buildLoopPiece(LOOP_CURVE, LOOP_WIDTH), pose, nodes, loopMeshes, loops, cellTexture);
        }
      }
      continue;
    }
    activeSpecial = undefined;

    const cells = cellsByRow[r];
    const previous = nodes[nodes.length - 1];

    let dy = 0;
    if (cells.includes('^')) dy += RAMP_STEP;
    if (cells.includes('v')) dy -= RAMP_STEP;
    pose.y += dy;

    const turn = ((instance.turns[r] ?? 0) * Math.PI) / 180;
    const mid = pose.angle + turn / 2;
    pose.x += Math.sin(mid) * ROW_SIZE;
    pose.z += Math.cos(mid) * ROW_SIZE;
    pose.angle += turn;

    const node: PathNode = {
      x: pose.x,
      y: pose.y,
      z: pose.z,
      distance: previous.distance + ROW_SIZE,
      tangent: normalize({ x: Math.sin(mid), y: dy / ROW_SIZE, z: Math.cos(mid) }),
      up: { x: 0, y: 1, z: 0 },
    };
    nodes.push(node);
    addRoadRow(previous, node, mid, cells, positions, colors, uvs, indices, grid);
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
  group.add(mesh, gridLines, ...loopMeshes);

  const path = new TrackPath(nodes, loops);
  const startNode = nodes[Math.min(2, nodes.length - 1)];

  return {
    group,
    rowCount: instance.rows.length,
    length: path.totalLength,
    path,
    start: { x: startNode.x, y: startNode.y, z: startNode.z },
  };
}

function addRoadRow(
  a: PathNode,
  b: PathNode,
  mid: number,
  cells: string,
  positions: number[],
  colors: number[],
  uvs: number[],
  indices: number[],
  grid: number[],
): void {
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
    positions.push(ax0, a.y, az0, ax1, a.y, az1, bx1, b.y, bz1, bx0, b.y, bz0);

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

function appendLoop(
  piece: LoopPiece,
  pose: { x: number; y: number; z: number; angle: number },
  nodes: PathNode[],
  meshes: THREE.Mesh[],
  loops: LoopRange[],
  cellTexture: THREE.Texture,
): void {
  const origin: Vec3 = { x: pose.x, y: pose.y, z: pose.z };
  const forward = forwardForAngle(pose.angle);
  const upWorld: Vec3 = { x: 0, y: 1, z: 0 };
  const right = cross(forward, upWorld);
  const startDistance = nodes[nodes.length - 1].distance;

  const toWorld = (local: Vec3): Vec3 => ({
    x: origin.x + right.x * local.x + forward.x * local.z,
    y: origin.y + local.y,
    z: origin.z + right.z * local.x + forward.z * local.z,
  });
  const toWorldDir = (local: Vec3): Vec3 =>
    normalize({
      x: right.x * local.x + upWorld.x * local.y + forward.x * local.z,
      y: right.y * local.x + upWorld.y * local.y + forward.y * local.z,
      z: right.z * local.x + upWorld.z * local.y + forward.z * local.z,
    });

  // Sample 0 duplicates the entry node already in the list; append the rest so
  // the path slides from the track centre onto the drifting ribbon.
  const samples = piece.samples;
  for (let i = 1; i < samples.length; i += 1) {
    const sample = samples[i];
    const position = toWorld(sample.position);
    nodes.push({
      x: position.x,
      y: position.y,
      z: position.z,
      distance: startDistance + sample.distance,
      tangent: toWorldDir(sample.tangent),
      up: toWorldDir(sample.up),
    });
  }

  const center = toWorld(piece.center);
  loops.push({
    start: startDistance + piece.loopStart,
    end: startDistance + piece.loopEnd,
    hero: true,
    rollCamera: false,
    radius: piece.radius,
    center: { x: center.x, y: center.y, z: center.z },
    axis: { x: right.x, y: 0, z: right.z },
    // The template's center_x (driftX) is the ribbon center in the lateral
    // coordinate; the rider falls off the narrow strip when they stray beyond
    // halfWidth from it (matches the original's side-exit rule).
    lane: samples.map((s) => ({ distance: startDistance + s.distance, center: s.driftX })),
    halfWidth: piece.width * 0.5,
  });

  const local = piece.strip.positions;
  const world = new Float32Array(local.length);
  for (let i = 0; i < local.length; i += 3) {
    const point = toWorld({ x: local[i], y: local[i + 1], z: local[i + 2] });
    world[i] = point.x;
    world[i + 1] = point.y;
    world[i + 2] = point.z;
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(world, 3));
  geometry.setAttribute('uv', new THREE.BufferAttribute(piece.strip.uvs, 2));
  geometry.setIndex(piece.strip.indices);

  // Like the original's paired quads (Slide0.tga front / Back.tga back): the
  // riding surface (ring inside) is opaque while the outer shell (ring outside)
  // is semi-transparent, so the loop doesn't wall off the view of the snail.
  // The strip's CCW face points to the ring OUTSIDE, so FrontSide is the outer
  // shell (transparent) and BackSide is the riding surface (opaque).
  const outerShell = new THREE.Mesh(
    geometry,
    new THREE.MeshBasicMaterial({
      map: cellTexture,
      color: 0x4d63c8,
      side: THREE.FrontSide,
      transparent: true,
      opacity: 0.4,
      depthWrite: false,
    }),
  );
  const ridingSurface = new THREE.Mesh(
    geometry,
    new THREE.MeshBasicMaterial({ map: cellTexture, color: 0x4d63c8, side: THREE.BackSide }),
  );
  meshes.push(outerShell, ridingSurface);

  // Continue the track from the piece's exit sample (forward 13, drifted).
  const exit = toWorld(samples[samples.length - 1].position);
  pose.x = exit.x;
  pose.y = exit.y;
  pose.z = exit.z;
}

function appendScrew(
  piece: ScrewPiece,
  pose: { x: number; y: number; z: number; angle: number },
  nodes: PathNode[],
  meshes: THREE.Mesh[],
  loops: LoopRange[],
  cellTexture: THREE.Texture,
): void {
  const origin: Vec3 = { x: pose.x, y: pose.y, z: pose.z };
  const forward = forwardForAngle(pose.angle);
  const upWorld: Vec3 = { x: 0, y: 1, z: 0 };
  const right = cross(forward, upWorld);
  const startDistance = nodes[nodes.length - 1].distance;

  const toWorld = (local: Vec3): Vec3 => ({
    x: origin.x + right.x * local.x + forward.x * local.z,
    y: origin.y + local.y,
    z: origin.z + right.z * local.x + forward.z * local.z,
  });
  const toWorldDir = (local: Vec3): Vec3 =>
    normalize({
      x: right.x * local.x + upWorld.x * local.y + forward.x * local.z,
      y: right.y * local.x + upWorld.y * local.y + forward.y * local.z,
      z: right.z * local.x + upWorld.z * local.y + forward.z * local.z,
    });

  // Sample 0 duplicates the entry node already in the list; append the rest so
  // the straight centreline continues while the surface twists under it.
  const samples = piece.samples;
  for (let i = 1; i < samples.length; i += 1) {
    const sample = samples[i];
    const position = toWorld(sample.position);
    nodes.push({
      x: position.x,
      y: position.y,
      z: position.z,
      distance: startDistance + sample.distance,
      tangent: toWorldDir(sample.tangent),
      up: toWorldDir(sample.up),
    });
  }

  loops.push({
    start: startDistance + piece.laneStart,
    end: startDistance + piece.laneEnd,
    hero: false,
    rollCamera: true,
    radius: 0,
    center: { x: 0, y: 0, z: 0 },
    axis: { x: 0, y: 0, z: 0 },
    lane: samples.map((s) => ({ distance: startDistance + s.distance, center: s.driftX })),
    halfWidth: piece.width * 0.5,
  });

  const local = piece.strip.positions;
  const world = new Float32Array(local.length);
  for (let i = 0; i < local.length; i += 3) {
    const point = toWorld({ x: local[i], y: local[i + 1], z: local[i + 2] });
    world[i] = point.x;
    world[i + 1] = point.y;
    world[i + 2] = point.z;
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(world, 3));
  geometry.setAttribute('uv', new THREE.BufferAttribute(piece.strip.uvs, 2));
  geometry.setIndex(piece.strip.indices);

  // The surface turns through a full revolution, so it must show from both
  // sides: one opaque double-sided ribbon (the original textures both faces).
  const ribbon = new THREE.Mesh(
    geometry,
    new THREE.MeshBasicMaterial({ map: cellTexture, color: 0x4d63c8, side: THREE.DoubleSide }),
  );
  meshes.push(ribbon);

  // Continue the track from the piece's exit sample (straight ahead).
  const exit = toWorld(samples[samples.length - 1].position);
  pose.x = exit.x;
  pose.y = exit.y;
  pose.z = exit.z;
}
