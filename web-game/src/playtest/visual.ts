/**
 * Fictional coastal arcade scene. No assets are downloaded or decoded at runtime.
 * All layout coordinates are in canvas CSS pixels, regardless of backing-store DPR.
 */

type SceneTarget = { id: number; x: number; y: number; r: number; kind: string; life?: number; maxLife?: number; hp?: number; maxHp?: number };
type ScenePoint = { x: number; y: number };
type ScenePulse = ScenePoint & { age: number; hit: boolean };

const TAU = Math.PI * 2;
const HORIZON = 0.58;
const PALETTES = {
  orb: { edge: '#75eeed', light: '#dbffff', halo: 'rgba(61,230,245,.26)' },
  swift: { edge: '#ffd67b', light: '#fff3c9', halo: 'rgba(255,178,70,.26)' },
  heavy: { edge: '#e0a0fb', light: '#f8dfff', halo: 'rgba(194,111,255,.26)' },
} as const;

// Fixed scenery marks. Only their opacity/position breathes between frames.
const STARS = Array.from({ length: 27 }, (_, i) => ({
  x: ((i * 89 + 13) % 251) / 251,
  y: ((i * 43 + 7) % 139) / 380,
  a: 0.12 + (i % 5) * 0.065,
}));
const SWELLS = Array.from({ length: 39 }, (_, i) => ({
  x: ((i * 71 + 17) % 199) / 199,
  y: ((i * 59 + 13) % 251) / 251,
  width: 0.01 + ((i * 11) % 19) / 480,
  phase: i * 1.9,
}));
const RIDGES: readonly { crest: readonly number[]; color: string; depth: number }[] = [
  { crest: [0.06, 0.08, 0.12, 0.11, 0.16, 0.1, 0.08, 0.055, 0.045, 0.02, 0.01, 0.018, 0.02, 0.02, 0.04, 0.045, 0.065, 0.07, 0.095, 0.123, 0.1, 0.087], color: '#44505d', depth: 0.018 },
  { crest: [0.145, 0.12, 0.14, 0.08, 0.072, 0.032, 0.03, 0.012, 0.005, 0, 0, 0, 0, 0, 0.005, 0.014, 0.026, 0.041, 0.055, 0.076, 0.102, 0.095], color: '#2a3b4b', depth: 0.027 },
];

function disc(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, color: string): void {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
  ctx.fillStyle = color;
  ctx.fill();
}

function band(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  wide: number,
  tall: number,
  color: string,
): void {
  if (wide <= 0 || tall <= 0) return;
  ctx.beginPath();
  ctx.ellipse(x, y, wide, tall, 0, 0, TAU);
  ctx.fillStyle = color;
  ctx.fill();
}

function drawLandscape(ctx: CanvasRenderingContext2D, w: number, h: number, t: number): void {
  const horizon = h * HORIZON;
  const sky = ctx.createLinearGradient(0, 0, 0, horizon);
  sky.addColorStop(0, '#081627');
  sky.addColorStop(0.46, '#28405c');
  sky.addColorStop(0.79, '#8a6c72');
  sky.addColorStop(1, '#dfb899');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, horizon + 2);
  const sunX = w * 0.69;
  const sunY = h * 0.48;
  const glow = ctx.createRadialGradient(sunX, sunY, h * 0.006, sunX, sunY, h * 0.32);
  glow.addColorStop(0, 'rgba(255,205,148,.77)');
  glow.addColorStop(1, 'rgba(255,179,158,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, w, horizon + 1);
  disc(ctx, sunX, sunY, h * 0.049, '#f3cfa7');

  for (const star of STARS) {
    ctx.globalAlpha = star.a;
    ctx.fillStyle = '#d7ebf7';
    ctx.fillRect(star.x * w, star.y * h, 1, 1);
  }
  ctx.globalAlpha = 1;
  for (let i = 0; i < 8; i++) {
    const x = w * ((i * 0.173 + t * (0.0008 + (i % 2) * 0.0005)) % 1.25 - 0.12);
    const y = h * (0.21 + (i * 0.067) % 0.32);
    band(ctx, x, y, w * (0.08 + (i % 3) * 0.045), h * (0.002 + (i % 4) * 0.0025), 'rgba(34,43,63,.18)');
    band(ctx, x + w * 0.03, y + h * 0.008, w * (0.055 + (i % 4) * 0.019), h * 0.0018, 'rgba(247,173,151,.16)');
  }
  for (const ridge of RIDGES) {
    ctx.fillStyle = ridge.color;
    ctx.beginPath();
    ctx.moveTo(0, horizon + h * ridge.depth);
    for (let i = 0; i < ridge.crest.length; i++) {
      ctx.lineTo(i * w / (ridge.crest.length - 1), horizon - (ridge.crest[i] ?? 0) * h);
    }
    ctx.lineTo(w, horizon + h * ridge.depth);
    ctx.closePath();
    ctx.fill();
  }

  const water = ctx.createLinearGradient(0, horizon, 0, h);
  water.addColorStop(0, '#536671');
  water.addColorStop(0.33, '#273f55');
  water.addColorStop(1, '#0b1c30');
  ctx.fillStyle = water;
  ctx.fillRect(0, horizon, w, h - horizon);
  ctx.fillStyle = 'rgba(212,171,144,.28)';
  ctx.fillRect(0, horizon + 1, w, Math.max(1, h * 0.003));
  for (let i = 0; i < SWELLS.length; i++) {
    const s = SWELLS[i];
    if (!s) continue;
    const y = horizon + Math.pow(s.y, 1.38) * (h - horizon);
    const x = ((s.x + t * (0.004 + s.y * 0.009)) % 1.1) * w - w * 0.05;
    const width = s.width * w * (0.5 + s.y * 1.4);
    const reflection = Math.abs(sunX - x) < w * (0.11 - s.y * 0.046);
    const alpha = (0.12 + Math.sin(t * 1.2 + s.phase) * 0.07) * (reflection ? 1.6 : 1);
    ctx.globalAlpha = alpha;
    ctx.fillStyle = reflection ? '#ffe2b0' : '#aac8d1';
    ctx.fillRect(x, y, width, Math.max(0.75, s.y * h * 0.0032));
  }
  ctx.globalAlpha = 1;
  // Foreground seawall, safety rail and two tiny amber signal lamps.
  ctx.beginPath();
  ctx.moveTo(0, h * 0.91);
  ctx.lineTo(w * 0.12, h * 0.92);
  ctx.lineTo(w * 0.22, h * 0.968);
  ctx.lineTo(w * 0.76, h * 0.968);
  ctx.lineTo(w * 0.89, h * 0.91);
  ctx.lineTo(w, h * 0.897);
  ctx.lineTo(w, h);
  ctx.lineTo(0, h);
  ctx.closePath();
  ctx.fillStyle = '#0b1424';
  ctx.fill();
  ctx.strokeStyle = '#395365';
  ctx.lineWidth = Math.max(1, h * 0.005);
  ctx.beginPath();
  ctx.moveTo(0, h * 0.91);
  ctx.lineTo(w * 0.12, h * 0.92);
  ctx.moveTo(w * 0.89, h * 0.91);
  ctx.lineTo(w, h * 0.897);
  ctx.stroke();
  for (const x of [w * 0.09, w * 0.94]) {
    ctx.fillStyle = '#202d3b';
    ctx.fillRect(x - 1.25, h * 0.87, 2.5, h * 0.061);
    disc(ctx, x, h * 0.87, Math.max(1.2, h * 0.005), '#ffd091');
  }
}

function drawTarget(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  t: number,
  target: SceneTarget,
): void {
  if (!Number.isFinite(target.x + target.y + target.r)) return;
  const d = Math.min(w, h);
  const x = target.x * w;
  const y = target.y * h;
  const r = Math.max(d * 0.014, target.r * d);
  const wobble = Math.sin(t * 2.7 + target.id * 0.81);
  const c = target.kind === 'swift' ? PALETTES.swift : target.kind === 'heavy' ? PALETTES.heavy : PALETTES.orb;
  disc(ctx, x, y, r * (1.45 + wobble * 0.07), c.halo);
  ctx.beginPath();
  ctx.arc(x, y, r * 0.92, 0, TAU);
  ctx.fillStyle = '#152535';
  ctx.strokeStyle = c.edge;
  ctx.lineWidth = Math.max(1.1, d * 0.0037);
  ctx.fill();
  ctx.stroke();
  const angle = (t * 1.25 + target.id * 0.4) % TAU;
  ctx.beginPath();
  ctx.arc(x, y, r * 1.14, angle, angle + Math.PI * 0.55);
  ctx.moveTo(x + Math.cos(angle + Math.PI) * r * 1.14, y + Math.sin(angle + Math.PI) * r * 1.14);
  ctx.arc(x, y, r * 1.14, angle + Math.PI, angle + Math.PI * 1.55);
  ctx.stroke();
  if (target.kind === 'heavy') {
    ctx.beginPath();
    ctx.arc(x, y, r * 0.72, 0, TAU);
    ctx.stroke();
  }
  if (target.kind === 'swift') {
    ctx.beginPath();
    ctx.moveTo(x - r * 0.49, y);
    ctx.lineTo(x, y - r * 0.49);
    ctx.lineTo(x + r * 0.49, y);
    ctx.lineTo(x, y + r * 0.49);
    ctx.closePath();
    ctx.stroke();
  }
  disc(ctx, x, y, r * (0.22 + wobble * 0.035), c.light);

  const { hp, maxHp, life, maxLife } = target;
  if (Number.isFinite(hp) && typeof hp === 'number' && typeof maxHp === 'number' && maxHp > 1 && maxHp <= 8) {
    for (let i = 0; i < maxHp; i++) {
      const dotX = x + (i - (maxHp - 1) / 2) * r * 0.42;
      disc(ctx, dotX, y + r * 1.65, Math.max(1, r * 0.085), i < hp ? c.edge : 'rgba(146,161,177,.53)');
    }
  }
  if (typeof life === 'number' && Number.isFinite(life) && typeof maxLife === 'number' && maxLife > 0 && life / maxLife < 0.38) {
    ctx.lineWidth = Math.max(1, d * 0.0025);
    ctx.strokeStyle = '#f5c18c';
    ctx.beginPath();
    ctx.arc(x, y, r * 1.38, -Math.PI * 0.5, -Math.PI * 0.5 + TAU * Math.max(0, life / maxLife));
    ctx.stroke();
  }
}

function drawImpulse(
  ctx: CanvasRenderingContext2D, w: number, h: number, pulse: ScenePulse,
): void {
  const { age, hit } = pulse;
  if (!Number.isFinite(pulse.x + pulse.y + age) || age < 0 || age >= 0.38) return;
  const x = pulse.x * w;
  const y = pulse.y * h;
  const d = Math.min(w, h);
  const f = age / 0.38;
  ctx.globalAlpha = (1 - f) * (hit ? 0.88 : 0.5);
  ctx.lineWidth = Math.max(1, d * (1 - f) * 0.008);
  ctx.strokeStyle = hit ? '#b7ffff' : '#a5b5c1';
  ctx.beginPath();
  ctx.arc(x, y, d * (0.015 + (hit ? 0.13 : 0.065) * f), 0, TAU);
  ctx.stroke();
  if (hit) {
    for (let i = 0; i < 8; i++) {
      const a = i * TAU / 8 + 0.15;
      const p = d * (0.02 + f * (0.07 + i % 3 * 0.014));
      disc(ctx, x + Math.cos(a) * p, y + Math.sin(a) * p, Math.max(0.6, 2 * (1 - f)), i % 3 === 0 ? '#ffd38d' : '#d4ffff');
    }
  }
  ctx.globalAlpha = 1;
}

function drawAim(ctx: CanvasRenderingContext2D, w: number, h: number, aim: ScenePoint): void {
  if (!Number.isFinite(aim.x + aim.y)) return;
  const x = aim.x * w;
  const y = aim.y * h;
  const size = Math.max(5, Math.min(w, h) * 0.018);
  ctx.strokeStyle = 'rgba(228,248,246,.88)';
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  ctx.moveTo(x - size, y);
  ctx.lineTo(x - size * 0.47, y);
  ctx.moveTo(x + size, y);
  ctx.lineTo(x + size * 0.47, y);
  ctx.moveTo(x, y - size);
  ctx.lineTo(x, y - size * 0.47);
  ctx.moveTo(x, y + size);
  ctx.lineTo(x, y + size * 0.47);
  ctx.stroke();
  disc(ctx, x, y, 1.1, '#f4fffe');
}

export function drawScene(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  time: number,
  targets: readonly SceneTarget[],
  pulse?: ScenePulse,
  aim?: ScenePoint,
): void {
  if (!Number.isFinite(w + h) || w <= 0 || h <= 0) return;
  const t = Number.isFinite(time) ? Math.max(0, time) : 0;
  ctx.save();
  drawLandscape(ctx, w, h, t);
  for (const target of targets) drawTarget(ctx, w, h, t, target);
  if (pulse) drawImpulse(ctx, w, h, pulse);
  if (aim) drawAim(ctx, w, h, aim);
  ctx.restore();
}
