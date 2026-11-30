import { forwardRef, useEffect, useImperativeHandle, useRef } from 'react';
import { GRID_SIZE } from '../../shared/puzzle/types.ts';

type Particle = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  alpha: number;
  life: number;
  maxLife: number;
  rotation: number;
  vRot: number;
  shape: 'diamond' | 'spark';
};

export type ParticleOverlayHandle = {
  burstAtCell: (
    row: number,
    col: number,
    color: string,
    count?: number,
    speed?: number
  ) => void;
  celebrateVault: (targets: ReadonlyArray<{ row: number; col: number }>) => void;
};

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || !window.matchMedia) return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export const ParticleOverlay = forwardRef<ParticleOverlayHandle>(
  function ParticleOverlay(_props, ref) {
    const canvasRef = useRef<HTMLCanvasElement | null>(null);
    const particlesRef = useRef<Particle[]>([]);
    const rafRef = useRef<number | null>(null);
    const lastTimeRef = useRef<number>(0);

    const startLoop = () => {
      if (rafRef.current !== null) return;
      lastTimeRef.current = performance.now();

      const tick = (now: number) => {
        const canvas = canvasRef.current;
        if (!canvas) {
          rafRef.current = null;
          return;
        }
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          rafRef.current = null;
          return;
        }

        const dt = Math.min(0.05, (now - lastTimeRef.current) / 1000);
        lastTimeRef.current = now;

        const dpr = window.devicePixelRatio || 1;
        const cssW = canvas.clientWidth;
        const cssH = canvas.clientHeight;
        if (
          cssW > 0 &&
          cssH > 0 &&
          (canvas.width !== Math.round(cssW * dpr) ||
            canvas.height !== Math.round(cssH * dpr))
        ) {
          canvas.width = Math.round(cssW * dpr);
          canvas.height = Math.round(cssH * dpr);
        }

        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.clearRect(0, 0, cssW, cssH);

        const nextList: Particle[] = [];
        for (const p of particlesRef.current) {
          p.life += dt;
          if (p.life >= p.maxLife) continue;

          p.vy += 260 * dt; // subtle gravity
          p.vx *= Math.pow(0.24, dt); // smooth air drag
          p.vy *= Math.pow(0.45, dt);
          p.x += p.vx * dt;
          p.y += p.vy * dt;
          p.rotation += p.vRot * dt;

          const progress = p.life / p.maxLife;
          p.alpha = Math.max(0, 1 - progress * progress);

          ctx.save();
          ctx.translate(p.x, p.y);
          ctx.rotate(p.rotation);
          ctx.globalAlpha = p.alpha;
          ctx.fillStyle = p.color;

          if (p.shape === 'diamond') {
            const s = p.size * (1 - progress * 0.35);
            ctx.beginPath();
            ctx.moveTo(0, -s);
            ctx.lineTo(s * 0.72, 0);
            ctx.lineTo(0, s);
            ctx.lineTo(-s * 0.72, 0);
            ctx.closePath();
            ctx.fill();
          } else {
            ctx.fillRect(-p.size * 1.4, -p.size * 0.35, p.size * 2.8, p.size * 0.7);
          }

          ctx.restore();
          nextList.push(p);
        }

        particlesRef.current = nextList;
        if (nextList.length > 0) {
          rafRef.current = requestAnimationFrame(tick);
        } else {
          ctx.clearRect(0, 0, cssW, cssH);
          rafRef.current = null;
        }
      };

      rafRef.current = requestAnimationFrame(tick);
    };

    useEffect(() => {
      return () => {
        if (rafRef.current !== null) {
          cancelAnimationFrame(rafRef.current);
          rafRef.current = null;
        }
      };
    }, []);

    useImperativeHandle(ref, () => ({
      burstAtCell(row, col, color, count = 8, speed = 150) {
        if (prefersReducedMotion()) return;
        const canvas = canvasRef.current;
        if (!canvas) return;
        const w = canvas.clientWidth;
        const h = canvas.clientHeight;
        if (w <= 0 || h <= 0) return;

        const cx = ((col + 0.5) / GRID_SIZE) * w;
        const cy = ((row + 0.5) / GRID_SIZE) * h;

        for (let i = 0; i < count; i++) {
          const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.45;
          const spd = speed * (0.55 + Math.random() * 0.7);
          particlesRef.current.push({
            x: cx,
            y: cy,
            vx: Math.cos(angle) * spd,
            vy: Math.sin(angle) * spd - 20,
            size: 2.2 + Math.random() * 2.4,
            color,
            alpha: 1,
            life: 0,
            maxLife: 0.36 + Math.random() * 0.24,
            rotation: angle,
            vRot: (Math.random() - 0.5) * 9,
            shape: i % 2 === 0 ? 'spark' : 'diamond',
          });
        }
        startLoop();
      },

      celebrateVault(targets) {
        if (prefersReducedMotion()) return;
        const canvas = canvasRef.current;
        if (!canvas) return;
        const w = canvas.clientWidth;
        const h = canvas.clientHeight;
        if (w <= 0 || h <= 0) return;

        const palette = ['#34d399', '#fbbf24', '#fef3c7', '#38bdf8', '#a7f3d0'];
        const origins =
          targets.length > 0
            ? targets
            : [{ row: 2.5, col: 2.5 }];

        for (const t of origins) {
          const cx = ((t.col + 0.5) / GRID_SIZE) * w;
          const cy = ((t.row + 0.5) / GRID_SIZE) * h;
          const perTarget = 22;

          for (let i = 0; i < perTarget; i++) {
            const angle = Math.random() * Math.PI * 2;
            const spd = 90 + Math.random() * 230;
            particlesRef.current.push({
              x: cx,
              y: cy,
              vx: Math.cos(angle) * spd,
              vy: Math.sin(angle) * spd - 70,
              size: 3 + Math.random() * 3.8,
              color: palette[i % palette.length] ?? '#34d399',
              alpha: 1,
              life: 0,
              maxLife: 0.72 + Math.random() * 0.55,
              rotation: Math.random() * Math.PI,
              vRot: (Math.random() - 0.5) * 11,
              shape: i % 3 === 0 ? 'spark' : 'diamond',
            });
          }
        }
        startLoop();
      },
    }));

    return (
      <canvas
        ref={canvasRef}
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-30 h-full w-full"
      />
    );
  }
);
