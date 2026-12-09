import React, { useEffect, useRef } from 'react';

export type ConfettiTheme =
  | 'team_stars'
  | 'story_forest'
  | 'music_notes'
  | 'word_sparkles'
  | 'golden_trophy'
  | 'grand_milestone';

export interface ConfettiContext {
  character?: string;
  setting?: string;
  feeling?: string;
  instruments?: string[];
  genre?: string;
  groupSize?: number;
}

interface ThemedConfettiProps {
  theme: ConfettiTheme | null;
  burstKey: number;
  context?: ConfettiContext;
}

type ShapeKind =
  | 'star'
  | 'circle'
  | 'leaf'
  | 'diamond'
  | 'note'
  | 'beamedNote'
  | 'ribbon'
  | 'trophy'
  | 'teamBadge'
  | 'donkey'
  | 'dog'
  | 'cat'
  | 'rooster'
  | 'robber'
  | 'farmer'
  | 'crownOwner'
  | 'guitar'
  | 'drum'
  | 'piano'
  | 'trumpet'
  | 'violin'
  | 'tambourine'
  | 'microphone'
  | 'speechBubble'
  | 'vinyl';

type ChoreographyMode = 'top_rain' | 'dual_side_cannons' | 'bottom_fountain' | 'twin_fireworks';

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  rotation: number;
  vr: number;
  color: string;
  label?: string;
  shape: ShapeKind;
  alpha: number;
  gravity: number;
  wobblePhase: number;
  wobbleSpeed: number;
}

const FEELING_PALETTES: Record<string, string[]> = {
  Happy: ['#F59E0B', '#10B981', '#EC4899', '#3B82F6', '#FBBF24'],
  Joyful: ['#EC4899', '#F59E0B', '#8B5CF6', '#10B981', '#F43F5E'],
  Brave: ['#D97706', '#2563EB', '#DC2626', '#F59E0B', '#059669'],
  Funny: ['#FB7185', '#FBBF24', '#06B6D4', '#8B5CF6', '#22C55E'],
  Magical: ['#8B5CF6', '#0EA5E9', '#EC4899', '#FBBF24', '#6366F1'],
  Scared: ['#6366F1', '#14B8A6', '#A855F7', '#F59E0B', '#475569'],
  Angry: ['#EF4444', '#F97316', '#F59E0B', '#7C3AED', '#DC2626'],
  Sad: ['#3B82F6', '#0EA5E9', '#6366F1', '#14B8A6', '#94A3B8'],
};

const INSTRUMENT_TO_SHAPE: Array<[RegExp, ShapeKind]> = [
  [/guitar|ukulele|bass/i, 'guitar'],
  [/drum/i, 'drum'],
  [/piano|synth/i, 'piano'],
  [/trumpet/i, 'trumpet'],
  [/violin/i, 'violin'],
  [/tambourine|xylophone|flute/i, 'tambourine'],
];

function characterValueToShape(character?: string): ShapeKind[] {
  const c = (character || '').toLowerCase();
  if (c === 'donkey') return ['donkey', 'donkey', 'dog', 'cat', 'rooster'];
  if (c === 'dog') return ['dog', 'dog', 'donkey', 'cat', 'rooster'];
  if (c === 'cat') return ['cat', 'cat', 'donkey', 'dog', 'rooster'];
  if (c === 'rooster') return ['rooster', 'rooster', 'donkey', 'dog', 'cat'];
  if (c === 'robber') return ['robber', 'robber', 'donkey', 'cat', 'rooster'];
  if (c === 'farmer') return ['farmer', 'farmer', 'donkey', 'dog', 'rooster'];
  if (c === 'master' || c === 'mistress') return ['crownOwner', 'crownOwner', 'donkey', 'dog', 'cat'];
  return ['donkey', 'dog', 'cat', 'rooster'];
}

function buildShapesAndColors(
  theme: ConfettiTheme,
  ctxData?: ConfettiContext
): { shapes: ShapeKind[]; colors: string[]; sizeBoost: number } {
  const moodColors = ctxData?.feeling ? FEELING_PALETTES[ctxData.feeling] : undefined;

  if (theme === 'team_stars') {
    return {
      colors: ['#4F46E5', '#F59E0B', '#EC4899', '#0EA5E9', '#10B981'],
      shapes: ['teamBadge', 'star', 'teamBadge', 'diamond', 'circle', 'star'],
      sizeBoost: 1.05,
    };
  }

  if (theme === 'story_forest') {
    const charMix = characterValueToShape(ctxData?.character);
    const settingShapes: ShapeKind[] = ctxData?.setting?.includes('Forest')
      ? ['leaf', 'star']
      : ctxData?.setting?.includes('Robbers')
      ? ['robber', 'star']
      : ctxData?.setting?.includes('Stage')
      ? ['star', 'beamedNote']
      : ['leaf', 'star'];

    return {
      colors: moodColors ?? ['#10B981', '#F59E0B', '#6366F1', '#EC4899', '#0EA5E9'],
      shapes: [...charMix, ...settingShapes, 'diamond'],
      sizeBoost: 1.25,
    };
  }

  if (theme === 'music_notes') {
    const pickedInstrumentShapes: ShapeKind[] = [];
    for (const inst of ctxData?.instruments ?? []) {
      const match = INSTRUMENT_TO_SHAPE.find(([rx]) => rx.test(inst));
      if (match) pickedInstrumentShapes.push(match[1]);
    }
    const baseInstruments: ShapeKind[] = ['guitar', 'drum', 'piano', 'trumpet', 'violin', 'tambourine'];
    const shapes: ShapeKind[] =
      pickedInstrumentShapes.length > 0
        ? [
            ...pickedInstrumentShapes,
            ...pickedInstrumentShapes,
            baseInstruments[0],
            baseInstruments[1],
            baseInstruments[2],
            'note',
            'beamedNote',
          ]
        : [...baseInstruments, 'note', 'beamedNote'];

    return {
      colors: moodColors ?? ['#7C3AED', '#EC4899', '#F59E0B', '#0EA5E9', '#10B981'],
      shapes,
      sizeBoost: 1.25,
    };
  }

  if (theme === 'word_sparkles') {
    return {
      colors: ['#0EA5E9', '#F43F5E', '#8B5CF6', '#F59E0B', '#10B981'],
      shapes: ['microphone', 'speechBubble', 'beamedNote', 'star', 'microphone', 'speechBubble', 'diamond'],
      sizeBoost: 1.2,
    };
  }

  if (theme === 'golden_trophy') {
    return {
      colors: ['#F59E0B', '#D97706', '#E11D48', '#4F46E5', '#10B981'],
      shapes: ['trophy', 'ribbon', 'vinyl', 'star', 'trophy', 'star'],
      sizeBoost: 1.25,
    };
  }

  // grand_milestone: full band mashup tied to chosen character + selected instruments + celebration icons
  const heroChars = characterValueToShape(ctxData?.character).slice(0, 2);
  const pickedInst: ShapeKind[] = [];
  for (const inst of ctxData?.instruments ?? []) {
    const match = INSTRUMENT_TO_SHAPE.find(([rx]) => rx.test(inst));
    if (match) pickedInst.push(match[1]);
  }
  const instPool: ShapeKind[] =
    pickedInst.length > 0 ? pickedInst : ['guitar', 'drum', 'piano', 'trumpet'];

  return {
    colors: moodColors ?? ['#F59E0B', '#EC4899', '#6366F1', '#10B981', '#0EA5E9', '#E11D48'],
    shapes: [
      ...heroChars,
      ...instPool,
      'trophy',
      'vinyl',
      'beamedNote',
      'note',
      'star',
      'ribbon',
    ],
    sizeBoost: 1.28,
  };
}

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
  ctx.lineWidth = 1;
  ctx.strokeStyle = 'rgba(15, 23, 42, 0.25)';
  ctx.stroke();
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

function drawTeamBadge(ctx: CanvasRenderingContext2D, r: number, color: string, label: string): void {
  const s = r * 1.05;
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(0, 0, s, 0, Math.PI * 2);
  ctx.fill();
  ctx.lineWidth = 1.6;
  ctx.strokeStyle = '#FFFFFF';
  ctx.stroke();

  ctx.fillStyle = '#FFFFFF';
  ctx.font = `800 ${Math.max(9, Math.round(s * 1.1))}px sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label || 'A', 0, 1);
}

function drawDonkey(ctx: CanvasRenderingContext2D, r: number): void {
  // Long upright ears
  ctx.fillStyle = '#64748B';
  ctx.beginPath();
  ctx.ellipse(-r * 0.42, -r * 0.85, r * 0.2, r * 0.55, -0.22, 0, Math.PI * 2);
  ctx.ellipse(r * 0.42, -r * 0.85, r * 0.2, r * 0.55, 0.22, 0, Math.PI * 2);
  ctx.fill();
  // Head
  ctx.fillStyle = '#94A3B8';
  ctx.beginPath();
  ctx.arc(0, -r * 0.1, r * 0.62, 0, Math.PI * 2);
  ctx.fill();
  // Pale snout
  ctx.fillStyle = '#E2E8F0';
  ctx.beginPath();
  ctx.ellipse(0, r * 0.36, r * 0.44, r * 0.3, 0, 0, Math.PI * 2);
  ctx.fill();
  // Eyes
  ctx.fillStyle = '#0F172A';
  ctx.beginPath();
  ctx.arc(-r * 0.22, -r * 0.15, r * 0.08, 0, Math.PI * 2);
  ctx.arc(r * 0.22, -r * 0.15, r * 0.08, 0, Math.PI * 2);
  ctx.fill();
}

function drawDog(ctx: CanvasRenderingContext2D, r: number): void {
  // Floppy ears
  ctx.fillStyle = '#78350F';
  ctx.beginPath();
  ctx.ellipse(-r * 0.62, r * 0.05, r * 0.24, r * 0.52, 0.25, 0, Math.PI * 2);
  ctx.ellipse(r * 0.62, r * 0.05, r * 0.24, r * 0.52, -0.25, 0, Math.PI * 2);
  ctx.fill();
  // Head
  ctx.fillStyle = '#D97706';
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.64, 0, Math.PI * 2);
  ctx.fill();
  // Muzzle + collar accent
  ctx.fillStyle = '#FEF3C7';
  ctx.beginPath();
  ctx.ellipse(0, r * 0.24, r * 0.38, r * 0.25, 0, 0, Math.PI * 2);
  ctx.fill();
  // Eyes & nose
  ctx.fillStyle = '#0F172A';
  ctx.beginPath();
  ctx.arc(-r * 0.22, -r * 0.15, r * 0.08, 0, Math.PI * 2);
  ctx.arc(r * 0.22, -r * 0.15, r * 0.08, 0, Math.PI * 2);
  ctx.ellipse(0, r * 0.14, r * 0.14, r * 0.09, 0, 0, Math.PI * 2);
  ctx.fill();
}

function drawCat(ctx: CanvasRenderingContext2D, r: number): void {
  // Pointy ears
  ctx.fillStyle = '#312E81';
  ctx.beginPath();
  ctx.moveTo(-r * 0.62, -r * 0.1);
  ctx.lineTo(-r * 0.65, -r * 0.92);
  ctx.lineTo(-r * 0.1, -r * 0.45);
  ctx.closePath();
  ctx.moveTo(r * 0.62, -r * 0.1);
  ctx.lineTo(r * 0.65, -r * 0.92);
  ctx.lineTo(r * 0.1, -r * 0.45);
  ctx.closePath();
  ctx.fill();
  // Head
  ctx.fillStyle = '#4F46E5';
  ctx.beginPath();
  ctx.arc(0, r * 0.04, r * 0.62, 0, Math.PI * 2);
  ctx.fill();
  // Bright green eyes & pink nose
  ctx.fillStyle = '#A3E635';
  ctx.beginPath();
  ctx.arc(-r * 0.22, -r * 0.05, r * 0.1, 0, Math.PI * 2);
  ctx.arc(r * 0.22, -r * 0.05, r * 0.1, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#FDA4AF';
  ctx.beginPath();
  ctx.arc(0, r * 0.16, r * 0.09, 0, Math.PI * 2);
  ctx.fill();
  // Whiskers
  ctx.strokeStyle = '#E0E7FF';
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.moveTo(-r * 0.78, r * 0.08);
  ctx.lineTo(-r * 0.28, r * 0.14);
  ctx.moveTo(r * 0.78, r * 0.08);
  ctx.lineTo(r * 0.28, r * 0.14);
  ctx.stroke();
}

function drawRooster(ctx: CanvasRenderingContext2D, r: number): void {
  // Red comb
  ctx.fillStyle = '#EF4444';
  ctx.beginPath();
  ctx.arc(-r * 0.16, -r * 0.78, r * 0.22, 0, Math.PI * 2);
  ctx.arc(r * 0.08, -r * 0.85, r * 0.24, 0, Math.PI * 2);
  ctx.arc(r * 0.3, -r * 0.72, r * 0.18, 0, Math.PI * 2);
  ctx.fill();
  // Head
  ctx.fillStyle = '#FFFBEB';
  ctx.beginPath();
  ctx.arc(0, -r * 0.08, r * 0.58, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#D97706';
  ctx.lineWidth = 1.2;
  ctx.stroke();
  // Orange beak
  ctx.fillStyle = '#F59E0B';
  ctx.beginPath();
  ctx.moveTo(r * 0.35, -r * 0.1);
  ctx.lineTo(r * 0.92, r * 0.04);
  ctx.lineTo(r * 0.35, r * 0.2);
  ctx.closePath();
  ctx.fill();
  // Eye
  ctx.fillStyle = '#0F172A';
  ctx.beginPath();
  ctx.arc(r * 0.14, -r * 0.16, r * 0.09, 0, Math.PI * 2);
  ctx.fill();
}

function drawRobber(ctx: CanvasRenderingContext2D, r: number): void {
  // Hat brim + dome
  ctx.fillStyle = '#1E293B';
  ctx.fillRect(-r * 0.72, -r * 0.55, r * 1.44, r * 0.18);
  ctx.beginPath();
  ctx.arc(0, -r * 0.55, r * 0.45, Math.PI, 0);
  ctx.fill();
  // Face
  ctx.fillStyle = '#FDE68A';
  ctx.beginPath();
  ctx.arc(0, r * 0.08, r * 0.54, 0, Math.PI * 2);
  ctx.fill();
  // Bandit mask
  ctx.fillStyle = '#0F172A';
  ctx.fillRect(-r * 0.45, -r * 0.14, r * 0.9, r * 0.26);
  ctx.fillStyle = '#FFFFFF';
  ctx.beginPath();
  ctx.arc(-r * 0.18, 0, r * 0.07, 0, Math.PI * 2);
  ctx.arc(r * 0.18, 0, r * 0.07, 0, Math.PI * 2);
  ctx.fill();
}

function drawFarmer(ctx: CanvasRenderingContext2D, r: number): void {
  // Straw hat
  ctx.fillStyle = '#FACC15';
  ctx.beginPath();
  ctx.ellipse(0, -r * 0.4, r * 0.85, r * 0.22, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillRect(-r * 0.42, -r * 0.82, r * 0.84, r * 0.42);
  // Face
  ctx.fillStyle = '#FDBA74';
  ctx.beginPath();
  ctx.arc(0, r * 0.12, r * 0.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#0F172A';
  ctx.beginPath();
  ctx.arc(-r * 0.18, r * 0.06, r * 0.07, 0, Math.PI * 2);
  ctx.arc(r * 0.18, r * 0.06, r * 0.07, 0, Math.PI * 2);
  ctx.fill();
}

function drawGuitar(ctx: CanvasRenderingContext2D, r: number, color: string): void {
  // Neck
  ctx.fillStyle = '#78350F';
  ctx.fillRect(-r * 0.1, -r * 1.15, r * 0.2, r * 0.95);
  // Headstock
  ctx.fillRect(-r * 0.18, -r * 1.25, r * 0.36, r * 0.16);
  // Acoustic/Electric figure-8 body
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(0, r * 0.12, r * 0.45, 0, Math.PI * 2);
  ctx.arc(0, r * 0.62, r * 0.58, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(15, 23, 42, 0.3)';
  ctx.lineWidth = 1.1;
  ctx.stroke();
  // Soundhole
  ctx.fillStyle = '#1E293B';
  ctx.beginPath();
  ctx.arc(0, r * 0.28, r * 0.18, 0, Math.PI * 2);
  ctx.fill();
}

function drawDrum(ctx: CanvasRenderingContext2D, r: number, color: string): void {
  // Drumsticks
  ctx.strokeStyle = '#B45309';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(-r * 0.75, -r * 0.85);
  ctx.lineTo(r * 0.15, -r * 0.18);
  ctx.moveTo(r * 0.75, -r * 0.85);
  ctx.lineTo(-r * 0.15, -r * 0.18);
  ctx.stroke();
  // Drum body
  ctx.fillStyle = color;
  ctx.fillRect(-r * 0.65, -r * 0.12, r * 1.3, r * 0.78);
  // Drum top oval
  ctx.fillStyle = '#FEF3C7';
  ctx.beginPath();
  ctx.ellipse(0, -r * 0.12, r * 0.65, r * 0.24, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#F59E0B';
  ctx.lineWidth = 1.4;
  ctx.stroke();
}

function drawPiano(ctx: CanvasRenderingContext2D, r: number): void {
  // Mini keyboard frame
  ctx.fillStyle = '#1E293B';
  ctx.fillRect(-r * 0.9, -r * 0.55, r * 1.8, r * 1.1);
  // White keys
  ctx.fillStyle = '#FFFFFF';
  const keyW = (r * 1.64) / 4;
  for (let i = 0; i < 4; i++) {
    ctx.fillRect(-r * 0.82 + i * keyW + 0.8, -r * 0.44, keyW - 1.6, r * 0.88);
  }
  // Black keys
  ctx.fillStyle = '#0F172A';
  for (let i = 0; i < 3; i++) {
    ctx.fillRect(-r * 0.82 + (i + 0.72) * keyW, -r * 0.44, keyW * 0.52, r * 0.52);
  }
}

function drawTrumpet(ctx: CanvasRenderingContext2D, r: number): void {
  ctx.fillStyle = '#F59E0B';
  // Tube
  ctx.fillRect(-r * 0.85, -r * 0.12, r * 1.25, r * 0.24);
  // Bell
  ctx.beginPath();
  ctx.moveTo(r * 0.3, -r * 0.12);
  ctx.lineTo(r * 0.95, -r * 0.5);
  ctx.lineTo(r * 0.95, r * 0.5);
  ctx.lineTo(r * 0.3, r * 0.12);
  ctx.closePath();
  ctx.fill();
  // Valves
  ctx.fillStyle = '#FDE047';
  ctx.fillRect(-r * 0.25, -r * 0.38, r * 0.45, r * 0.24);
}

function drawViolin(ctx: CanvasRenderingContext2D, r: number): void {
  ctx.fillStyle = '#B45309';
  ctx.fillRect(-r * 0.08, -r * 1.1, r * 0.16, r * 0.9);
  ctx.beginPath();
  ctx.arc(0, r * 0.1, r * 0.42, 0, Math.PI * 2);
  ctx.arc(0, r * 0.56, r * 0.52, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#451A03';
  ctx.fillRect(-r * 0.16, r * 0.45, r * 0.32, r * 0.12);
}

function drawTambourine(ctx: CanvasRenderingContext2D, r: number, color: string): void {
  ctx.strokeStyle = color;
  ctx.lineWidth = Math.max(2.5, r * 0.28);
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.68, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#FACC15';
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI * 2) / 6;
    ctx.beginPath();
    ctx.arc(Math.cos(a) * r * 0.68, Math.sin(a) * r * 0.68, r * 0.15, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawMicrophone(ctx: CanvasRenderingContext2D, r: number, color: string): void {
  ctx.fillStyle = '#334155';
  ctx.fillRect(-r * 0.12, 0, r * 0.24, r * 0.92);
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(0, -r * 0.28, r * 0.42, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#FFFFFF';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(-r * 0.4, -r * 0.28);
  ctx.lineTo(r * 0.4, -r * 0.28);
  ctx.stroke();
}

function drawSpeechBubble(ctx: CanvasRenderingContext2D, r: number, color: string): void {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.ellipse(0, -r * 0.1, r * 0.78, r * 0.56, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(-r * 0.25, r * 0.32);
  ctx.lineTo(-r * 0.55, r * 0.75);
  ctx.lineTo(r * 0.05, r * 0.4);
  ctx.closePath();
  ctx.fill();
  // Cute mini note or dots inside
  ctx.fillStyle = '#FFFFFF';
  ctx.beginPath();
  ctx.arc(-r * 0.26, -r * 0.1, r * 0.1, 0, Math.PI * 2);
  ctx.arc(0, -r * 0.1, r * 0.1, 0, Math.PI * 2);
  ctx.arc(r * 0.26, -r * 0.1, r * 0.1, 0, Math.PI * 2);
  ctx.fill();
}

function drawTrophy(ctx: CanvasRenderingContext2D, r: number): void {
  // Cup handles
  ctx.strokeStyle = '#D97706';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.arc(-r * 0.56, -r * 0.35, r * 0.26, Math.PI * 0.5, Math.PI * 1.5);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(r * 0.56, -r * 0.35, r * 0.26, -Math.PI * 0.5, Math.PI * 0.5);
  ctx.stroke();
  // Cup bowl
  ctx.fillStyle = '#F59E0B';
  ctx.beginPath();
  ctx.moveTo(-r * 0.58, -r * 0.72);
  ctx.lineTo(r * 0.58, -r * 0.72);
  ctx.quadraticCurveTo(r * 0.5, r * 0.22, 0, r * 0.28);
  ctx.quadraticCurveTo(-r * 0.5, r * 0.22, -r * 0.58, -r * 0.72);
  ctx.closePath();
  ctx.fill();
  // Stem & base
  ctx.fillStyle = '#B45309';
  ctx.fillRect(-r * 0.14, r * 0.26, r * 0.28, r * 0.38);
  ctx.fillRect(-r * 0.45, r * 0.62, r * 0.9, r * 0.24);
}

function drawVinyl(ctx: CanvasRenderingContext2D, r: number, color: string): void {
  ctx.fillStyle = '#1E293B';
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.82, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#475569';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.56, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.32, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#FFFFFF';
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.1, 0, Math.PI * 2);
  ctx.fill();
}

export const ThemedConfetti: React.FC<ThemedConfettiProps> = ({ theme, burstKey, context }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const contextRef = useRef<ConfettiContext | undefined>(context);
  contextRef.current = context;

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

    const liveContext = contextRef.current;
    const { shapes, colors, sizeBoost } = buildShapesAndColors(theme, liveContext);

    // Vary launch choreography on each burst so confetti feels fresh every time!
    const choreographies: ChoreographyMode[] = [
      'dual_side_cannons',
      'top_rain',
      'bottom_fountain',
      'twin_fireworks',
    ];
    const choreography: ChoreographyMode =
      theme === 'grand_milestone'
        ? burstKey % 2 === 0
          ? 'dual_side_cannons'
          : 'twin_fireworks'
        : choreographies[(burstKey + Math.floor(Math.random() * choreographies.length)) % choreographies.length];

    const count = theme === 'grand_milestone' ? 96 : 64;
    const teamSize = Math.min(6, Math.max(1, liveContext?.groupSize || 4));
    const teamLetters = ['A', 'B', 'C', 'D', 'E', 'F'].slice(0, teamSize);

    const particles: Particle[] = [];
    for (let i = 0; i < count; i++) {
      let x = width * 0.5;
      let y = height * 0.25;
      let vx = 0;
      let vy = 0;

      if (choreography === 'dual_side_cannons') {
        const fromLeft = i % 2 === 0;
        x = fromLeft ? width * 0.06 : width * 0.94;
        y = height * (0.45 + Math.random() * 0.22);
        vx = (fromLeft ? 1 : -1) * (4.5 + Math.random() * 8.5);
        vy = -(7.5 + Math.random() * 7);
      } else if (choreography === 'bottom_fountain') {
        x = width * (0.35 + Math.random() * 0.3);
        y = height * 0.88;
        vx = (Math.random() - 0.5) * 12;
        vy = -(10.5 + Math.random() * 6.5);
      } else if (choreography === 'twin_fireworks') {
        const leftPop = i % 2 === 0;
        const cx = width * (leftPop ? 0.28 : 0.72);
        const cy = height * (0.28 + (i % 3) * 0.05);
        const angle = (Math.PI * 2 * i) / (count / 2) + (Math.random() - 0.5) * 0.4;
        const speed = 3 + Math.random() * 6.5;
        x = cx;
        y = cy;
        vx = Math.cos(angle) * speed;
        vy = Math.sin(angle) * speed - 2;
      } else {
        // top_rain
        x = width * (0.08 + Math.random() * 0.84);
        y = height * (0.02 + Math.random() * 0.14);
        vx = (Math.random() - 0.5) * 6;
        vy = -(1.5 + Math.random() * 4.5);
      }

      const shape = shapes[i % shapes.length];
      particles.push({
        x,
        y,
        vx,
        vy,
        size: (7.5 + Math.random() * 5.5) * sizeBoost,
        rotation: (Math.random() - 0.5) * 0.7,
        vr: (Math.random() - 0.5) * 0.11,
        color: colors[i % colors.length],
        label: shape === 'teamBadge' ? teamLetters[i % teamLetters.length] : undefined,
        shape,
        alpha: 1,
        gravity: choreography === 'bottom_fountain' ? 0.24 + Math.random() * 0.06 : 0.19 + Math.random() * 0.07,
        wobblePhase: Math.random() * Math.PI * 2,
        wobbleSpeed: 0.04 + Math.random() * 0.06,
      });
    }

    let frameId = 0;
    const startedAt = performance.now();
    const durationMs = theme === 'grand_milestone' ? 2800 : 2200;

    const render = (now: number) => {
      const elapsed = now - startedAt;
      ctx.clearRect(0, 0, width, height);

      const fadeProgress = Math.max(0, (elapsed - durationMs * 0.58) / (durationMs * 0.42));

      for (const p of particles) {
        p.wobblePhase += p.wobbleSpeed;
        p.x += p.vx + Math.sin(p.wobblePhase) * 0.45;
        p.y += p.vy;
        p.vy += p.gravity;
        p.vx *= 0.986;
        p.rotation += p.vr;
        p.alpha = Math.max(0, 1 - fadeProgress);

        if (p.alpha <= 0.01) continue;

        ctx.save();
        ctx.globalAlpha = p.alpha;
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rotation);
        ctx.fillStyle = p.color;

        switch (p.shape) {
          case 'star':
            drawStar(ctx, p.size);
            break;
          case 'circle':
            ctx.beginPath();
            ctx.arc(0, 0, p.size * 0.55, 0, Math.PI * 2);
            ctx.fill();
            break;
          case 'leaf':
            ctx.beginPath();
            ctx.ellipse(0, 0, p.size * 0.85, p.size * 0.42, 0, 0, Math.PI * 2);
            ctx.fill();
            break;
          case 'diamond':
            ctx.beginPath();
            ctx.moveTo(0, -p.size * 0.8);
            ctx.lineTo(p.size * 0.55, 0);
            ctx.lineTo(0, p.size * 0.8);
            ctx.lineTo(-p.size * 0.55, 0);
            ctx.closePath();
            ctx.fill();
            break;
          case 'note':
            drawNote(ctx, p.size, false);
            break;
          case 'beamedNote':
            drawNote(ctx, p.size, true);
            break;
          case 'teamBadge':
            drawTeamBadge(ctx, p.size, p.color, p.label || 'A');
            break;
          case 'donkey':
            drawDonkey(ctx, p.size);
            break;
          case 'dog':
            drawDog(ctx, p.size);
            break;
          case 'cat':
            drawCat(ctx, p.size);
            break;
          case 'rooster':
            drawRooster(ctx, p.size);
            break;
          case 'robber':
            drawRobber(ctx, p.size);
            break;
          case 'farmer':
            drawFarmer(ctx, p.size);
            break;
          case 'crownOwner':
            drawTrophy(ctx, p.size);
            break;
          case 'guitar':
            drawGuitar(ctx, p.size, p.color);
            break;
          case 'drum':
            drawDrum(ctx, p.size, p.color);
            break;
          case 'piano':
            drawPiano(ctx, p.size);
            break;
          case 'trumpet':
            drawTrumpet(ctx, p.size);
            break;
          case 'violin':
            drawViolin(ctx, p.size);
            break;
          case 'tambourine':
            drawTambourine(ctx, p.size, p.color);
            break;
          case 'microphone':
            drawMicrophone(ctx, p.size, p.color);
            break;
          case 'speechBubble':
            drawSpeechBubble(ctx, p.size, p.color);
            break;
          case 'trophy':
            drawTrophy(ctx, p.size);
            break;
          case 'vinyl':
            drawVinyl(ctx, p.size, p.color);
            break;
          default:
            ctx.fillRect(-p.size * 0.7, -p.size * 0.28, p.size * 1.4, p.size * 0.56);
            break;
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
