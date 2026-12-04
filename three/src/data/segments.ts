import { SCREW_CURVE } from '../config';
import type { Segment, TrackRow } from './types';

const FLAT = '#........#';
const RAMP_UP = '#...^^...#';
const RAMP_DOWN = '#...vv...#';
const START_ROW = '#...SS...#';
const FINISH_ROW = '#...FF...#';
const HOLE = '#..  ....#';
const PARCEL_A = '#0..2..4.#';
const PARCEL_B = '#.1..3..5#';
const SALT_ROW = '#..&&&...#';
const SLUG_ROW = '#...M....#';
const HEALTH_ROW = '#....$...#';

function rows(cells: string[]): TrackRow[] {
  return cells.map((line) => ({ cells: line }));
}

function repeat(line: string, count: number): string[] {
  return Array.from({ length: count }, () => line);
}

export const SEGMENTS: Segment[] = [
  { id: 'START', name: 'Start', rows: rows([FLAT, FLAT, START_ROW, FLAT]) },
  { id: 'PAD', name: 'Padding', rows: rows(repeat(FLAT, 4)) },
  { id: 'STRAIGHT', name: 'Straight', rows: rows(repeat(FLAT, 16)) },
  {
    id: 'LOOPTHELOOP',
    name: 'Loop the Loop',
    // curve_count(37) + lead-in(7) + departure(7) = 51 path samples.
    rows: rows(repeat(FLAT, 51)),
    path: 'LOOPTHELOOP',
  },
  {
    id: 'SCREW',
    name: 'Screw',
    // Rows must equal the piece's sample count (curve_count + lead-in 3 +
    // departure 5) so authored rows stay aligned with the path advance.
    rows: rows(repeat(FLAT, SCREW_CURVE + 8)),
    path: 'SCREW',
  },
  { id: 'CURVE_LEFT', name: 'Curve Left', rows: rows(repeat(FLAT, 10)), turnPerRow: -3 },
  { id: 'HILL_UP', name: 'Hill Up', rows: rows(repeat(RAMP_UP, 8)) },
  { id: 'CURVE_RIGHT', name: 'Curve Right', rows: rows(repeat(FLAT, 10)), turnPerRow: 3 },
  { id: 'HOLE', name: 'Hole', rows: rows([FLAT, HOLE, HOLE, FLAT]) },
  {
    id: 'PARCELS',
    name: 'Parcel Run',
    rows: rows([FLAT, PARCEL_A, FLAT, PARCEL_B, FLAT, PARCEL_A, FLAT, PARCEL_B, FLAT]),
  },
  { id: 'SALT', name: 'Salt Flats', rows: rows([FLAT, SALT_ROW, SALT_ROW, FLAT]) },
  { id: 'SLUGS', name: 'Slug Alley', rows: rows([FLAT, SLUG_ROW, FLAT, SLUG_ROW, FLAT]) },
  { id: 'HEALTH', name: 'Health', rows: rows([FLAT, HEALTH_ROW, FLAT]) },
  { id: 'HILL_DOWN', name: 'Hill Down', rows: rows(repeat(RAMP_DOWN, 8)) },
  { id: 'RUN_OUT', name: 'Run Out', rows: rows(repeat(FLAT, 10)) },
  { id: 'FINISH', name: 'Finish', rows: rows([FLAT, FINISH_ROW, FINISH_ROW, FLAT]) },
];
