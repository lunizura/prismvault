export const GRID_SIZE = 6;

/**
 * Cardinal directions:
 * 0 = North (up: dr = -1, dc = 0)
 * 1 = East  (right: dr = 0, dc = 1)
 * 2 = South (down: dr = 1, dc = 0)
 * 3 = West  (left: dr = 0, dc = -1)
 */
export type Direction = 0 | 1 | 2 | 3;

/**
 * Binary orientation for rotatable optical elements:
 * 0 = '/' diagonal (SW <-> NE reflective plane)
 * 1 = '\' diagonal (NW <-> SE reflective plane)
 */
export type MirrorOrientation = 0 | 1;

export type TileKind = 'empty' | 'emitter' | 'mirror' | 'splitter' | 'target' | 'wall';

export type CellDef = {
  row: number;
  col: number;
  kind: TileKind;
  /** Emitter firing direction (only present when kind === 'emitter'). */
  dir?: Direction;
  /** Index into the puzzle's rotatable pieces array (only for 'mirror' and 'splitter'). */
  rotatableIndex?: number;
  /** Target index 0..N-1 (only when kind === 'target'). */
  targetIndex?: number;
};

export type RotatablePiece = {
  index: number;
  row: number;
  col: number;
  kind: 'mirror' | 'splitter';
  initialOrientation: MirrorOrientation;
};

export type PuzzleMode = 'daily' | 'practice';

export type DifficultyTier = 'standard' | 'hard' | 'expert' | 'master';

export type PuzzleSpec = {
  seed: string;
  mode: PuzzleMode;
  difficulty: DifficultyTier;
  dateKey?: string;
  puzzleNumber: number;
  gridSize: number;
  cells: CellDef[];
  rotatables: RotatablePiece[];
  par: number;
  targetCount: number;
  /** Optimal solved orientations matching `par` flips from `initialOrientation`. */
  solutionOrientations: MirrorOrientation[];
};

export type BeamSegment = {
  row: number;
  col: number;
  /** Edge point where the ray enters this cell ('center' for emitter/target endpoints). */
  from: Direction | 'center';
  /** Edge point where the ray exits this cell ('center' when absorbed by target/wall). */
  to: Direction | 'center';
  /** Travel direction of the ray through this half-segment. */
  dir: Direction;
  /** True if this segment is downstream of a beam splitter reflection. */
  isSplit: boolean;
  /** Step order from emitter for animated energy phase. */
  depth: number;
};

export type TraceResult = {
  segments: BeamSegment[];
  litTargetIndices: number[];
  litTargetCount: number;
  totalTargets: number;
  isSolved: boolean;
  /** Cell indices (row * GRID_SIZE + col) where a reflection or split occurred. */
  activeOpticCells: number[];
};

export const DIR_DELTA: ReadonlyArray<{ readonly dr: number; readonly dc: number }> = [
  { dr: -1, dc: 0 }, // 0: North
  { dr: 0, dc: 1 }, // 1: East
  { dr: 1, dc: 0 }, // 2: South
  { dr: 0, dc: -1 }, // 3: West
];

export const OPPOSITE_DIR: ReadonlyArray<Direction> = [2, 3, 0, 1];
