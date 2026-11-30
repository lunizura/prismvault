import { useEffect } from 'react';
import { CloseIcon } from './Icons.tsx';

type HowToPlayModalProps = {
  open: boolean;
  onClose: () => void;
};

export function HowToPlayModal({ open, onClose }: HowToPlayModalProps) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="pv-help-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        className="pv-sheet-enter flex max-h-[88vh] w-full max-w-md flex-col overflow-hidden rounded-2xl border border-[#2a364d] bg-[#101520] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-[#1f2a3e] px-5 py-4">
          <h2 id="pv-help-title" className="text-base font-semibold text-slate-100">
            How to Crack the Vault
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close instructions"
            className="flex h-11 w-11 cursor-pointer items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-[#1a2438] hover:text-slate-100"
          >
            <CloseIcon className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-4 overflow-y-auto px-5 py-4 text-sm leading-relaxed text-slate-300">
          <p>
            Route the laser beam to energize <strong className="text-slate-100">every crystal receptor</strong> at
            once. Everyone on Reddit gets the exact same Daily Vault each UTC day, with a
            verified optimal Par move count.
          </p>

          <div className="space-y-2.5">
            <div className="flex items-center gap-3 rounded-xl border border-[#202b40] bg-[#0b1019] p-3">
              <svg viewBox="0 0 60 60" className="h-10 w-10 shrink-0" aria-hidden="true">
                <circle cx="30" cy="30" r="22" fill="rgba(148,163,184,0.08)" stroke="#64748b" strokeWidth="1.5" />
                <g transform="rotate(-45 30 30)">
                  <rect x="8" y="25" width="44" height="10" rx="4" fill="#1e293b" stroke="#94a3b8" strokeWidth="2" />
                  <rect x="11" y="28" width="38" height="4" rx="2" fill="#e2e8f0" />
                </g>
              </svg>
              <div>
                <div className="text-xs font-semibold text-slate-100">Solid Mirror (Tap to Rotate)</div>
                <div className="text-xs text-slate-400">
                  Bounces an incoming beam 90 degrees between / and \ angles.
                </div>
              </div>
            </div>

            <div className="flex items-center gap-3 rounded-xl border border-[#202b40] bg-[#0b1019] p-3">
              <svg viewBox="0 0 60 60" className="h-10 w-10 shrink-0" aria-hidden="true">
                <circle
                  cx="30"
                  cy="30"
                  r="22"
                  fill="rgba(14,165,233,0.1)"
                  stroke="#38bdf8"
                  strokeWidth="1.5"
                  strokeDasharray="4 3"
                />
                <g transform="rotate(-45 30 30)">
                  <rect x="8" y="24" width="44" height="12" rx="4" fill="rgba(56,189,248,0.28)" stroke="#38bdf8" strokeWidth="2" />
                  <line x1="12" y1="30" x2="48" y2="30" stroke="#e0f2fe" strokeWidth="2" strokeDasharray="5 4" />
                </g>
              </svg>
              <div>
                <div className="text-xs font-semibold text-sky-300">Dichroic Splitter (Tap to Rotate)</div>
                <div className="text-xs text-slate-400">
                  Splits light in two: passes straight through AND reflects 90 degrees in cyan.
                </div>
              </div>
            </div>

            <div className="flex items-center gap-3 rounded-xl border border-[#202b40] bg-[#0b1019] p-3">
              <svg viewBox="0 0 60 60" className="h-10 w-10 shrink-0" aria-hidden="true">
                <polygon points="30,8 48,18 52,30 48,42 30,52 12,42 8,30 12,18" fill="#3b2608" stroke="#fbbf24" strokeWidth="2.5" />
                <polygon points="30,17 41,30 30,43 19,30" fill="#fbbf24" stroke="#fef3c7" strokeWidth="1.5" />
              </svg>
              <div>
                <div className="text-xs font-semibold text-amber-300">Crystal Receptor (Absorbs Beam)</div>
                <div className="text-xs text-slate-400">
                  Absorbs the laser when hit. Use splitters to energize all receptors simultaneously.
                </div>
              </div>
            </div>
          </div>

          <div className="rounded-xl border border-[#202b40] bg-[#141c2b] px-3.5 py-2.5 text-xs text-slate-300">
            <strong className="text-slate-100">Keyboard:</strong> Arrow keys to move, Space/Enter to
            rotate, <code className="font-mono-tabular text-amber-300">Z</code> Undo,{' '}
            <code className="font-mono-tabular text-amber-300">R</code> Reset,{' '}
            <code className="font-mono-tabular text-amber-300">M</code> Mute.
          </div>

          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] w-full cursor-pointer rounded-xl bg-amber-400 px-4 text-sm font-semibold text-[#090c12] transition-colors hover:bg-amber-300"
          >
            Back to Vault
          </button>
        </div>
      </div>
    </div>
  );
}
