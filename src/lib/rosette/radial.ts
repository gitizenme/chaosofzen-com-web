// Copied from planetary-rosettes b57fc13. Checked by positions.test.ts.
import { LOOP_BARS, type BodyId } from './elements';
import { helio, moonAngle, view, type Vec2 } from './orbit';

// Directions are true. Distances are compressed, by the functions here.
// All pixels are those of a frame 1080 high.

/** The Sun's view: px = `px` * ln(1 + AU / `au`), for every body. */
export const SUN_SCALE = { px: 107.3, au: 0.25 } as const;

/**
 * Earth's view of one body: `lo` to `hi` AU from Earth become `a` to `b` px. A larger `k` gives the near end more
 * of the room; 0 is linear.
 */
export interface Ring { lo: number; hi: number; a: number; b: number; k: number }

const SAMPLES = 4096;
/** 178 px per AU. */
const LINEAR: Ring = { lo: 0, hi: 1, a: 0, b: 178, k: 0 };

/** The Sun and Earth come round once a bar, and with them the Sun as seen from Earth. */
export const loopBars = (body: BodyId): number => body === 'sun' || body === 'earth' ? 1 : LOOP_BARS[body];

function ring(body: Exclude<BodyId, 'moon'>, a: number, b: number, k = 0): Ring {
  let lo = Infinity, hi = 0;
  for (let i = 0; i < SAMPLES; i++) {
    const au = Math.hypot(...view(body, i * loopBars(body) / SAMPLES, 1));
    lo = Math.min(lo, au);
    hi = Math.max(hi, au);
  }
  return { lo, hi, a, b, k };
}

/** The Moon has none of its own: it goes with Earth. */
export const RINGS: Readonly<Record<BodyId, Ring>> = {
  sun: LINEAR,
  mercury: ring('mercury', 92, 240),
  venus: ring('venus', 52, 268, 0.6),
  earth: LINEAR,
  moon: LINEAR,
  mars: ring('mars', 274, 424, 9),
  jupiter: ring('jupiter', 432, 482),
  saturn: ring('saturn', 489, 503),
  uranus: ring('uranus', 507, 515),
  neptune: ring('neptune', 519, 525),
};

export const sunRadius = (au: number): number => SUN_SCALE.px * Math.log1p(au / SUN_SCALE.au);

export function earthRadius(body: BodyId, au: number): number {
  const { lo, hi, a, b, k } = RINGS[body];
  const linear = (b - a) / (hi - lo);
  const slopeAtLo = k === 0 ? linear : linear * k / Math.log1p(k);
  if (au < lo) {
    // A cubic from the centre, which it leaves at 1.5 times the average slope, joining the curve smoothly at `lo`.
    const t = au / lo;
    return a * t * t * (3 - 2 * t) + 1.5 * a * t * (1 - t) * (1 - t) + slopeAtLo * lo * t * t * (t - 1);
  }
  if (au > hi) return b + slopeAtLo / (1 + k) * (au - hi);
  return k === 0 ? a + linear * (au - lo) : a + (b - a) * Math.log1p(k * (au - lo) / (hi - lo)) / Math.log1p(k);
}

/** The Moon's distance from Earth on screen, much larger than the true one. */
export const moonDistance = (s: number): number => 13 + 9 * s;

/** What is needed to draw one moment from any viewpoint: the body, or for the Moon its direction from Earth, then Earth. */
export type PathPoint = readonly [x: number, y: number, earthX: number, earthY: number];

export function pathPoint(body: BodyId, bar: number): PathPoint {
  const angle = moonAngle(bar);
  return [...(body === 'moon' ? [Math.cos(angle), Math.sin(angle)] as const : helio(body, bar)), ...helio('earth', bar)];
}

/** Where a path point is drawn, in pixels from the centre, with y upwards. */
export function place(body: BodyId, [x, y, earthX, earthY]: PathPoint, s: number): Vec2 {
  if (body === 'moon') {
    const [ex, ey] = place('earth', [earthX, earthY, earthX, earthY], s);
    return [ex + moonDistance(s) * x, ey + moonDistance(s) * y];
  }
  const dx = x - s * earthX, dy = y - s * earthY;
  const au = Math.hypot(dx, dy);
  if (au === 0) return [0, 0];
  const scale = ((1 - s) * sunRadius(au) + s * earthRadius(body, au)) / au;
  return [dx * scale, dy * scale];
}

/** Where a body is drawn at one moment. */
export const project = (body: BodyId, bar: number, s: number): Vec2 => place(body, pathPoint(body, bar), s);
