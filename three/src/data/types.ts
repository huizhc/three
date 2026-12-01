export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export interface ParcelSpec {
  id: number;
  x: number;
  y: number;
  z: number;
}

export interface RowMeta {
  path?: string;
  ring?: string;
  parcel?: ParcelSpec;
  message?: string;
  noFall?: boolean;
}

export interface TrackRow {
  cells: string;
  meta?: RowMeta;
}

export type CellKind =
  | 'road'
  | 'wall'
  | 'gap'
  | 'start'
  | 'finish'
  | 'rampUp'
  | 'rampDown'
  | 'parcel'
  | 'salt'
  | 'slug'
  | 'health';

export interface Segment {
  id: string;
  name: string;
  rows: TrackRow[];
  turnPerRow?: number;
  // Special path template injected for every row of this segment
  // (e.g. 'LOOPTHELOOP'). The rows still supply collision and width.
  path?: string;
}

export interface SegmentRef {
  segment: string;
  angle?: number;
  duration?: number;
  sample?: string;
  message?: string;
}

export type GameMode = 'tutorial' | 'arcade' | 'challenge' | 'timetrial';

export interface Level {
  name: string;
  mode: GameMode;
  track: number;
  background: string;
  fringe: string;
  parcels: number;
  quota: number;
  speed: number;
  salt: number;
  segments: SegmentRef[];
}

export interface LevelInstance {
  level: Level;
  rows: TrackRow[];
  segments: Segment[];
  turns: number[];
  paths: (string | undefined)[];
}
