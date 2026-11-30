import { ROW_SIZE } from '../config';

export interface PathNode {
  x: number;
  y: number;
  z: number;
  angle: number;
  distance: number;
}

export interface PathSample {
  position: { x: number; y: number; z: number };
  forward: { x: number; z: number };
  slope: number;
}

export class TrackPath {
  readonly nodes: PathNode[];
  readonly totalLength: number;

  constructor(nodes: PathNode[]) {
    if (nodes.length < 2) throw new Error('TrackPath needs at least two nodes');
    this.nodes = nodes;
    this.totalLength = nodes[nodes.length - 1].distance;
  }

  sample(distance: number): PathSample {
    const clamped = Math.min(Math.max(distance, 0), this.totalLength);
    const lastRow = this.nodes.length - 2;
    const row = Math.min(Math.floor(clamped / ROW_SIZE), lastRow);
    const a = this.nodes[row];
    const b = this.nodes[row + 1];

    const span = b.distance - a.distance || ROW_SIZE;
    const t = (clamped - a.distance) / span;
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    const horizontal = Math.hypot(dx, dz) || 1;

    return {
      position: {
        x: a.x + dx * t,
        y: a.y + (b.y - a.y) * t,
        z: a.z + dz * t,
      },
      forward: { x: dx / horizontal, z: dz / horizontal },
      slope: (b.y - a.y) / horizontal,
    };
  }
}
