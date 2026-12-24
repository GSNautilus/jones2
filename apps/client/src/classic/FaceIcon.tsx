/** The freshness smiley as crisp SVG pixels, for the HTML map tooltip (see faces.ts). */
import type { ReactElement } from 'react';
import { C } from '@jones2/pixelart';
import { FACE_FILL, FACE_MEANING, FACE_ROWS, FACE_W, cssColour, type Face } from './faces';

export function FaceIcon({ face, label, size = 14 }: { face: Face; label?: string; size?: number }) {
  const title = label ? `${label}: ${FACE_MEANING[face]}` : FACE_MEANING[face];
  const cells: ReactElement[] = [];
  FACE_ROWS[face].forEach((row, y) => {
    for (let x = 0; x < row.length; x++) {
      const ch = row[x];
      if (ch === '.') continue;
      const fill = cssColour(ch === 'x' ? C.ink! : FACE_FILL[face]);
      cells.push(<rect key={`${x},${y}`} x={x} y={y} width={1} height={1} fill={fill} />);
    }
  });
  return (
    <svg
      className="classic-face"
      viewBox={`0 0 ${FACE_W} ${FACE_ROWS[face].length}`}
      width={size}
      height={size}
      shapeRendering="crispEdges"
      role="img"
      aria-label={title}
    >
      <title>{title}</title>
      {cells}
    </svg>
  );
}
