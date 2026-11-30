import { TRACK_COLS } from '../config';
import type { CellKind } from './types';

const GLYPHS: Record<string, CellKind> = {
  '.': 'road',
  _: 'road',
  '#': 'wall',
  ' ': 'gap',
  S: 'start',
  F: 'finish',
  '^': 'rampUp',
  v: 'rampDown',
  '&': 'salt',
  M: 'slug',
  $: 'health',
  '0': 'parcel',
  '1': 'parcel',
  '2': 'parcel',
  '3': 'parcel',
  '4': 'parcel',
  '5': 'parcel',
  '6': 'parcel',
  '7': 'parcel',
  '8': 'parcel',
  '9': 'parcel',
};

export function cellKind(glyph: string): CellKind {
  return GLYPHS[glyph] ?? 'road';
}

export function normalizeRow(cells: string): string {
  return cells.padEnd(TRACK_COLS, ' ').slice(0, TRACK_COLS);
}
