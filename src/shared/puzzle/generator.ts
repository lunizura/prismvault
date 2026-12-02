import {
  createPrng,
  getDailyDifficultyForDate,
  getPuzzleNumber,
  pickRandom,
  randInt,
  shuffleInPlace,
} from './prng.ts';
import { reflectDirection, traceBoard } from './raytracer.ts';
import {
  DIR_DELTA,
  GRID_SIZE,
  type CellDef,
  type DifficultyTier,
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

type DifficultyConfig = {
  tier: DifficultyTier;
  minTargets: number;
  maxTargets: number;
  maxSplitters: number;
  minRotatables: number;
  maxTreeRotatables: number;
  maxTotalRotatables: number;
  minPar: number;
  maxPar: number;
  minDecoys: number;
  maxDecoys: number;
  minWalls: number;
  maxWalls: number;
  minSegments: number;
  requireZeroStartLit: boolean;
};

const DAILY_CONFIG: DifficultyConfig = {
  tier: 'standard',
  minTargets: 2,
  maxTargets: 3,
  maxSplitters: 2,
  minRotatables: 5,
  maxTreeRotatables: 7,
  maxTotalRotatables: 8,
  minPar: 4,
  maxPar: 7,
  minDecoys: 1,
  maxDecoys: 2,
  minWalls: 2,
  maxWalls: 4,
  minSegments: 8,
  requireZeroStartLit: false,
};

const ENDLESS_TIER_CONFIGS: Record<DifficultyTier, DifficultyConfig> = {
  standard: {
    tier: 'standard',
    minTargets: 2,
    maxTargets: 3,
    maxSplitters: 2,
    minRotatables: 5,
    maxTreeRotatables: 7,
    maxTotalRotatables: 8,
    minPar: 4,
    maxPar: 6,
    minDecoys: 1,
    maxDecoys: 2,
    minWalls: 2,
    maxWalls: 3,
    minSegments: 8,
    requireZeroStartLit: false,
  },
  hard: {
    tier: 'hard',
    minTargets: 3,
    maxTargets: 3,
    maxSplitters: 2,
    minRotatables: 6,
    maxTreeRotatables: 8,
    maxTotalRotatables: 9,
    minPar: 5,
    maxPar: 7,
    minDecoys: 2,
    maxDecoys: 2,
    minWalls: 3,
    maxWalls: 4,
    minSegments: 10,
    requireZeroStartLit: false,
  },
  expert: {
    tier: 'expert',
    minTargets: 3,
    maxTargets: 4,
    maxSplitters: 3,
    minRotatables: 7,
    maxTreeRotatables: 9,
    maxTotalRotatables: 10,
    minPar: 6,
    maxPar: 8,
    minDecoys: 2,
    maxDecoys: 3,
    minWalls: 3,
    maxWalls: 5,
    minSegments: 12,
    requireZeroStartLit: true,
  },
  master: {
    tier: 'master',
    minTargets: 4,
    maxTargets: 4,
    maxSplitters: 3,
    minRotatables: 8,
    maxTreeRotatables: 9,
    maxTotalRotatables: 10,
    minPar: 7,
    maxPar: 9,
    minDecoys: 2,
    maxDecoys: 3,
    minWalls: 3,
    maxWalls: 5,
    minSegments: 13,
    requireZeroStartLit: true,
  },
};

export function getEndlessDifficultyForLevel(levelNumber: number): DifficultyTier {
  const lvl = Math.max(1, Math.floor(levelNumber));
  if (lvl <= 2) return 'standard';
  if (lvl <= 5) return 'hard';
  if (lvl <= 9) return 'expert';
  return 'master';
}

export function getFirstLevelForDifficulty(tier: DifficultyTier): number {
  switch (tier) {
    case 'standard':
      return 1;
    case 'hard':
      return 3;
    case 'expert':
      return 6;
    case 'master':
      return 10;
  }
}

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
 * Synthesizes a valid solved 6x6 optical branching tree scaled by `config`.
 */
function synthesizeCandidate(
  rng: () => number,
  config: DifficultyConfig
): CandidateBoard | null {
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

  const targetGoal =
    config.minTargets === config.maxTargets
      ? config.minTargets
      : rng() < 0.65
        ? config.maxTargets
        : config.minTargets;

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

  let guard = 0;
  while (openBranches.length > 0 && guard < 32) {
    guard++;
    const branch = openBranches.shift();
    if (!branch) break;

    const steps = findRayOpenSteps(branch.row, branch.col, branch.dir, occupied);
    if (steps.length === 0) return null;

    const needMoreTargets = targetsPlaced + openBranches.length < targetGoal;
    const splitterLimit = Math.min(config.maxSplitters, targetGoal - 1);
    const shouldSplit =
      branch.canSplit &&
      needMoreTargets &&
      splittersPlaced < splitterLimit &&
      steps.length >= 2 &&
      rotatables.length < config.maxTreeRotatables;

    if (shouldSplit) {
      const splitCandidates = steps.slice(0, steps.length - 1);
      const chosen = pickRandom(rng, splitCandidates);
      if (!chosen) return null;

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

        const allowChildSplit = splittersPlaced < splitterLimit;
        openBranches.push({
          row: chosen.row,
          col: chosen.col,
          dir: branch.dir,
          bouncesLeft: randInt(rng, 1, 2),
          canSplit: allowChildSplit,
        });
        openBranches.push({
          row: chosen.row,
          col: chosen.col,
          dir: reflDir,
          bouncesLeft: randInt(rng, 1, 2),
          canSplit: allowChildSplit && targetGoal >= 4,
        });
        continue;
      }
    }

    if (branch.bouncesLeft > 0 && rotatables.length < config.maxTreeRotatables) {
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

    // Terminate branch with an absorbing crystal receptor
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

  if (
    targetsPlaced < config.minTargets ||
    splittersPlaced < 1 ||
    rotatables.length < config.minRotatables
  ) {
    return null;
  }

  const solvedTrace = traceBoard(cells, solvedOrientations, targetsPlaced);
  if (!solvedTrace.isSolved || solvedTrace.segments.length < config.minSegments) {
    return null;
  }

  // Add decoy rotatable optics (mirrors or occasional decoy splitter in Expert/Master)
  const freeCells: number[] = [];
  for (let i = 0; i < cells.length; i++) {
    if (!occupied.has(i) && !rayPassage.has(i)) {
      freeCells.push(i);
    }
  }
  shuffleInPlace(rng, freeCells);

  const desiredDecoys = randInt(rng, config.minDecoys, config.maxDecoys);
  const decoyCount = Math.min(
    desiredDecoys,
    Math.max(0, config.maxTotalRotatables - rotatables.length)
  );
  for (let d = 0; d < decoyCount && freeCells.length > 0; d++) {
    const cellIdx = freeCells.pop();
    if (cellIdx === undefined) break;
    const row = Math.floor(cellIdx / GRID_SIZE);
    const col = cellIdx % GRID_SIZE;
    const rotIdx = rotatables.length;
    const orient: MirrorOrientation = rng() < 0.5 ? 0 : 1;
    const kind: 'mirror' | 'splitter' =
      (config.tier === 'expert' || config.tier === 'master') && d === 0 && rng() < 0.4
        ? 'splitter'
        : 'mirror';
    cells[cellIdx] = {
      row,
      col,
      kind,
      rotatableIndex: rotIdx,
    };
    rotatables.push({
      index: rotIdx,
      row,
      col,
      kind,
      initialOrientation: orient,
    });
    solvedOrientations.push(orient);
    occupied.add(cellIdx);
  }

  // Add architectural obsidian walls in remaining untouched cells
  const wallCount = randInt(rng, config.minWalls, config.maxWalls);
  for (let w = 0; w < wallCount && freeCells.length > 0; w++) {
    const cellIdx = freeCells.pop();
    if (cellIdx === undefined) break;
    const row = Math.floor(cellIdx / GRID_SIZE);
    const col = cellIdx % GRID_SIZE;
    cells[cellIdx] = { row, col, kind: 'wall' };
    occupied.add(cellIdx);
  }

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
 * Exhaustively evaluates all 2^K states (K <= 10, <= 1024 states) to find a starting
 * scramble with exact shortest Hamming distance to ANY winning state in [minPar, maxPar].
 */
function findVerifiedScramble(
  board: CandidateBoard,
  rng: () => number,
  config: DifficultyConfig
): {
  initialOrientations: MirrorOrientation[];
  solutionOrientations: MirrorOrientation[];
  par: number;
} | null {
  const k = board.rotatables.length;
  if (k < config.minPar || k > 10) return null;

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

    if (minDist >= config.minPar && minDist <= config.maxPar) {
      const startOrientations = maskToOrientations(startMask, k);
      const startTrace = traceBoard(board.cells, startOrientations, board.targetCount);
      if (!startTrace.isSolved && startTrace.segments.length >= 2) {
        if (config.requireZeroStartLit && startTrace.litTargetCount > 0) {
          continue;
        }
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
 */
export function generatePuzzle(
  seed: string,
  mode: PuzzleMode,
  puzzleNumber: number,
  dateKey?: string,
  configOverride?: DifficultyConfig
): PuzzleSpec {
  const config = configOverride ?? DAILY_CONFIG;
  const maxAttempts = config.tier === 'master' ? 480 : 280;

  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    const rng = createPrng(`prismvault:v1:${seed}:attempt:${attempt}`);
    const candidate = synthesizeCandidate(rng, config);
    if (!candidate) continue;

    const scramble = findVerifiedScramble(candidate, rng, config);
    if (!scramble) continue;

    const rotatables: RotatablePiece[] = candidate.rotatables.map((piece, idx) => ({
      ...piece,
      initialOrientation: scramble.initialOrientations[idx] ?? 0,
    }));

    const spec: PuzzleSpec = {
      seed,
      mode,
      difficulty: config.tier,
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

  // Graceful relaxed retry before hand-crafted fallback (keeps hard tiers strong without failing)
  if (config.tier === 'master' || config.tier === 'expert') {
    const relaxed: DifficultyConfig = {
      ...config,
      minTargets: 3,
      minPar: Math.max(5, config.minPar - 1),
      requireZeroStartLit: false,
    };
    for (let attempt = 0; attempt < 240; attempt++) {
      const rng = createPrng(`prismvault:v1:${seed}:relaxed:${attempt}`);
      const candidate = synthesizeCandidate(rng, relaxed);
      if (!candidate) continue;
      const scramble = findVerifiedScramble(candidate, rng, relaxed);
      if (!scramble) continue;
      return {
        seed,
        mode,
        difficulty: config.tier,
        puzzleNumber,
        gridSize: GRID_SIZE,
        cells: candidate.cells,
        rotatables: candidate.rotatables.map((piece, idx) => ({
          ...piece,
          initialOrientation: scramble.initialOrientations[idx] ?? 0,
        })),
        par: scramble.par,
        targetCount: candidate.targetCount,
        solutionOrientations: scramble.solutionOrientations,
      };
    }
  }

  return buildFallbackPuzzle(seed, mode, puzzleNumber, config.tier, dateKey);
}

export function generateDailyPuzzle(dateKey: string): PuzzleSpec {
  const tier = getDailyDifficultyForDate(dateKey);
  const config =
    tier === 'standard' ? DAILY_CONFIG : ENDLESS_TIER_CONFIGS[tier];
  return generatePuzzle(
    `daily:${dateKey}`,
    'daily',
    getPuzzleNumber(dateKey),
    dateKey,
    config
  );
}

export function generatePracticePuzzle(levelNumber: number): PuzzleSpec {
  const safeLevel = Math.max(1, Math.floor(levelNumber));
  const tier = getEndlessDifficultyForLevel(safeLevel);
  const config = ENDLESS_TIER_CONFIGS[tier];
  return generatePuzzle(
    `practice:vault:${safeLevel}`,
    'practice',
    safeLevel,
    undefined,
    config
  );
}

/**
 * Hand-verified guaranteed fallback 6x6 puzzle (par = 4, 2 targets, 1 splitter).
 */
function buildFallbackPuzzle(
  seed: string,
  mode: PuzzleMode,
  puzzleNumber: number,
  difficulty: DifficultyTier,
  dateKey?: string
): PuzzleSpec {
  const cells: CellDef[] = [];
  for (let r = 0; r < GRID_SIZE; r++) {
    for (let c = 0; c < GRID_SIZE; c++) {
      cells.push({ row: r, col: c, kind: 'empty' });
    }
  }

  cells[idxOf(2, 0)] = { row: 2, col: 0, kind: 'emitter', dir: 1 };
  cells[idxOf(2, 2)] = { row: 2, col: 2, kind: 'splitter', rotatableIndex: 0 };
  cells[idxOf(0, 2)] = { row: 0, col: 2, kind: 'mirror', rotatableIndex: 1 };
  cells[idxOf(0, 5)] = { row: 0, col: 5, kind: 'target', targetIndex: 0 };
  cells[idxOf(2, 4)] = { row: 2, col: 4, kind: 'mirror', rotatableIndex: 2 };
  cells[idxOf(4, 4)] = { row: 4, col: 4, kind: 'mirror', rotatableIndex: 3 };
  cells[idxOf(4, 1)] = { row: 4, col: 1, kind: 'target', targetIndex: 1 };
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
    difficulty,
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
