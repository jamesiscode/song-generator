import React, { useEffect, useRef } from 'react';

export type ConfettiTheme =
  | 'team_stars'
  | 'story_forest'
  | 'music_notes'
  | 'word_sparkles'
  | 'golden_trophy'
  | 'grand_milestone';

interface ThemedConfettiProps {
  theme: ConfettiTheme | null;
  burstKey: number;
}

type ShapeKind = 'star' | 'circle' | 'leaf' | 'diamond' | 'note' | 'beamedNote' | 'ribbon' | 'trophy';

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  rotation: number;
  vr: number;
  color: string;
  shape: ShapeKind;
  alpha: number;
  gravity: number;
}

const THEME_CONFIG: Record<
  ConfettiTheme,
  { colors: string[]; shapes: ShapeKind[]; count: number; dualCannons: boolean }
> = {
  team_stars: {
    colors: ['#6366F1', '#F59E0B', '#EC4899', '#3B82F6', '#10B981'],
    shapes: ['star', 'circle', 'diamond'],
    count: 55,
    dualCannons: false,
  },
  story_forest: {
    colors: ['#10B981', '#F59E0B', '#D97706', '#34D399', '#FBBF24'],
    shapes: ['leaf', 'diamond', 'star'],
    count: 55,
    dualCannons: false,
  },
  music_notes: {
    colors: ['#8B5CF6', '#EC4899', '#F59E0B', '#0EA5E9', '#10B981'],
    shapes: ['note', 'beamedNote', 'star'],
    count: 62,
    dualCannons: false,
  },
  word_sparkles: {
    colors: ['#0EA5E9', '#F43F5E', '#A855F7', '#F59E0B', '#22C55E'],
    shapes: ['diamond', 'star', 'circle'],
    count: 58,
    dualCannons: false,
  },
  golden_trophy: {
    colors: ['#F59E0B', '#FBBF24', '#FDE047', '#FB7185', '#4F46E5'],
    shapes: ['trophy', 'star', 'ribbon'],
    count: 64,
    dualCannons: false,
  },
  grand_milestone: {
    colors: ['#F59E0B', '#EC4899', '#6366F1', '#10B981', '#0EA5E9', '#FBBF24'],
    shapes: ['note', 'beamedNote', 'star', 'trophy', 'ribbon'],
    count: 110,
    dualCannons: true,
  },
};

function drawStar(ctx: CanvasRenderingContext2D, r: number): void {
  ctx.beginPath();
  for (let i = 0; i < 5; i++) {
    const outerAngle = (i * 2 * Math.PI) / 5 - Math.PI / 2;
    const innerAngle = outerAngle + Math.PI / 5;
    const ox = Math.cos(outerAngle) * r;
    const oy = Math.sin(outerAngle) * r;
    const ix = Math.cos(innerAngle) * (r * 0.45);
    const iy = Math.sin(innerAngle) * (r * 0.45);
    if (i === 0) ctx.moveTo(ox, oy);
    else ctx.lineTo(ox, oy);
    ctx.lineTo(ix, iy);
  }
  ctx.closePath();
  ctx.fill();
}

function drawNote(ctx: CanvasRenderingContext2D, r: number, beamed: boolean): void {
  if (beamed) {
    ctx.beginPath();
    ctx.ellipse(-r * 0.45, r * 0.45, r * 0.34, r * 0.25, -0.35, 0, Math.PI * 2);
    ctx.ellipse(r * 0.45, r * 0.3, r * 0.34, r * 0.25, -0.35, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillRect(-r * 0.2, -r * 0.75, r * 0.16, r * 1.18);
    ctx.fillRect(r * 0.62, -r * 0.9, r * 0.16, r * 1.18);
    ctx.beginPath();
    ctx.moveTo(-r * 0.2, -r * 0.75);
    ctx.lineTo(r * 0.78, -r * 0.95);
    ctx.lineTo(r * 0.78, -r * 0.65);
    ctx.lineTo(-r * 0.2, -r * 0.45);
    ctx.closePath();
    ctx.fill();
  } else {
    ctx.beginPath();
    ctx.ellipse(-r * 0.15, r * 0.45, r * 0.38, r * 0.28, -0.35, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillRect(r * 0.1, -r * 0.8, r * 0.18, r * 1.25);
    ctx.beginPath();
    ctx.moveTo(r * 0.1, -r * 0.8);
    ctx.quadraticCurveTo(r * 0.75, -r * 0.55, r * 0.5, -r * 0.1);
    ctx.quadraticCurveTo(r * 0.45, -r * 0.4, r * 0.28, -r * 0.5);
    ctx.closePath();
    ctx.fill();
  }
}

export const ThemedConfetti: React.FC<ThemedConfettiProps> = ({ theme, burstKey }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (!theme || burstKey === 0) return;
    if (
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ) {
      return;
    }

    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const width = window.innerWidth;
    const height = window.innerHeight;
    canvas.width = Math.floor(width * dpr);
    canvas.height = Math.floor(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const cfg = THEME_CONFIG[theme];
    const particles: Particle[] = [];

    for (let i = 0; i < cfg.count; i++) {
      const fromLeft = cfg.dualCannons && i % 3 === 0;
      const fromRight = cfg.dualCannons && i % 3 === 1;

      const x = fromLeft
        ? width * 0.08
        : fromRight
        ? width * 0.92
        : width * (0.18 + Math.random() * 0.64);
      const y = fromLeft || fromRight ? height * 0.62 : height * (0.08 + Math.random() * 0.15);

      const vx = fromLeft
        ? 3 + Math.random() * 7
        : fromRight
        ? -(3 + Math.random() * 7)
        : (Math.random() - 0.5) * 9;
      const vy = fromLeft || fromRight ? -(7 + Math.random() * 6) : -(2 + Math.random() * 6);

      particles.push({
        x,
        y,
        vx,
        vy,
        size: 6 + Math.random() * 6,
        rotation: Math.random() * Math.PI * 2,
        vr: (Math.random() - 0.5) * 0.18,
        color: cfg.colors[i % cfg.colors.length],
        shape: cfg.shapes[i % cfg.shapes.length],
        alpha: 1,
        gravity: 0.21 + Math.random() * 0.08,
      });
    }

    let frameId = 0;
    const startedAt = performance.now();
    const durationMs = cfg.dualCannons ? 2600 : 1950;

    const render = (now: number) => {
      const elapsed = now - startedAt;
      ctx.clearRect(0, 0, width, height);

      const fadeProgress = Math.max(0, (elapsed - durationMs * 0.55) / (durationMs * 0.45));

      for (const p of particles) {
        p.x += p.vx;
        p.y += p.vy;
        p.vy += p.gravity;
        p.vx *= 0.985;
        p.rotation += p.vr;
        p.alpha = Math.max(0, 1 - fadeProgress);

        if (p.alpha <= 0.01) continue;

        ctx.save();
        ctx.globalAlpha = p.alpha;
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rotation);
        ctx.fillStyle = p.color;

        if (p.shape === 'star') {
          drawStar(ctx, p.size);
        } else if (p.shape === 'circle') {
          ctx.beginPath();
          ctx.arc(0, 0, p.size * 0.55, 0, Math.PI * 2);
          ctx.fill();
        } else if (p.shape === 'leaf') {
          ctx.beginPath();
          ctx.ellipse(0, 0, p.size * 0.85, p.size * 0.42, 0, 0, Math.PI * 2);
          ctx.fill();
        } else if (p.shape === 'diamond') {
          ctx.beginPath();
          ctx.moveTo(0, -p.size * 0.8);
          ctx.lineTo(p.size * 0.55, 0);
          ctx.lineTo(0, p.size * 0.8);
          ctx.lineTo(-p.size * 0.55, 0);
          ctx.closePath();
          ctx.fill();
        } else if (p.shape === 'note') {
          drawNote(ctx, p.size, false);
        } else if (p.shape === 'beamedNote') {
          drawNote(ctx, p.size, true);
        } else if (p.shape === 'trophy') {
          drawStar(ctx, p.size * 0.9);
        } else {
          ctx.fillRect(-p.size * 0.7, -p.size * 0.28, p.size * 1.4, p.size * 0.56);
        }
        ctx.restore();
      }

      if (elapsed < durationMs) {
        frameId = requestAnimationFrame(render);
      } else {
        ctx.clearRect(0, 0, width, height);
      }
    };

    frameId = requestAnimationFrame(render);
    return () => {
      cancelAnimationFrame(frameId);
      ctx.clearRect(0, 0, width, height);
    };
  }, [theme, burstKey]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="fixed inset-0 w-full h-full pointer-events-none z-[80]"
    />
  );
};
