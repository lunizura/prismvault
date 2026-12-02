import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { generateDailyPuzzle, generatePracticePuzzle } from '../shared/puzzle/generator.ts';
import {
  getDailyDifficultyForDate,
  getPreviousDateKey,
  getPuzzleNumber,
  getTodayDateKey,
} from '../shared/puzzle/prng.ts';
import { traceBoard, tracePuzzle } from '../shared/puzzle/raytracer.ts';
import { buildSpoilerFreeShareText } from '../shared/puzzle/share.ts';
import { GRID_SIZE, type CellDef, type MirrorOrientation } from '../shared/puzzle/types.ts';

function hammingDistance(
  a: readonly MirrorOrientation[],
  b: readonly MirrorOrientation[]
): number {
  let dist = 0;
  for (let i = 0; i < a.length; i++) {
    if (a[i] !== b[i]) dist++;
  }
  return dist;
}

function maskToOrientations(mask: number, len: number): MirrorOrientation[] {
  const out: MirrorOrientation[] = [];
  for (let i = 0; i < len; i++) {
    out.push(((mask >>> i) & 1) === 1 ? 1 : 0);
  }
  return out;
}

void describe('PrismVault deterministic optical puzzle engine', async () => {
  await it('generates identical daily puzzles for the same YYYY-MM-DD seed', () => {
    const a = generateDailyPuzzle('2026-11-30');
    const b = generateDailyPuzzle('2026-11-30');
    assert.deepEqual(a, b);
    assert.equal(a.puzzleNumber, 1);
    assert.equal(a.dateKey, '2026-11-30');
  });

  await it('guarantees solvability, unsolved start, and exact optimal par across 60 daily dates', () => {
    const startMs = Date.UTC(2026, 10, 30);
    for (let day = 0; day < 60; day++) {
      const dateKey = getTodayDateKey(new Date(startMs + day * 86_400_000));
      const puzzle = generateDailyPuzzle(dateKey);

      assert.equal(puzzle.puzzleNumber, day + 1);
      assert.equal(puzzle.cells.length, GRID_SIZE * GRID_SIZE);
      assert.equal(puzzle.difficulty, getDailyDifficultyForDate(dateKey));
      assert.ok(puzzle.targetCount >= 2 && puzzle.targetCount <= 4);
      assert.ok(puzzle.par >= 4 && puzzle.par <= 9, `Par out of range on ${dateKey}: ${puzzle.par}`);

      const initial = puzzle.rotatables.map((r) => r.initialOrientation);
      const startTrace = tracePuzzle(puzzle, initial);
      assert.equal(startTrace.isSolved, false, `Start state already solved on ${dateKey}`);

      const solvedTrace = tracePuzzle(puzzle, puzzle.solutionOrientations);
      assert.equal(solvedTrace.isSolved, true, `Solution failed on ${dateKey}`);
      assert.equal(
        hammingDistance(initial, puzzle.solutionOrientations),
        puzzle.par,
        `Solution distance mismatch on ${dateKey}`
      );

      // Exhaustively verify NO configuration strictly closer than `par` solves the puzzle
      const k = puzzle.rotatables.length;
      const totalStates = 1 << k;
      for (let mask = 0; mask < totalStates; mask++) {
        const candidate = maskToOrientations(mask, k);
        const dist = hammingDistance(initial, candidate);
        if (dist < puzzle.par) {
          const t = tracePuzzle(puzzle, candidate);
          assert.equal(
            t.isSolved,
            false,
            `Found shorter solution (${dist} < par ${puzzle.par}) on ${dateKey}`
          );
        }
      }
    }
  });

  await it('generates distinct, escalating 4-tier Endless boards across 16 levels', () => {
    const seedsSeen = new Set<string>();
    const tiersSeen = new Set<string>();
    for (let level = 1; level <= 16; level++) {
      const puzzle = generatePracticePuzzle(level);
      assert.equal(puzzle.mode, 'practice');
      assert.equal(puzzle.puzzleNumber, level);
      assert.ok(!seedsSeen.has(puzzle.seed));
      seedsSeen.add(puzzle.seed);
      tiersSeen.add(puzzle.difficulty);

      if (level >= 10) {
        assert.equal(puzzle.difficulty, 'master');
        assert.ok(puzzle.targetCount >= 3, `Master #${level} targets too low: ${puzzle.targetCount}`);
        assert.ok(puzzle.par >= 6, `Master #${level} par too low: ${puzzle.par}`);
      }

      const initial = puzzle.rotatables.map((r) => r.initialOrientation);
      assert.equal(tracePuzzle(puzzle, initial).isSolved, false);
      assert.equal(tracePuzzle(puzzle, puzzle.solutionOrientations).isSolved, true);
      assert.equal(hammingDistance(initial, puzzle.solutionOrientations), puzzle.par);
    }
    assert.deepEqual(
      Array.from(tiersSeen).sort(),
      ['expert', 'hard', 'master', 'standard']
    );
  });

  await it('terminates cleanly on closed mirror/splitter feedback loops', () => {
    const cells: CellDef[] = [];
    for (let r = 0; r < GRID_SIZE; r++) {
      for (let c = 0; c < GRID_SIZE; c++) {
        cells.push({ row: r, col: c, kind: 'empty' });
      }
    }
    // Emitter firing into a 4-corner infinite optical loop
    cells[1 * GRID_SIZE + 0] = { row: 1, col: 0, kind: 'emitter', dir: 1 };
    cells[1 * GRID_SIZE + 1] = { row: 1, col: 1, kind: 'splitter', rotatableIndex: 0 };
    cells[1 * GRID_SIZE + 4] = { row: 1, col: 4, kind: 'mirror', rotatableIndex: 1 };
    cells[4 * GRID_SIZE + 4] = { row: 4, col: 4, kind: 'mirror', rotatableIndex: 2 };
    cells[4 * GRID_SIZE + 1] = { row: 4, col: 1, kind: 'mirror', rotatableIndex: 3 };

    const trace = traceBoard(cells, [1, 1, 0, 1], 1);
    assert.equal(trace.isSolved, false);
    assert.ok(trace.segments.length > 0 && trace.segments.length < 200);
  });

  await it('formats spoiler-free share text and date helpers accurately', () => {
    assert.equal(getPreviousDateKey('2026-12-01'), '2026-11-30');
    assert.equal(getPuzzleNumber('2026-12-08'), 9);

    const text = buildSpoilerFreeShareText({
      puzzleNumber: 1,
      dateKey: '2026-11-30',
      moves: 5,
      par: 5,
      elapsedMs: 28_400,
      targetCount: 3,
      litHistory: [0, 1, 1, 2, 3],
      streak: 4,
      beatPercent: 88,
      totalPlayers: 25,
    });
    assert.match(text, /PrismVault #1/);
    assert.match(text, /PAR PERFECT/);
    assert.match(text, /Beat 88%/);
    assert.match(text, /🟩🟩🟩 🔓/);
  });
});
