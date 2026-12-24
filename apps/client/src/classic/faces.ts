/**
 * Life of Leisure's freshness smiley (DESIGN decision log 2026-10-14): smile = full happiness,
 * meh = half, frown = nothing. One 7x7 pattern, drawn into the pixel window (`paintFace`) and as
 * an SVG in the map tooltip (`FaceIcon`), so both show the same face.
 */
import { C, PALETTE, put, type Surface } from '@jones2/pixelart';
import type { ActionOption } from '@jones2/sim';

export type Face = NonNullable<ActionOption['face']>;

/** 'x' ink, 'o' the face's fill, '.' transparent. Same height as a glyph. */
export const FACE_ROWS: Record<Face, readonly string[]> = {
  smile: ['.xxxxx.', 'xooooox', 'xoxoxox', 'xooooox', 'xxoooxx', 'xoxxxox', '.xxxxx.'],
  meh: ['.xxxxx.', 'xooooox', 'xoxoxox', 'xooooox', 'xooooox', 'xoxxxox', '.xxxxx.'],
  frown: ['.xxxxx.', 'xooooox', 'xoxoxox', 'xooooox', 'xoxxxox', 'xxoooxx', '.xxxxx.'],
};

export const FACE_W = 7;

/** Green for fresh, gold for half, red for spent. Palette indices. */
export const FACE_FILL: Record<Face, number> = { smile: C.green!, meh: C.gold!, frown: C.red! };

/** What each face means, for a title or a screen reader. */
export const FACE_MEANING: Record<Face, string> = {
  smile: 'fresh: full happiness',
  meh: 'wearing out: half happiness',
  frown: 'worn out: no happiness this time',
};

export function paintFace(s: Surface, x: number, y: number, face: Face): void {
  FACE_ROWS[face].forEach((row, j) => {
    for (let i = 0; i < row.length; i++) {
      const ch = row[i];
      if (ch === 'x') put(s, x + i, y + j, C.ink!);
      else if (ch === 'o') put(s, x + i, y + j, FACE_FILL[face]);
    }
  });
}

/** A palette index as a CSS colour. */
export function cssColour(index: number): string {
  const [r, g, b] = PALETTE.colors[index]!;
  return `rgb(${r}, ${g}, ${b})`;
}
