import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type RefObject,
} from 'react';
import {
  GRID_SIZE,
  type BeamSegment,
  type CellDef,
  type Direction,
  type MirrorOrientation,
  type PuzzleSpec,
  type TraceResult,
} from '../../shared/puzzle/types.ts';
import { ParticleOverlay, type ParticleOverlayHandle } from './ParticleOverlay.tsx';

type VaultBoardProps = {
  puzzle: PuzzleSpec;
  orientations: readonly MirrorOrientation[];
  visualAngles: readonly number[];
  trace: TraceResult;
  locked: boolean;
  hitStopActive: boolean;
  hintRotatableIndex: number | null;
  shakeSignal: { id: number; trauma: number } | null;
  onRotate: (rotatableIndex: number, row: number, col: number) => void;
  particleRef: RefObject<ParticleOverlayHandle | null>;
};

const CELL_UNIT = 100;
const BOARD_VIEWBOX = GRID_SIZE * CELL_UNIT;

function edgePoint(
  row: number,
  col: number,
  point: Direction | 'center'
): { x: number; y: number } {
  const cx = col * CELL_UNIT + CELL_UNIT / 2;
  const cy = row * CELL_UNIT + CELL_UNIT / 2;
  switch (point) {
    case 'center':
      return { x: cx, y: cy };
    case 0:
      return { x: cx, y: row * CELL_UNIT };
    case 1:
      return { x: (col + 1) * CELL_UNIT, y: cy };
    case 2:
      return { x: cx, y: (row + 1) * CELL_UNIT };
    case 3:
      return { x: col * CELL_UNIT, y: cy };
  }
}

function emitterRotationDeg(dir: Direction): number {
  // Base graphic points East (right)
  switch (dir) {
    case 0:
      return -90;
    case 1:
      return 0;
    case 2:
      return 90;
    case 3:
      return 180;
  }
}

function orientationLabel(orient: MirrorOrientation): string {
  return orient === 0 ? 'forward slash angle' : 'backslash angle';
}

export function VaultBoard({
  puzzle,
  orientations,
  visualAngles,
  trace,
  locked,
  hitStopActive,
  hintRotatableIndex,
  shakeSignal,
  onRotate,
  particleRef,
}: VaultBoardProps) {
  const boardVisualRef = useRef<HTMLDivElement | null>(null);
  const traumaRef = useRef<number>(0);
  const shakeTimeRef = useRef<number>(0);
  const shakeRafRef = useRef<number | null>(null);
  const lastShakeFrameRef = useRef<number>(0);
  const cellButtonRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const [poppedCell, setPoppedCell] = useState<{ idx: number; seq: number } | null>(null);

  // Smooth decaying quadratic trauma shake (applied ONLY to visual container, never desyncing hitboxes)
  const startShakeLoop = useCallback(() => {
    if (shakeRafRef.current !== null) return;
    if (
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    ) {
      traumaRef.current = 0;
      return;
    }

    lastShakeFrameRef.current = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - lastShakeFrameRef.current) / 1000);
      lastShakeFrameRef.current = now;
      traumaRef.current = Math.max(0, traumaRef.current - 2.3 * dt);

      const el = boardVisualRef.current;
      if (el) {
        if (traumaRef.current <= 0.005) {
          el.style.transform = '';
          shakeRafRef.current = null;
          return;
        }
        const shake = traumaRef.current * traumaRef.current;
        shakeTimeRef.current += dt * 42;
        const ox = 7.5 * shake * Math.sin(shakeTimeRef.current * 1.7);
        const oy = 6.5 * shake * Math.sin(shakeTimeRef.current * 2.3);
        const rot = 0.75 * shake * Math.sin(shakeTimeRef.current * 1.1);
        el.style.transform = `translate3d(${ox.toFixed(2)}px, ${oy.toFixed(2)}px, 0) rotate(${rot.toFixed(2)}deg)`;
      }
      shakeRafRef.current = requestAnimationFrame(tick);
    };
    shakeRafRef.current = requestAnimationFrame(tick);
  }, []);

  useEffect(() => {
    if (!shakeSignal) return;
    traumaRef.current = Math.min(1, traumaRef.current + shakeSignal.trauma);
    startShakeLoop();
  }, [shakeSignal, startShakeLoop]);

  useEffect(() => {
    return () => {
      if (shakeRafRef.current !== null) {
        cancelAnimationFrame(shakeRafRef.current);
      }
    };
  }, []);

  const handleCellActivate = (cell: CellDef, cellIdx: number) => {
    if (locked || cell.rotatableIndex === undefined) return;
    setPoppedCell((prev) => ({ idx: cellIdx, seq: (prev?.seq ?? 0) + 1 }));
    onRotate(cell.rotatableIndex, cell.row, cell.col);
  };

  const handleKeyDown = (e: ReactKeyboardEvent<HTMLButtonElement>, row: number, col: number) => {
    let nextRow = row;
    let nextCol = col;
    if (e.key === 'ArrowUp') nextRow = (row - 1 + GRID_SIZE) % GRID_SIZE;
    else if (e.key === 'ArrowDown') nextRow = (row + 1) % GRID_SIZE;
    else if (e.key === 'ArrowLeft') nextCol = (col - 1 + GRID_SIZE) % GRID_SIZE;
    else if (e.key === 'ArrowRight') nextCol = (col + 1) % GRID_SIZE;
    else return;

    e.preventDefault();
    const nextIdx = nextRow * GRID_SIZE + nextCol;
    cellButtonRefs.current[nextIdx]?.focus();
  };

  const litTargetSet = new Set(trace.litTargetIndices);
  const activeOpticSet = new Set(trace.activeOpticCells);
  const isSolvedVisual = trace.isSolved && !hitStopActive;

  const renderBeamStrokeColors = (seg: BeamSegment) => {
    if (hitStopActive) {
      return {
        glow: '#ffffff',
        main: '#ffffff',
        core: '#ffffff',
      };
    }
    if (isSolvedVisual) {
      return {
        glow: '#10b981',
        main: '#34d399',
        core: '#ecfdf5',
      };
    }
    if (seg.isSplit) {
      return {
        glow: '#0ea5e9',
        main: '#38bdf8',
        core: '#e0f2fe',
      };
    }
    return {
      glow: '#d97706',
      main: '#fbbf24',
      core: '#fef3c7',
    };
  };

  return (
    <div
      ref={boardVisualRef}
      className={`relative mx-auto aspect-square w-full max-w-[420px] select-none rounded-2xl border p-2.5 transition-colors duration-300 ${
        isSolvedVisual
          ? 'border-emerald-400/70 bg-[#0d1917] shadow-[0_0_32px_rgba(16,185,129,0.22)]'
          : 'border-[#273349] bg-[#101520] shadow-[0_14px_36px_rgba(0,0,0,0.45)]'
      }`}
    >
      {/* Subtle machined vault corner screws */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute top-1.5 left-1.5 h-1.5 w-1.5 rounded-full bg-[#31405a]"
      />
      <span
        aria-hidden="true"
        className="pointer-events-none absolute top-1.5 right-1.5 h-1.5 w-1.5 rounded-full bg-[#31405a]"
      />
      <span
        aria-hidden="true"
        className="pointer-events-none absolute bottom-1.5 left-1.5 h-1.5 w-1.5 rounded-full bg-[#31405a]"
      />
      <span
        aria-hidden="true"
        className="pointer-events-none absolute bottom-1.5 right-1.5 h-1.5 w-1.5 rounded-full bg-[#31405a]"
      />

      <div className="relative h-full w-full overflow-hidden rounded-xl border border-[#1f293d] bg-[#0b1019]">
        {/* Interactive 6x6 Cell Grid */}
        <div
          role="grid"
          aria-label={`PrismVault ${GRID_SIZE} by ${GRID_SIZE} optical puzzle grid`}
          className="grid h-full w-full grid-cols-6 grid-rows-6 gap-[3px] bg-[#1c2536] p-[3px]"
        >
          {puzzle.cells.map((cell, cellIdx) => {
            const isRotatable = cell.kind === 'mirror' || cell.kind === 'splitter';
            const rotIdx = cell.rotatableIndex;
            const currentOrient: MirrorOrientation =
              rotIdx !== undefined ? (orientations[rotIdx] ?? 0) : 0;
            const angleDeg =
              rotIdx !== undefined
                ? (visualAngles[rotIdx] ?? (currentOrient === 0 ? -45 : 45))
                : 0;
            const isLitTarget =
              cell.kind === 'target' &&
              cell.targetIndex !== undefined &&
              litTargetSet.has(cell.targetIndex);
            const isActiveOptic = activeOpticSet.has(cellIdx);
            const isHinted =
              hintRotatableIndex !== null && rotIdx === hintRotatableIndex;
            const isPopping = poppedCell?.idx === cellIdx;

            const ariaLabel = (() => {
              const coord = `Row ${cell.row + 1}, Column ${cell.col + 1}`;
              switch (cell.kind) {
                case 'emitter':
                  return `${coord}: Laser Emitter`;
                case 'wall':
                  return `${coord}: Vault Wall`;
                case 'target':
                  return `${coord}: Crystal Receptor, ${isLitTarget ? 'energized' : 'unlit'}`;
                case 'mirror':
                  return `${coord}: Solid Mirror, ${orientationLabel(currentOrient)}. Press Enter or Space to rotate.`;
                case 'splitter':
                  return `${coord}: Dichroic Beam Splitter, ${orientationLabel(currentOrient)}. Press Enter or Space to rotate.`;
                default:
                  return `${coord}: Empty chamber`;
              }
            })();

            return (
              <button
                key={`${cell.row}-${cell.col}`}
                ref={(el) => {
                  cellButtonRefs.current[cellIdx] = el;
                }}
                type="button"
                role="gridcell"
                aria-label={ariaLabel}
                onKeyDown={(e) => handleKeyDown(e, cell.row, cell.col)}
                onClick={() => handleCellActivate(cell, cellIdx)}
                disabled={!isRotatable && locked}
                className={`relative flex items-center justify-center overflow-hidden rounded-[6px] transition-colors duration-150 ${
                  cell.kind === 'wall'
                    ? 'cursor-default bg-[#1a2233]'
                    : isRotatable && !locked
                      ? 'cursor-pointer bg-[#121927] hover:bg-[#192338] active:bg-[#202d47]'
                      : 'cursor-default bg-[#0e141f]'
                }`}
              >
                {/* Wall monolith */}
                {cell.kind === 'wall' && (
                  <div className="h-full w-full p-1">
                    <div
                      className="flex h-full w-full items-center justify-center rounded-[5px] border border-[#33415a] bg-[#212b3f] shadow-inner"
                      style={{
                        backgroundImage:
                          'linear-gradient(135deg, rgba(148,163,184,0.12) 0%, rgba(15,23,42,0.35) 100%)',
                      }}
                    >
                      <div className="h-2.5 w-2.5 rotate-45 border border-[#475569]/60 bg-[#141c2b]" />
                    </div>
                  </div>
                )}

                {/* Emitter barrel */}
                {cell.kind === 'emitter' && cell.dir !== undefined && (
                  <svg
                    viewBox="0 0 100 100"
                    className="relative z-20 h-full w-full"
                    aria-hidden="true"
                  >
                    <g transform={`rotate(${emitterRotationDeg(cell.dir)} 50 50)`}>
                      <rect
                        x="18"
                        y="24"
                        width="48"
                        height="52"
                        rx="10"
                        fill="#1e293b"
                        stroke={isSolvedVisual ? '#34d399' : '#f59e0b'}
                        strokeWidth="4"
                      />
                      <rect
                        x="64"
                        y="35"
                        width="24"
                        height="30"
                        rx="4"
                        fill="#334155"
                        stroke={isSolvedVisual ? '#6ee7b7' : '#fbbf24'}
                        strokeWidth="3"
                      />
                      <circle
                        cx="44"
                        cy="50"
                        r="13"
                        fill={isSolvedVisual ? '#10b981' : '#f59e0b'}
                      />
                      <circle cx="44" cy="50" r="6" fill="#fef3c7" />
                    </g>
                  </svg>
                )}

                {/* Crystal Receptor (Target) */}
                {cell.kind === 'target' && (
                  <svg
                    viewBox="0 0 100 100"
                    className="relative z-20 h-full w-full"
                    aria-hidden="true"
                  >
                    {/* Shockwave ring mounts and plays once whenever this receptor energizes */}
                    {isLitTarget && (
                      <circle
                        cx="50"
                        cy="50"
                        r="30"
                        fill="none"
                        stroke={isSolvedVisual ? '#34d399' : '#fbbf24'}
                        strokeWidth="4"
                        className="pv-lock-wave"
                      />
                    )}

                    {/* Outer socket */}
                    <polygon
                      points="50,14 78,28 86,50 78,72 50,86 22,72 14,50 22,28"
                      fill={
                        isSolvedVisual
                          ? '#064e3b'
                          : isLitTarget
                            ? '#3b2608'
                            : '#141c2c'
                      }
                      stroke={
                        isSolvedVisual
                          ? '#34d399'
                          : isLitTarget
                            ? '#fbbf24'
                            : '#475569'
                      }
                      strokeWidth={isLitTarget ? '4.5' : '3'}
                    />

                    {/* Inner faceted crystal */}
                    <polygon
                      points="50,27 69,50 50,73 31,50"
                      fill={
                        isSolvedVisual
                          ? '#34d399'
                          : isLitTarget
                            ? '#fbbf24'
                            : '#1e293b'
                      }
                      stroke={
                        isSolvedVisual
                          ? '#d1fae5'
                          : isLitTarget
                            ? '#fef3c7'
                            : '#64748b'
                      }
                      strokeWidth="2.5"
                    />
                    <circle
                      cx="50"
                      cy="50"
                      r={isLitTarget ? '6.5' : '4'}
                      fill={
                        isSolvedVisual
                          ? '#ecfdf5'
                          : isLitTarget
                            ? '#fffbeb'
                            : '#475569'
                      }
                    />
                  </svg>
                )}

                {/* Rotatable Mirror or Dichroic Splitter */}
                {isRotatable && (
                  <div
                    key={isPopping ? `pop-${poppedCell.seq}` : 'rest'}
                    className={`relative z-20 flex h-full w-full items-center justify-center ${
                      isPopping ? 'pv-pop' : ''
                    }`}
                  >
                    {/* Subtle affordance corner ticks so rotatable tiles are instantly recognizable */}
                    {!locked && (
                      <span
                        aria-hidden="true"
                        className={`pointer-events-none absolute inset-[5px] rounded-[5px] border transition-colors ${
                          isHinted
                            ? 'pv-hint-ring border-amber-400 shadow-[inset_0_0_12px_rgba(251,191,36,0.35)]'
                            : cell.kind === 'splitter'
                              ? 'border-sky-400/35'
                              : 'border-slate-500/30'
                        }`}
                      />
                    )}

                    <svg
                      viewBox="0 0 100 100"
                      className="h-full w-full"
                      aria-hidden="true"
                    >
                      {/* Rotary pedestal base */}
                      <circle
                        cx="50"
                        cy="50"
                        r="34"
                        fill={cell.kind === 'splitter' ? 'rgba(14,165,233,0.08)' : 'rgba(148,163,184,0.06)'}
                        stroke={
                          isActiveOptic
                            ? isSolvedVisual
                              ? 'rgba(52,211,153,0.55)'
                              : cell.kind === 'splitter'
                                ? 'rgba(56,189,248,0.65)'
                                : 'rgba(251,191,36,0.55)'
                            : cell.kind === 'splitter'
                              ? 'rgba(56,189,248,0.28)'
                              : 'rgba(100,116,139,0.28)'
                        }
                        strokeWidth="2"
                        strokeDasharray={cell.kind === 'splitter' ? '5 4' : undefined}
                      />

                      {/* Smooth spring-rotated optical blade */}
                      <g
                        style={{
                          transformOrigin: '50px 50px',
                          transform: `rotate(${angleDeg}deg)`,
                          transition: 'transform 185ms cubic-bezier(0.34, 1.56, 0.64, 1)',
                        }}
                      >
                        {cell.kind === 'mirror' ? (
                          <>
                            {/* Solid double-sided titanium/silver optical mirror */}
                            <rect
                              x="14"
                              y="43"
                              width="72"
                              height="14"
                              rx="5"
                              fill="#1e293b"
                              stroke="#94a3b8"
                              strokeWidth="2.5"
                            />
                            <rect
                              x="18"
                              y="47"
                              width="64"
                              height="6"
                              rx="3"
                              fill={isActiveOptic ? '#fef3c7' : '#e2e8f0'}
                            />
                            <circle cx="22" cy="50" r="3" fill="#64748b" />
                            <circle cx="78" cy="50" r="3" fill="#64748b" />
                          </>
                        ) : (
                          <>
                            {/* Translucent dichroic beam-splitter prism */}
                            <rect
                              x="14"
                              y="41"
                              width="72"
                              height="18"
                              rx="6"
                              fill="rgba(56, 189, 248, 0.28)"
                              stroke="#38bdf8"
                              strokeWidth="3"
                            />
                            <line
                              x1="20"
                              y1="50"
                              x2="80"
                              y2="50"
                              stroke="#e0f2fe"
                              strokeWidth="3"
                              strokeDasharray="7 5"
                              strokeLinecap="round"
                            />
                            <polygon points="50,33 56,41 44,41" fill="#38bdf8" />
                            <polygon points="50,67 56,59 44,59" fill="#38bdf8" />
                          </>
                        )}
                      </g>
                    </svg>
                  </div>
                )}
              </button>
            );
          })}
        </div>

        {/* Real-Time Glowing SVG Laser Overlay */}
        <svg
          viewBox={`0 0 ${BOARD_VIEWBOX} ${BOARD_VIEWBOX}`}
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-10 h-full w-full"
        >
          <defs>
            <filter id="pv-laser-glow" x="-25%" y="-25%" width="150%" height="150%">
              <feGaussianBlur stdDeviation="5.5" result="blur" />
              <feMerge>
                <feMergeNode in="blur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
          </defs>

          {/* Outer bloom pass */}
          <g filter="url(#pv-laser-glow)" opacity="0.72">
            {trace.segments.map((seg, idx) => {
              const p1 = edgePoint(seg.row, seg.col, seg.from);
              const p2 = edgePoint(seg.row, seg.col, seg.to);
              const colors = renderBeamStrokeColors(seg);
              return (
                <line
                  key={`glow-${idx}`}
                  x1={p1.x}
                  y1={p1.y}
                  x2={p2.x}
                  y2={p2.y}
                  stroke={colors.glow}
                  strokeWidth={hitStopActive ? 17 : 13}
                  strokeLinecap="round"
                />
              );
            })}
          </g>

          {/* Main laser beam body */}
          <g>
            {trace.segments.map((seg, idx) => {
              const p1 = edgePoint(seg.row, seg.col, seg.from);
              const p2 = edgePoint(seg.row, seg.col, seg.to);
              const colors = renderBeamStrokeColors(seg);
              return (
                <line
                  key={`main-${idx}`}
                  x1={p1.x}
                  y1={p1.y}
                  x2={p2.x}
                  y2={p2.y}
                  stroke={colors.main}
                  strokeWidth={hitStopActive ? 9 : 6}
                  strokeLinecap="round"
                />
              );
            })}
          </g>

          {/* Crisp white-hot core + directional photon pulses */}
          <g>
            {trace.segments.map((seg, idx) => {
              const p1 = edgePoint(seg.row, seg.col, seg.from);
              const p2 = edgePoint(seg.row, seg.col, seg.to);
              const colors = renderBeamStrokeColors(seg);
              return (
                <g key={`core-${idx}`}>
                  <line
                    x1={p1.x}
                    y1={p1.y}
                    x2={p2.x}
                    y2={p2.y}
                    stroke={colors.core}
                    strokeWidth="2.1"
                    strokeLinecap="round"
                    opacity="0.92"
                  />
                  <line
                    x1={p1.x}
                    y1={p1.y}
                    x2={p2.x}
                    y2={p2.y}
                    stroke="#ffffff"
                    strokeWidth="2.6"
                    strokeDasharray="5 19"
                    strokeLinecap="round"
                    className="pv-beam-flow"
                    opacity="0.78"
                  />
                </g>
              );
            })}
          </g>

          {/* Bright reflection & split junction sparks */}
          {trace.activeOpticCells.map((cellIdx) => {
            const r = Math.floor(cellIdx / GRID_SIZE);
            const c = cellIdx % GRID_SIZE;
            const cx = c * CELL_UNIT + CELL_UNIT / 2;
            const cy = r * CELL_UNIT + CELL_UNIT / 2;
            return (
              <circle
                key={`node-${cellIdx}`}
                cx={cx}
                cy={cy}
                r={hitStopActive ? 9 : 5.5}
                fill={isSolvedVisual ? '#ecfdf5' : '#fef3c7'}
                opacity="0.92"
              />
            );
          })}
        </svg>

        {/* White-hot brief hit-stop optical flash overlay on unlock */}
        {hitStopActive && (
          <div
            aria-hidden="true"
            className="pv-hitstop-overlay pointer-events-none absolute inset-0 z-20 bg-emerald-200/45 mix-blend-screen"
          />
        )}

        {/* High-DPI Celebration & Spark Particle Layer */}
        <ParticleOverlay ref={particleRef} />
      </div>
    </div>
  );
}
