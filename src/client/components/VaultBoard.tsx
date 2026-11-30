import {
  useCallback,
  useEffect,
  useMemo,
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
const COL_LABELS = ['A', 'B', 'C', 'D', 'E', 'F'];
const ROW_LABELS = ['1', '2', '3', '4', '5', '6'];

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

function CornerScrew({ positionClass }: { positionClass: string }) {
  return (
    <span
      aria-hidden="true"
      className={`pointer-events-none absolute flex h-2.5 w-2.5 items-center justify-center rounded-full border border-[#3a4a66] bg-[#161f30] shadow-inner ${positionClass}`}
    >
      <span className="h-[1px] w-1.5 rotate-45 bg-[#526585]" />
    </span>
  );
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

  // Smooth decaying quadratic trauma shake (visual pivot only, never desyncing hitboxes)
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

  const handleKeyDown = (
    e: ReactKeyboardEvent<HTMLButtonElement>,
    row: number,
    col: number
  ) => {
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

  // Precompute subtle local floor light-spill per cell touched by a laser beam
  const cellLightMap = useMemo(() => {
    const map = new Map<number, 'primary' | 'split'>();
    for (const seg of trace.segments) {
      const idx = seg.row * GRID_SIZE + seg.col;
      const existing = map.get(idx);
      if (!existing || (existing === 'split' && !seg.isSplit)) {
        map.set(idx, seg.isSplit ? 'split' : 'primary');
      }
    }
    return map;
  }, [trace.segments]);

  const litTargetSet = useMemo(
    () => new Set(trace.litTargetIndices),
    [trace.litTargetIndices]
  );
  const activeOpticSet = useMemo(
    () => new Set(trace.activeOpticCells),
    [trace.activeOpticCells]
  );
  const isSolvedVisual = trace.isSolved && !hitStopActive;

  const renderBeamStrokeColors = (seg: BeamSegment) => {
    if (hitStopActive) {
      return {
        haze: '#ffffff',
        glow: '#ffffff',
        main: '#ffffff',
        core: '#ffffff',
      };
    }
    if (isSolvedVisual) {
      return {
        haze: '#059669',
        glow: '#10b981',
        main: '#34d399',
        core: '#ecfdf5',
      };
    }
    if (seg.isSplit) {
      return {
        haze: '#0284c7',
        glow: '#0ea5e9',
        main: '#38bdf8',
        core: '#e0f2fe',
      };
    }
    return {
      haze: '#b45309',
      glow: '#f59e0b',
      main: '#fbbf24',
      core: '#fffbeb',
    };
  };

  return (
    <div
      ref={boardVisualRef}
      className={`relative mx-auto w-full max-w-[424px] select-none rounded-2xl border px-3.5 pt-3 pb-3.5 transition-colors duration-300 ${
        isSolvedVisual
          ? 'pv-vault-chassis-solved border-emerald-400/65'
          : 'pv-vault-chassis border-[#2d3b54]'
      }`}
    >
      {/* Machined corner fasteners */}
      <CornerScrew positionClass="top-1.5 left-1.5" />
      <CornerScrew positionClass="top-1.5 right-1.5" />
      <CornerScrew positionClass="bottom-1.5 left-1.5" />
      <CornerScrew positionClass="bottom-1.5 right-1.5" />

      {/* Optical Bench Column Indices (A-F) */}
      <div
        aria-hidden="true"
        className="mb-1 grid grid-cols-6 pl-3.5 text-center font-mono-tabular text-[9px] font-semibold tracking-widest text-slate-500/80"
      >
        {COL_LABELS.map((col) => (
          <span key={col}>{col}</span>
        ))}
      </div>

      <div className="flex items-stretch gap-1">
        {/* Optical Bench Row Indices (1-6) */}
        <div
          aria-hidden="true"
          className="grid w-2.5 grid-rows-6 items-center text-right font-mono-tabular text-[9px] font-semibold text-slate-500/80"
        >
          {ROW_LABELS.map((row) => (
            <span key={row}>{row}</span>
          ))}
        </div>

        {/* Recessed Chamber Square */}
        <div
          className={`relative aspect-square flex-1 overflow-hidden rounded-xl border transition-colors duration-300 ${
            isSolvedVisual
              ? 'border-emerald-400/45 bg-[#06110e]'
              : 'border-[#243147] bg-[#080c14]'
          }`}
        >
          {/* Interactive 6x6 Optical Cell Grid */}
          <div
            role="grid"
            aria-label={`PrismVault ${GRID_SIZE} by ${GRID_SIZE} optical puzzle grid`}
            className="grid h-full w-full grid-cols-6 grid-rows-6 gap-[3px] bg-[#161f30] p-[3px]"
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
              const lightType = cellLightMap.get(cellIdx);

              const ariaLabel = (() => {
                const coord = `Row ${cell.row + 1}, Column ${COL_LABELS[cell.col] ?? cell.col + 1}`;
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
                      ? 'cursor-default bg-[#141c2c]'
                      : isRotatable && !locked
                        ? 'pv-optical-cell-rotatable cursor-pointer active:brightness-110'
                        : 'pv-optical-cell cursor-default'
                  }`}
                >
                  {/* Subtle optical floor light spill from passing beams */}
                  {lightType && cell.kind !== 'wall' && (
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-0 transition-opacity duration-200"
                      style={{
                        background: isSolvedVisual
                          ? 'radial-gradient(circle, rgba(52,211,153,0.18) 0%, rgba(16,185,129,0) 74%)'
                          : lightType === 'split'
                            ? 'radial-gradient(circle, rgba(56,189,248,0.16) 0%, rgba(14,165,233,0) 74%)'
                            : 'radial-gradient(circle, rgba(251,191,36,0.15) 0%, rgba(245,158,11,0) 74%)',
                      }}
                    />
                  )}

                  {/* Precision optical bench center alignment dot on empty cells */}
                  {cell.kind === 'empty' && (
                    <span
                      aria-hidden="true"
                      className="pointer-events-none h-1 w-1 rounded-full bg-slate-600/35"
                    />
                  )}

                  {/* Heavy Machined Gunmetal Wall Monolith */}
                  {cell.kind === 'wall' && (
                    <svg
                      viewBox="0 0 100 100"
                      className="relative z-10 h-full w-full p-[3px]"
                      aria-hidden="true"
                    >
                      <defs>
                        <linearGradient id={`wall-grad-${cellIdx}`} x1="0" y1="0" x2="1" y2="1">
                          <stop offset="0%" stopColor="#33415a" />
                          <stop offset="50%" stopColor="#202a3d" />
                          <stop offset="100%" stopColor="#141b29" />
                        </linearGradient>
                      </defs>
                      <rect
                        x="6"
                        y="6"
                        width="88"
                        height="88"
                        rx="10"
                        fill={`url(#wall-grad-${cellIdx})`}
                        stroke="#435472"
                        strokeWidth="2.5"
                      />
                      <rect
                        x="17"
                        y="17"
                        width="66"
                        height="66"
                        rx="6"
                        fill="#151d2c"
                        stroke="#2c3a52"
                        strokeWidth="2"
                      />
                      <line x1="25" y1="25" x2="75" y2="75" stroke="#28354b" strokeWidth="2.2" />
                      <line x1="75" y1="25" x2="25" y2="75" stroke="#28354b" strokeWidth="2.2" />
                      <circle cx="15" cy="15" r="2.6" fill="#4b5e7e" />
                      <circle cx="85" cy="15" r="2.6" fill="#4b5e7e" />
                      <circle cx="15" cy="85" r="2.6" fill="#4b5e7e" />
                      <circle cx="85" cy="85" r="2.6" fill="#4b5e7e" />
                      <rect
                        x="42"
                        y="42"
                        width="16"
                        height="16"
                        rx="3"
                        transform="rotate(45 50 50)"
                        fill="#1f293d"
                        stroke="#475569"
                        strokeWidth="2"
                      />
                    </svg>
                  )}

                  {/* Precision Brass & Gunmetal Laser Emitter */}
                  {cell.kind === 'emitter' && cell.dir !== undefined && (
                    <svg
                      viewBox="0 0 100 100"
                      className="relative z-20 h-full w-full"
                      aria-hidden="true"
                    >
                      <defs>
                        <linearGradient id="pv-emit-body" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stopColor="#334155" />
                          <stop offset="50%" stopColor="#1e293b" />
                          <stop offset="100%" stopColor="#0f172a" />
                        </linearGradient>
                        <radialGradient id="pv-emit-core" cx="50%" cy="50%" r="50%">
                          <stop offset="0%" stopColor="#ffffff" />
                          <stop
                            offset="45%"
                            stopColor={isSolvedVisual ? '#6ee7b7' : '#fde68a'}
                          />
                          <stop
                            offset="100%"
                            stopColor={isSolvedVisual ? '#059669' : '#d97706'}
                          />
                        </radialGradient>
                      </defs>
                      <g transform={`rotate(${emitterRotationDeg(cell.dir)} 50 50)`}>
                        {/* Rear heatsink ribs */}
                        <rect x="10" y="29" width="12" height="42" rx="3" fill="#0f172a" stroke="#475569" strokeWidth="2" />
                        <line x1="12" y1="39" x2="20" y2="39" stroke="#64748b" strokeWidth="2" />
                        <line x1="12" y1="50" x2="20" y2="50" stroke="#64748b" strokeWidth="2" />
                        <line x1="12" y1="61" x2="20" y2="61" stroke="#64748b" strokeWidth="2" />
                        {/* Main collimator housing */}
                        <rect
                          x="18"
                          y="22"
                          width="50"
                          height="56"
                          rx="11"
                          fill="url(#pv-emit-body)"
                          stroke={isSolvedVisual ? '#34d399' : '#f59e0b'}
                          strokeWidth="3.5"
                        />
                        {/* Brass focusing nozzle */}
                        <path
                          d="M66 32 L88 37 L88 63 L66 68 Z"
                          fill="#273449"
                          stroke={isSolvedVisual ? '#6ee7b7' : '#fbbf24'}
                          strokeWidth="2.8"
                          strokeLinejoin="round"
                        />
                        {/* Glowing plasma lens core */}
                        <circle
                          cx="43"
                          cy="50"
                          r="15"
                          fill="url(#pv-emit-core)"
                          className="pv-core-pulse"
                        />
                        <circle
                          cx="43"
                          cy="50"
                          r="18"
                          fill="none"
                          stroke={isSolvedVisual ? '#34d399' : '#fbbf24'}
                          strokeWidth="1.5"
                          opacity="0.45"
                        />
                        {/* Aperture lens tip */}
                        <line
                          x1="88"
                          y1="42"
                          x2="88"
                          y2="58"
                          stroke={isSolvedVisual ? '#a7f3d0' : '#fef3c7'}
                          strokeWidth="4"
                          strokeLinecap="round"
                        />
                      </g>
                    </svg>
                  )}

                  {/* Faceted Vault Crystal Receptor (Target) */}
                  {cell.kind === 'target' && (
                    <svg
                      viewBox="0 0 100 100"
                      className="relative z-20 h-full w-full"
                      aria-hidden="true"
                    >
                      <defs>
                        <radialGradient id={`pv-gem-${cellIdx}`} cx="38%" cy="34%" r="65%">
                          <stop
                            offset="0%"
                            stopColor={
                              isSolvedVisual
                                ? '#ecfdf5'
                                : isLitTarget
                                  ? '#fffbeb'
                                  : '#475569'
                            }
                          />
                          <stop
                            offset="52%"
                            stopColor={
                              isSolvedVisual
                                ? '#34d399'
                                : isLitTarget
                                  ? '#fbbf24'
                                  : '#1e293b'
                            }
                          />
                          <stop
                            offset="100%"
                            stopColor={
                              isSolvedVisual
                                ? '#047857'
                                : isLitTarget
                                  ? '#b45309'
                                  : '#0f172a'
                            }
                          />
                        </radialGradient>
                      </defs>

                      {/* One-shot shockwave ring when energized */}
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

                      {/* 4 Vault Locking Caliper Prongs */}
                      <g
                        stroke={
                          isSolvedVisual
                            ? '#6ee7b7'
                            : isLitTarget
                              ? '#fbbf24'
                              : '#475569'
                        }
                        strokeWidth="3.2"
                        strokeLinecap="round"
                      >
                        <line x1="50" y1="8" x2="50" y2="17" />
                        <line x1="50" y1="83" x2="50" y2="92" />
                        <line x1="8" y1="50" x2="17" y2="50" />
                        <line x1="83" y1="50" x2="92" y2="50" />
                      </g>

                      {/* Octagonal machined lock bezel */}
                      <polygon
                        points="50,15 76,26 85,50 76,74 50,85 24,74 15,50 24,26"
                        fill={
                          isSolvedVisual
                            ? '#063d2f'
                            : isLitTarget
                              ? '#332006'
                              : '#111827'
                        }
                        stroke={
                          isSolvedVisual
                            ? '#34d399'
                            : isLitTarget
                              ? '#fbbf24'
                              : '#3c4c66'
                        }
                        strokeWidth={isLitTarget ? '3.8' : '2.8'}
                      />

                      {/* Faceted inner crystal jewel */}
                      <polygon
                        points="50,24 72,50 50,76 28,50"
                        fill={`url(#pv-gem-${cellIdx})`}
                        stroke={
                          isSolvedVisual
                            ? '#d1fae5'
                            : isLitTarget
                              ? '#fef3c7'
                              : '#64748b'
                        }
                        strokeWidth="2.2"
                      />
                      {/* Crystal facet lines */}
                      <polygon
                        points="50,35 61,50 50,65 39,50"
                        fill="none"
                        stroke={
                          isSolvedVisual
                            ? '#ecfdf5'
                            : isLitTarget
                              ? '#fffbeb'
                              : '#475569'
                        }
                        strokeWidth="1.4"
                        opacity="0.75"
                      />
                      <line
                        x1="50"
                        y1="24"
                        x2="50"
                        y2="35"
                        stroke="rgba(255,255,255,0.45)"
                        strokeWidth="1.2"
                      />
                      <line
                        x1="50"
                        y1="65"
                        x2="50"
                        y2="76"
                        stroke="rgba(255,255,255,0.25)"
                        strokeWidth="1.2"
                      />
                    </svg>
                  )}

                  {/* Rotatable Precision Mirror or Dichroic Beam Splitter */}
                  {isRotatable && (
                    <div
                      key={isPopping ? `pop-${poppedCell.seq}` : 'rest'}
                      className={`relative z-20 flex h-full w-full items-center justify-center ${
                        isPopping ? 'pv-pop' : ''
                      }`}
                    >
                      {/* Practice Hint Pulse Frame */}
                      {isHinted && !locked && (
                        <span
                          aria-hidden="true"
                          className="pv-hint-ring pointer-events-none absolute inset-[3px] rounded-[5px] border-2 border-amber-400 shadow-[inset_0_0_14px_rgba(251,191,36,0.42)]"
                        />
                      )}

                      <svg
                        viewBox="0 0 100 100"
                        className="h-full w-full"
                        aria-hidden="true"
                      >
                        <defs>
                          <linearGradient id={`pv-mirror-metal-${cellIdx}`} x1="0" y1="0" x2="1" y2="1">
                            <stop offset="0%" stopColor="#f8fafc" />
                            <stop offset="45%" stopColor={isActiveOptic ? '#fef3c7' : '#cbd5e1'} />
                            <stop offset="100%" stopColor="#94a3b8" />
                          </linearGradient>
                          <linearGradient id={`pv-prism-glass-${cellIdx}`} x1="0" y1="0" x2="1" y2="1">
                            <stop offset="0%" stopColor="rgba(186, 230, 253, 0.58)" />
                            <stop offset="50%" stopColor="rgba(56, 189, 248, 0.24)" />
                            <stop offset="100%" stopColor="rgba(14, 165, 233, 0.45)" />
                          </linearGradient>
                        </defs>

                        {/* Precision Rotary Pedestal Dial with 45-degree Detent Ticks */}
                        <circle
                          cx="50"
                          cy="50"
                          r="38"
                          fill={
                            cell.kind === 'splitter'
                              ? 'rgba(14, 165, 233, 0.08)'
                              : 'rgba(148, 163, 184, 0.06)'
                          }
                          stroke={
                            isActiveOptic
                              ? isSolvedVisual
                                ? 'rgba(52, 211, 153, 0.65)'
                                : cell.kind === 'splitter'
                                  ? 'rgba(56, 189, 248, 0.72)'
                                  : 'rgba(251, 191, 36, 0.65)'
                              : cell.kind === 'splitter'
                                ? 'rgba(56, 189, 248, 0.34)'
                                : 'rgba(148, 163, 184, 0.28)'
                          }
                          strokeWidth="2"
                          strokeDasharray={cell.kind === 'splitter' ? '6 4' : undefined}
                        />
                        {/* Subtle 4-corner rotary affordance pips */}
                        {!locked && (
                          <g
                            fill={
                              cell.kind === 'splitter'
                                ? 'rgba(56, 189, 248, 0.55)'
                                : 'rgba(148, 163, 184, 0.45)'
                            }
                          >
                            <circle cx="50" cy="12" r="2" />
                            <circle cx="88" cy="50" r="2" />
                            <circle cx="50" cy="88" r="2" />
                            <circle cx="12" cy="50" r="2" />
                          </g>
                        )}

                        {/* Smooth Spring-Rotated Optical Assembly */}
                        <g
                          style={{
                            transformOrigin: '50px 50px',
                            transform: `rotate(${angleDeg}deg)`,
                            transition:
                              'transform 185ms cubic-bezier(0.34, 1.56, 0.64, 1)',
                          }}
                        >
                          {cell.kind === 'mirror' ? (
                            <>
                              {/* Machined dark titanium backing */}
                              <rect
                                x="12"
                                y="42"
                                width="76"
                                height="16"
                                rx="6"
                                fill="#162032"
                                stroke={isActiveOptic ? '#fbbf24' : '#64748b'}
                                strokeWidth="2.4"
                              />
                              {/* Polished silvered mirror bar */}
                              <rect
                                x="16"
                                y="46.5"
                                width="68"
                                height="7"
                                rx="3.5"
                                fill={`url(#pv-mirror-metal-${cellIdx})`}
                              />
                              {/* Center specular glint */}
                              <rect
                                x="34"
                                y="48.5"
                                width="32"
                                height="2.6"
                                rx="1.3"
                                fill="#ffffff"
                                opacity={isActiveOptic ? '0.95' : '0.55'}
                              />
                              {/* End cap pivot bolts */}
                              <circle cx="18" cy="50" r="3.4" fill="#334155" stroke="#94a3b8" strokeWidth="1.4" />
                              <circle cx="82" cy="50" r="3.4" fill="#334155" stroke="#94a3b8" strokeWidth="1.4" />
                            </>
                          ) : (
                            <>
                              {/* Translucent sapphire dichroic crystal plate */}
                              <rect
                                x="12"
                                y="39"
                                width="76"
                                height="22"
                                rx="7"
                                fill={`url(#pv-prism-glass-${cellIdx})`}
                                stroke="#38bdf8"
                                strokeWidth="2.8"
                              />
                              {/* Internal semi-silvered beam-splitting film */}
                              <line
                                x1="18"
                                y1="50"
                                x2="82"
                                y2="50"
                                stroke="#e0f2fe"
                                strokeWidth="2.8"
                                strokeDasharray="8 5"
                                strokeLinecap="round"
                              />
                              {/* Machined end clamps */}
                              <rect x="11" y="42" width="7" height="16" rx="2.5" fill="#1e293b" stroke="#7dd3fc" strokeWidth="1.8" />
                              <rect x="82" y="42" width="7" height="16" rx="2.5" fill="#1e293b" stroke="#7dd3fc" strokeWidth="1.8" />
                              {/* Dual refraction chevron cues */}
                              <polygon points="50,31 56,39 44,39" fill="#7dd3fc" />
                              <polygon points="50,69 56,61 44,61" fill="#7dd3fc" />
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

          {/* Real-Time Multi-Pass Glowing SVG Laser Engine */}
          <svg
            viewBox={`0 0 ${BOARD_VIEWBOX} ${BOARD_VIEWBOX}`}
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 z-10 h-full w-full"
          >
            <defs>
              <filter id="pv-laser-haze" x="-30%" y="-30%" width="160%" height="160%">
                <feGaussianBlur stdDeviation="9" />
              </filter>
              <filter id="pv-laser-bloom" x="-25%" y="-25%" width="150%" height="150%">
                <feGaussianBlur stdDeviation="3.6" result="blur" />
                <feMerge>
                  <feMergeNode in="blur" />
                  <feMergeNode in="SourceGraphic" />
                </feMerge>
              </filter>
            </defs>

            {/* Pass 1: Wide atmospheric optical haze */}
            <g filter="url(#pv-laser-haze)" opacity={hitStopActive ? '0.65' : '0.32'}>
              {trace.segments.map((seg, idx) => {
                const p1 = edgePoint(seg.row, seg.col, seg.from);
                const p2 = edgePoint(seg.row, seg.col, seg.to);
                const colors = renderBeamStrokeColors(seg);
                return (
                  <line
                    key={`haze-${idx}`}
                    x1={p1.x}
                    y1={p1.y}
                    x2={p2.x}
                    y2={p2.y}
                    stroke={colors.haze}
                    strokeWidth={hitStopActive ? 26 : 20}
                    strokeLinecap="round"
                  />
                );
              })}
            </g>

            {/* Pass 2: Tight laser bloom */}
            <g filter="url(#pv-laser-bloom)" opacity="0.82">
              {trace.segments.map((seg, idx) => {
                const p1 = edgePoint(seg.row, seg.col, seg.from);
                const p2 = edgePoint(seg.row, seg.col, seg.to);
                const colors = renderBeamStrokeColors(seg);
                return (
                  <line
                    key={`bloom-${idx}`}
                    x1={p1.x}
                    y1={p1.y}
                    x2={p2.x}
                    y2={p2.y}
                    stroke={colors.glow}
                    strokeWidth={hitStopActive ? 15 : 10.5}
                    strokeLinecap="round"
                  />
                );
              })}
            </g>

            {/* Pass 3: Saturated beam tube */}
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
                    strokeWidth={hitStopActive ? 8.5 : 5.2}
                    strokeLinecap="round"
                  />
                );
              })}
            </g>

            {/* Pass 4: White-hot inner filament + animated directional photon packets */}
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
                      opacity="0.95"
                    />
                    <line
                      x1={p1.x}
                      y1={p1.y}
                      x2={p2.x}
                      y2={p2.y}
                      stroke="#ffffff"
                      strokeWidth="2.7"
                      strokeDasharray="6 22"
                      strokeLinecap="round"
                      className="pv-beam-flow"
                      opacity="0.82"
                    />
                  </g>
                );
              })}
            </g>

            {/* Crisp optical star-flares at active reflection & split junctions */}
            {trace.activeOpticCells.map((cellIdx) => {
              const r = Math.floor(cellIdx / GRID_SIZE);
              const c = cellIdx % GRID_SIZE;
              const cx = c * CELL_UNIT + CELL_UNIT / 2;
              const cy = r * CELL_UNIT + CELL_UNIT / 2;
              const flareColor = hitStopActive
                ? '#ffffff'
                : isSolvedVisual
                  ? '#d1fae5'
                  : '#fef3c7';
              return (
                <g key={`node-${cellIdx}`}>
                  <circle
                    cx={cx}
                    cy={cy}
                    r={hitStopActive ? 14 : 9}
                    fill={isSolvedVisual ? '#34d399' : '#fbbf24'}
                    opacity="0.34"
                    filter="url(#pv-laser-bloom)"
                  />
                  <circle cx={cx} cy={cy} r={hitStopActive ? 7 : 4.5} fill={flareColor} />
                </g>
              );
            })}
          </svg>

          {/* White-hot brief hit-stop optical flash overlay on unlock */}
          {hitStopActive && (
            <div
              aria-hidden="true"
              className="pv-hitstop-overlay pointer-events-none absolute inset-0 z-20 bg-emerald-200/50 mix-blend-screen"
            />
          )}

          {/* High-DPI Celebration & Spark Particle Layer */}
          <ParticleOverlay ref={particleRef} />
        </div>
      </div>
    </div>
  );
}
