import { createPrng, getPuzzleNumber, pickRandom, randInt, shuffleInPlace } from './prng.ts';
import { reflectDirection, traceBoard } from './raytracer.ts';
import {
  DIR_DELTA,
  GRID_SIZE,
  type CellDef,
  type Direction,
  type MirrorOrientation,
  type PuzzleMode,
  type PuzzleSpec,
  type RotatablePiece,
} from './types.ts';

type EmitterCandidate = {
  row: number;
  col: number;
  dir: Direction;
};

type StepCandidate = {
  row: number;
  col: number;
  dist: number;
};

function buildPerimeterEmitters(): EmitterCandidate[] {
  const list: EmitterCandidate[] = [];
  for (let i = 1; i < GRID_SIZE - 1; i++) {
    list.push({ row: 0, col: i, dir: 2 }); // Top edge firing South
    list.push({ row: GRID_SIZE - 1, col: i, dir: 0 }); // Bottom edge firing North
    list.push({ row: i, col: 0, dir: 1 }); // Left edge firing East
    list.push({ row: i, col: GRID_SIZE - 1, dir: 3 }); // Right edge firing West
  }
  return list;
}

const PERIMETER_EMITTERS = buildPerimeterEmitters();

function idxOf(row: number, col: number): number {
  return row * GRID_SIZE + col;
}

function inBounds(row: number, col: number): boolean {
  return row >= 0 && row < GRID_SIZE && col >= 0 && col < GRID_SIZE;
}

/**
 * Finds all empty, uncrossed cells along a ray starting one cell ahead of (row, col).
 */
function findRayOpenSteps(
  startRow: number,
  startCol: number,
  dir: Direction,
  occupied: ReadonlySet<number>,
  maxSteps: number = GRID_SIZE - 1
): StepCandidate[] {
  const delta = DIR_DELTA[dir];
  if (!delta) return [];
  const results: StepCandidate[] = [];
  let r = startRow + delta.dr;
  let c = startCol + delta.dc;
  let dist = 1;
  while (inBounds(r, c) && dist <= maxSteps) {
    const key = idxOf(r, c);
    if (occupied.has(key)) {
      break;
    }
    results.push({ row: r, col: c, dist });
    r += delta.dr;
    c += delta.dc;
    dist++;
  }
  return results;
}

function markRayPassage(
  startRow: number,
  startCol: number,
  dir: Direction,
  dist: number,
  rayPassage: Set<number>
): void {
  const delta = DIR_DELTA[dir];
  if (!delta) return;
  for (let step = 1; step <= dist; step++) {
    rayPassage.add(idxOf(startRow + delta.dr * step, startCol + delta.dc * step));
  }
}

type CandidateBoard = {
  cells: CellDef[];
  rotatables: RotatablePiece[];
  solvedOrientations: MirrorOrientation[];
  targetCount: number;
};

/**
 * Synthesizes a valid solved 6x6 optical branching tree:
 * Emitter -> [mirrors & 1-2 splitters] -> 2-3 absorbing targets + walls + 1-2 decoy optics.
 */
function synthesizeCandidate(rng: () => number): CandidateBoard | null {
  const cells: CellDef[] = [];
  for (let r = 0; r < GRID_SIZE; r++) {
    for (let c = 0; c < GRID_SIZE; c++) {
      cells.push({ row: r, col: c, kind: 'empty' });
    }
  }

  const occupied = new Set<number>();
  const rayPassage = new Set<number>();
  const rotatables: RotatablePiece[] = [];
  const solvedOrientations: MirrorOrientation[] = [];

  const emitter = pickRandom(rng, PERIMETER_EMITTERS);
  if (!emitter) return null;

  const emitterIdx = idxOf(emitter.row, emitter.col);
  cells[emitterIdx] = {
    row: emitter.row,
    col: emitter.col,
    kind: 'emitter',
    dir: emitter.dir,
  };
  occupied.add(emitterIdx);
  rayPassage.add(emitterIdx);

  const wantThreeTargets = rng() < 0.65;
  const targetGoal = wantThreeTargets ? 3 : 2;
  let targetsPlaced = 0;
  let splittersPlaced = 0;

  type BranchHead = {
    row: number;
    col: number;
    dir: Direction;
    bouncesLeft: number;
    canSplit: boolean;
  };

  const openBranches: BranchHead[] = [
    {
      row: emitter.row,
      col: emitter.col,
      dir: emitter.dir,
      bouncesLeft: randInt(rng, 2, 3),
      canSplit: true,
    },
  ];

  // Expand branches into a coherent optical tree
  let guard = 0;
  while (openBranches.length > 0 && guard < 24) {
    guard++;
    const branch = openBranches.shift();
    if (!branch) break;

    const steps = findRayOpenSteps(branch.row, branch.col, branch.dir, occupied);
    if (steps.length === 0) return null;

    const needMoreTargets = targetsPlaced + openBranches.length < targetGoal;
    const shouldSplit =
      branch.canSplit &&
      needMoreTargets &&
      splittersPlaced < (targetGoal === 3 ? 2 : 1) &&
      steps.length >= 2 &&
      rotatables.length < 7;

    if (shouldSplit) {
      // Pick a splitter cell that still leaves at least 1 open cell straight ahead
      const splitCandidates = steps.slice(0, steps.length - 1);
      const chosen = pickRandom(rng, splitCandidates);
      if (!chosen) return null;

      // Try both orientations to find one that has room for a reflected branch
      const orientOrder: MirrorOrientation[] = rng() < 0.5 ? [0, 1] : [1, 0];
      let chosenOrient: MirrorOrientation | null = null;
      let reflDir: Direction = 0;
      for (const orient of orientOrder) {
        const candidateDir = reflectDirection(branch.dir, orient);
        const reflSteps = findRayOpenSteps(chosen.row, chosen.col, candidateDir, occupied);
        if (reflSteps.length >= 1) {
          chosenOrient = orient;
          reflDir = candidateDir;
          break;
        }
      }

      if (chosenOrient !== null) {
        markRayPassage(branch.row, branch.col, branch.dir, chosen.dist, rayPassage);
        const sIdx = idxOf(chosen.row, chosen.col);
        const rotIdx = rotatables.length;
        cells[sIdx] = {
          row: chosen.row,
          col: chosen.col,
          kind: 'splitter',
          rotatableIndex: rotIdx,
        };
        rotatables.push({
          index: rotIdx,
          row: chosen.row,
          col: chosen.col,
          kind: 'splitter',
          initialOrientation: chosenOrient,
        });
        solvedOrientations.push(chosenOrient);
        occupied.add(sIdx);
        splittersPlaced++;

        // Push straight-through branch and reflected branch
        openBranches.push({
          row: chosen.row,
          col: chosen.col,
          dir: branch.dir,
          bouncesLeft: randInt(rng, 1, 2),
          canSplit: splittersPlaced < targetGoal - 1,
        });
        openBranches.push({
          row: chosen.row,
          col: chosen.col,
          dir: reflDir,
          bouncesLeft: randInt(rng, 1, 2),
          canSplit: false,
        });
        continue;
      }
    }

    if (branch.bouncesLeft > 0 && rotatables.length < 7) {
      // Place a mirror along this ray
      const shuffledSteps = shuffleInPlace(rng, [...steps]);
      let placedMirror = false;

      for (const step of shuffledSteps) {
        const orientOrder: MirrorOrientation[] = rng() < 0.5 ? [0, 1] : [1, 0];
        for (const orient of orientOrder) {
          const outDir = reflectDirection(branch.dir, orient);
          const nextSteps = findRayOpenSteps(step.row, step.col, outDir, occupied);
          if (nextSteps.length >= 1) {
            markRayPassage(branch.row, branch.col, branch.dir, step.dist, rayPassage);
            const mIdx = idxOf(step.row, step.col);
            const rotIdx = rotatables.length;
            cells[mIdx] = {
              row: step.row,
              col: step.col,
              kind: 'mirror',
              rotatableIndex: rotIdx,
            };
            rotatables.push({
              index: rotIdx,
              row: step.row,
              col: step.col,
              kind: 'mirror',
              initialOrientation: orient,
            });
            solvedOrientations.push(orient);
            occupied.add(mIdx);

            openBranches.push({
              row: step.row,
              col: step.col,
              dir: outDir,
              bouncesLeft: branch.bouncesLeft - 1,
              canSplit: branch.canSplit,
            });
            placedMirror = true;
            break;
          }
        }
        if (placedMirror) break;
      }

      if (placedMirror) continue;
    }

    // Terminate this branch with an absorbing target crystal receptor!
    // Prefer a cell at distance >= 2 if available so beams have dramatic length
    const preferredSteps = steps.filter((s) => s.dist >= 2);
    const chosenTarget = pickRandom(
      rng,
      preferredSteps.length > 0 ? preferredSteps : steps
    );
    if (!chosenTarget) return null;

    markRayPassage(branch.row, branch.col, branch.dir, chosenTarget.dist, rayPassage);
    const tIdx = idxOf(chosenTarget.row, chosenTarget.col);
    cells[tIdx] = {
      row: chosenTarget.row,
      col: chosenTarget.col,
      kind: 'target',
      targetIndex: targetsPlaced,
    };
    occupied.add(tIdx);
    targetsPlaced++;
  }

  if (targetsPlaced < 2 || splittersPlaced < 1 || rotatables.length < 5) {
    return null;
  }

  // Verify the constructed solution actually solves all targets
  const solvedTrace = traceBoard(cells, solvedOrientations, targetsPlaced);
  if (!solvedTrace.isSolved || solvedTrace.segments.length < 8) {
    return null;
  }

  // Add 1-2 decoy rotatable mirrors (not on solved ray passage) to reward real optical deduction
  const freeCells: number[] = [];
  for (let i = 0; i < cells.length; i++) {
    if (!occupied.has(i) && !rayPassage.has(i)) {
      freeCells.push(i);
    }
  }
  shuffleInPlace(rng, freeCells);

  const decoyCount = Math.min(rotatables.length <= 6 ? 2 : 1, 8 - rotatables.length);
  for (let d = 0; d < decoyCount && freeCells.length > 0; d++) {
    const cellIdx = freeCells.pop();
    if (cellIdx === undefined) break;
    const row = Math.floor(cellIdx / GRID_SIZE);
    const col = cellIdx % GRID_SIZE;
    const rotIdx = rotatables.length;
    const orient: MirrorOrientation = rng() < 0.5 ? 0 : 1;
    cells[cellIdx] = {
      row,
      col,
      kind: 'mirror',
      rotatableIndex: rotIdx,
    };
    rotatables.push({
      index: rotIdx,
      row,
      col,
      kind: 'mirror',
      initialOrientation: orient,
    });
    solvedOrientations.push(orient);
    occupied.add(cellIdx);
  }

  // Add 2-4 architectural obsidian walls in remaining untouched cells
  const wallCount = randInt(rng, 2, 4);
  for (let w = 0; w < wallCount && freeCells.length > 0; w++) {
    const cellIdx = freeCells.pop();
    if (cellIdx === undefined) break;
    const row = Math.floor(cellIdx / GRID_SIZE);
    const col = cellIdx % GRID_SIZE;
    cells[cellIdx] = { row, col, kind: 'wall' };
    occupied.add(cellIdx);
  }

  // Re-verify solved state after placing decoys and walls
  const finalSolvedCheck = traceBoard(cells, solvedOrientations, targetsPlaced);
  if (!finalSolvedCheck.isSolved) {
    return null;
  }

  return {
    cells,
    rotatables,
    solvedOrientations,
    targetCount: targetsPlaced,
  };
}

function popcount(n: number): number {
  let x = n;
  let count = 0;
  while (x > 0) {
    x &= x - 1;
    count++;
  }
  return count;
}

function maskToOrientations(mask: number, len: number): MirrorOrientation[] {
  const out: MirrorOrientation[] = [];
  for (let i = 0; i < len; i++) {
    out.push(((mask >>> i) & 1) === 1 ? 1 : 0);
  }
  return out;
}

/**
 * Exhaustively finds all winning bitmasks for a candidate board (2^K <= 512)
 * and chooses a scrambled starting state whose EXACT shortest Hamming distance
 * to ANY winning state is in [minPar, maxPar].
 */
function findVerifiedScramble(
  board: CandidateBoard,
  rng: () => number,
  minPar: number,
  maxPar: number
): {
  initialOrientations: MirrorOrientation[];
  solutionOrientations: MirrorOrientation[];
  par: number;
} | null {
  const k = board.rotatables.length;
  if (k < minPar || k > 9) return null;

  const totalStates = 1 << k;
  const winningMasks: number[] = [];

  for (let mask = 0; mask < totalStates; mask++) {
    const orientations = maskToOrientations(mask, k);
    const trace = traceBoard(board.cells, orientations, board.targetCount);
    if (trace.isSolved) {
      winningMasks.push(mask);
    }
  }

  if (winningMasks.length === 0) return null;

  // Evaluate candidate starting states and find exact shortest distance to the closest win
  const validStarts: Array<{
    startMask: number;
    bestWinMask: number;
    par: number;
    initialLit: number;
  }> = [];

  for (let startMask = 0; startMask < totalStates; startMask++) {
    let minDist = 99;
    let bestWin = winningMasks[0] ?? 0;

    for (let w = 0; w < winningMasks.length; w++) {
      const winMask = winningMasks[w];
      if (winMask === undefined) continue;
      const d = popcount(startMask ^ winMask);
      if (d < minDist) {
        minDist = d;
        bestWin = winMask;
      }
    }

    if (minDist >= minPar && minDist <= maxPar) {
      const startOrientations = maskToOrientations(startMask, k);
      const startTrace = traceBoard(board.cells, startOrientations, board.targetCount);
      if (!startTrace.isSolved && startTrace.segments.length >= 2) {
        validStarts.push({
          startMask,
          bestWinMask: bestWin,
          par: minDist,
          initialLit: startTrace.litTargetCount,
        });
      }
    }
  }

  if (validStarts.length === 0) return null;

  // Prefer starts with 0 targets lit initially (cleaner "a-ha!" progression) and par 4-6
  const zeroLitStarts = validStarts.filter((s) => s.initialLit === 0);
  const pool = zeroLitStarts.length > 0 ? zeroLitStarts : validStarts;
  const chosen = pickRandom(rng, pool);
  if (!chosen) return null;

  return {
    initialOrientations: maskToOrientations(chosen.startMask, k),
    solutionOrientations: maskToOrientations(chosen.bestWinMask, k),
    par: chosen.par,
  };
}

/**
 * Generates a deterministic, solver-verified 6x6 PrismVault puzzle.
 * Guaranteed solvable with an exact known optimal `par` move count (4..7).
 */
export function generatePuzzle(
  seed: string,
  mode: PuzzleMode,
  puzzleNumber: number,
  dateKey?: string
): PuzzleSpec {
  const MIN_PAR = 4;
  const MAX_PAR = 7;

  for (let attempt = 0; attempt < 240; attempt++) {
    const rng = createPrng(`prismvault:v1:${seed}:attempt:${attempt}`);
    const candidate = synthesizeCandidate(rng);
    if (!candidate) continue;

    const scramble = findVerifiedScramble(candidate, rng, MIN_PAR, MAX_PAR);
    if (!scramble) continue;

    const rotatables: RotatablePiece[] = candidate.rotatables.map((piece, idx) => ({
      ...piece,
      initialOrientation: scramble.initialOrientations[idx] ?? 0,
    }));

    const spec: PuzzleSpec = {
      seed,
      mode,
      puzzleNumber,
      gridSize: GRID_SIZE,
      cells: candidate.cells,
      rotatables,
      par: scramble.par,
      targetCount: candidate.targetCount,
      solutionOrientations: scramble.solutionOrientations,
    };

    if (dateKey !== undefined) {
      spec.dateKey = dateKey;
    }
    return spec;
  }

  // Deterministic rock-solid fallback (should never be hit, guarantees zero runtime crashes)
  return buildFallbackPuzzle(seed, mode, puzzleNumber, dateKey);
}

export function generateDailyPuzzle(dateKey: string): PuzzleSpec {
  return generatePuzzle(`daily:${dateKey}`, 'daily', getPuzzleNumber(dateKey), dateKey);
}

export function generatePracticePuzzle(levelNumber: number): PuzzleSpec {
  const safeLevel = Math.max(1, Math.floor(levelNumber));
  return generatePuzzle(`practice:vault:${safeLevel}`, 'practice', safeLevel);
}

/**
 * Hand-verified guaranteed fallback 6x6 puzzle (par = 4, 2 targets, 1 splitter).
 */
function buildFallbackPuzzle(
  seed: string,
  mode: PuzzleMode,
  puzzleNumber: number,
  dateKey?: string
): PuzzleSpec {
  const cells: CellDef[] = [];
  for (let r = 0; r < GRID_SIZE; r++) {
    for (let c = 0; c < GRID_SIZE; c++) {
      cells.push({ row: r, col: c, kind: 'empty' });
    }
  }

  // Emitter at (2, 0) firing East
  cells[idxOf(2, 0)] = { row: 2, col: 0, kind: 'emitter', dir: 1 };
  // Splitter at (2, 2): solved = '/' (0) -> goes E to (2, 4) mirror and N to (0, 2) mirror
  cells[idxOf(2, 2)] = { row: 2, col: 2, kind: 'splitter', rotatableIndex: 0 };
  // Mirror 1 at (0, 2): solved = '/' (0) -> goes E to target 0 at (0, 5)
  cells[idxOf(0, 2)] = { row: 0, col: 2, kind: 'mirror', rotatableIndex: 1 };
  cells[idxOf(0, 5)] = { row: 0, col: 5, kind: 'target', targetIndex: 0 };
  // Mirror 2 at (2, 4): solved = '\' (1) -> goes S to (4, 4) mirror
  cells[idxOf(2, 4)] = { row: 2, col: 4, kind: 'mirror', rotatableIndex: 2 };
  // Mirror 3 at (4, 4): solved = '/' (0) -> goes W to target 1 at (4, 1)
  cells[idxOf(4, 4)] = { row: 4, col: 4, kind: 'mirror', rotatableIndex: 3 };
  cells[idxOf(4, 1)] = { row: 4, col: 1, kind: 'target', targetIndex: 1 };
  // Walls
  cells[idxOf(1, 4)] = { row: 1, col: 4, kind: 'wall' };
  cells[idxOf(3, 2)] = { row: 3, col: 2, kind: 'wall' };
  cells[idxOf(5, 3)] = { row: 5, col: 3, kind: 'wall' };

  const rotatables: RotatablePiece[] = [
    { index: 0, row: 2, col: 2, kind: 'splitter', initialOrientation: 1 },
    { index: 1, row: 0, col: 2, kind: 'mirror', initialOrientation: 1 },
    { index: 2, row: 2, col: 4, kind: 'mirror', initialOrientation: 0 },
    { index: 3, row: 4, col: 4, kind: 'mirror', initialOrientation: 1 },
  ];

  const spec: PuzzleSpec = {
    seed,
    mode,
    puzzleNumber,
    gridSize: GRID_SIZE,
    cells,
    rotatables,
    par: 4,
    targetCount: 2,
    solutionOrientations: [0, 0, 1, 0],
  };

  if (dateKey !== undefined) {
    spec.dateKey = dateKey;
  }
  return spec;
}
