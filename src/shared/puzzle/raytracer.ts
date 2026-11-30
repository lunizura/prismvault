import {
  DIR_DELTA,
  GRID_SIZE,
  OPPOSITE_DIR,
  type BeamSegment,
  type CellDef,
  type Direction,
  type MirrorOrientation,
  type PuzzleSpec,
  type TraceResult,
} from './types.ts';

/**
 * Reflects an incoming travel direction off a 45-degree mirror.
 *
 * Orientation 0 ('/'):
 *   Going North (0) -> East  (1)
 *   Going East  (1) -> North (0)
 *   Going South (2) -> West  (3)
 *   Going West  (3) -> South (2)
 *
 * Orientation 1 ('\'):
 *   Going North (0) -> West  (3)
 *   Going West  (3) -> North (0)
 *   Going South (2) -> East  (1)
 *   Going East  (1) -> South (2)
 */
export function reflectDirection(
  travelDir: Direction,
  orientation: MirrorOrientation
): Direction {
  if (orientation === 0) {
    // '/' mirror
    switch (travelDir) {
      case 0:
        return 1;
      case 1:
        return 0;
      case 2:
        return 3;
      case 3:
        return 2;
    }
  } else {
    // '\' mirror
    switch (travelDir) {
      case 0:
        return 3;
      case 3:
        return 0;
      case 2:
        return 1;
      case 1:
        return 2;
    }
  }
}

type RayQueueItem = {
  row: number;
  col: number;
  dir: Direction;
  isSplit: boolean;
  depth: number;
  fromEmitter: boolean;
};

/**
 * Traces all optical beams through a 6x6 board for a given array of mirror/splitter orientations.
 * Cycle-safe via visited (row, col, dir) state array; worst-case O(GRID_SIZE^2 * 4).
 */
export function traceBoard(
  cells: readonly CellDef[],
  orientations: readonly MirrorOrientation[],
  targetCount: number,
  gridSize: number = GRID_SIZE
): TraceResult {
  const segments: BeamSegment[] = [];
  const litSet = new Set<number>();
  const activeOpticSet = new Set<number>();
  const visited = new Uint8Array(gridSize * gridSize * 4);
  const queue: RayQueueItem[] = [];

  for (let i = 0; i < cells.length; i++) {
    const cell = cells[i];
    if (cell && cell.kind === 'emitter' && cell.dir !== undefined) {
      queue.push({
        row: cell.row,
        col: cell.col,
        dir: cell.dir,
        isSplit: false,
        depth: 0,
        fromEmitter: true,
      });
    }
  }

  let head = 0;
  while (head < queue.length) {
    const ray = queue[head++];
    if (!ray) continue;

    if (ray.row < 0 || ray.row >= gridSize || ray.col < 0 || ray.col >= gridSize) {
      continue;
    }

    const stateKey = (ray.row * gridSize + ray.col) * 4 + ray.dir;
    if (visited[stateKey] === 1) {
      continue;
    }
    visited[stateKey] = 1;

    const cellIdx = ray.row * gridSize + ray.col;
    const cell = cells[cellIdx];
    if (!cell) continue;

    const entryEdge: Direction | 'center' = ray.fromEmitter
      ? 'center'
      : (OPPOSITE_DIR[ray.dir] ?? 'center');

    if (ray.fromEmitter) {
      // Emitter fires out of its center toward `ray.dir`
      segments.push({
        row: ray.row,
        col: ray.col,
        from: 'center',
        to: ray.dir,
        dir: ray.dir,
        isSplit: false,
        depth: ray.depth,
      });
      const delta = DIR_DELTA[ray.dir];
      if (delta) {
        queue.push({
          row: ray.row + delta.dr,
          col: ray.col + delta.dc,
          dir: ray.dir,
          isSplit: false,
          depth: ray.depth + 1,
          fromEmitter: false,
        });
      }
      continue;
    }

    switch (cell.kind) {
      case 'empty': {
        segments.push({
          row: ray.row,
          col: ray.col,
          from: entryEdge,
          to: ray.dir,
          dir: ray.dir,
          isSplit: ray.isSplit,
          depth: ray.depth,
        });
        const delta = DIR_DELTA[ray.dir];
        if (delta) {
          queue.push({
            row: ray.row + delta.dr,
            col: ray.col + delta.dc,
            dir: ray.dir,
            isSplit: ray.isSplit,
            depth: ray.depth + 1,
            fromEmitter: false,
          });
        }
        break;
      }

      case 'wall':
      case 'emitter': {
        // Beam terminates at the wall/emitter housing edge (no center penetration)
        break;
      }

      case 'target': {
        // Crystal receptor absorbs and locks onto the beam at its core
        segments.push({
          row: ray.row,
          col: ray.col,
          from: entryEdge,
          to: 'center',
          dir: ray.dir,
          isSplit: ray.isSplit,
          depth: ray.depth,
        });
        if (cell.targetIndex !== undefined) {
          litSet.add(cell.targetIndex);
        }
        break;
      }

      case 'mirror': {
        const rotIdx = cell.rotatableIndex;
        const orientation: MirrorOrientation =
          rotIdx !== undefined ? (orientations[rotIdx] ?? 0) : 0;
        const outDir = reflectDirection(ray.dir, orientation);
        activeOpticSet.add(cellIdx);

        // Split into two crisp half-segments meeting at cell center so SVG polyline bends cleanly
        segments.push({
          row: ray.row,
          col: ray.col,
          from: entryEdge,
          to: 'center',
          dir: ray.dir,
          isSplit: ray.isSplit,
          depth: ray.depth,
        });
        segments.push({
          row: ray.row,
          col: ray.col,
          from: 'center',
          to: outDir,
          dir: outDir,
          isSplit: ray.isSplit,
          depth: ray.depth + 1,
        });

        const delta = DIR_DELTA[outDir];
        if (delta) {
          queue.push({
            row: ray.row + delta.dr,
            col: ray.col + delta.dc,
            dir: outDir,
            isSplit: ray.isSplit,
            depth: ray.depth + 2,
            fromEmitter: false,
          });
        }
        break;
      }

      case 'splitter': {
        const rotIdx = cell.rotatableIndex;
        const orientation: MirrorOrientation =
          rotIdx !== undefined ? (orientations[rotIdx] ?? 0) : 0;
        const reflectedDir = reflectDirection(ray.dir, orientation);
        activeOpticSet.add(cellIdx);

        // Incoming half-segment into prism center
        segments.push({
          row: ray.row,
          col: ray.col,
          from: entryEdge,
          to: 'center',
          dir: ray.dir,
          isSplit: ray.isSplit,
          depth: ray.depth,
        });

        // 1. Transmitted ray continues straight through
        segments.push({
          row: ray.row,
          col: ray.col,
          from: 'center',
          to: ray.dir,
          dir: ray.dir,
          isSplit: ray.isSplit,
          depth: ray.depth + 1,
        });
        const straightDelta = DIR_DELTA[ray.dir];
        if (straightDelta) {
          queue.push({
            row: ray.row + straightDelta.dr,
            col: ray.col + straightDelta.dc,
            dir: ray.dir,
            isSplit: ray.isSplit,
            depth: ray.depth + 2,
            fromEmitter: false,
          });
        }

        // 2. Reflected ray branches 90 degrees
        segments.push({
          row: ray.row,
          col: ray.col,
          from: 'center',
          to: reflectedDir,
          dir: reflectedDir,
          isSplit: true,
          depth: ray.depth + 1,
        });
        const reflDelta = DIR_DELTA[reflectedDir];
        if (reflDelta) {
          queue.push({
            row: ray.row + reflDelta.dr,
            col: ray.col + reflDelta.dc,
            dir: reflectedDir,
            isSplit: true,
            depth: ray.depth + 2,
            fromEmitter: false,
          });
        }
        break;
      }
    }
  }

  const litTargetIndices = Array.from(litSet).sort((a, b) => a - b);
  return {
    segments,
    litTargetIndices,
    litTargetCount: litTargetIndices.length,
    totalTargets: targetCount,
    isSolved: targetCount > 0 && litTargetIndices.length === targetCount,
    activeOpticCells: Array.from(activeOpticSet),
  };
}

export function tracePuzzle(
  puzzle: PuzzleSpec,
  orientations: readonly MirrorOrientation[]
): TraceResult {
  return traceBoard(puzzle.cells, orientations, puzzle.targetCount, puzzle.gridSize);
}
