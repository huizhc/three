import { normalizeRow } from './glyphs';
import { SEGMENTS } from './segments';
import type { Level, LevelInstance, Segment, TrackRow } from './types';

const library = new Map<string, Segment>(SEGMENTS.map((segment) => [segment.id, segment]));

export function instantiateLevel(level: Level): LevelInstance {
  const rows: TrackRow[] = [];
  const segments: Segment[] = [];
  const turns: number[] = [];
  const paths: (string | undefined)[] = [];

  for (const ref of level.segments) {
    const segment = library.get(ref.segment);
    if (!segment) throw new Error(`Unknown segment: ${ref.segment}`);
    segments.push(segment);
    for (const row of segment.rows) {
      rows.push({ ...row, cells: normalizeRow(row.cells) });
      turns.push(segment.turnPerRow ?? 0);
      paths.push(segment.path);
    }
  }

  return { level, rows, segments, turns, paths };
}
