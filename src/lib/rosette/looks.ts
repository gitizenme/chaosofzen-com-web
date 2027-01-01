// Copied from planetary-rosettes b57fc13. Checked by looks.test.ts.
import type { BodyId } from './elements';

export type Rgb = readonly [number, number, number];
/**
 * `cool` is the colour of the fast parts of a thread, `hot` that of the slow parts and the planet. `gain` is the light
 * of the thread, `line` the standard deviation of its soft profile and `planet` the size of the planet, both in
 * pixels of a frame 1080 high.
 */
interface Look { points: number; cool: Rgb; hot: Rgb; gain: number; line: number; planet: number }

export const LOOKS: Readonly<Record<BodyId, Look>> = {
  neptune: { points: 8192, cool: [0.30, 0.42, 0.75], hot: [0.4, 0.5, 0.8], gain: 0.9, line: 0.75, planet: 2.4 },
  uranus: { points: 8192, cool: [0.28, 0.48, 0.70], hot: [0.4, 0.6, 0.8], gain: 0.9, line: 0.75, planet: 2.4 },
  saturn: { points: 4096, cool: [0.62, 0.52, 0.40], hot: [0.9, 0.7, 0.45], gain: 1, line: 0.8, planet: 2.8 },
  jupiter: { points: 4096, cool: [0.20, 0.42, 1], hot: [0.55, 0.75, 1], gain: 1.6, line: 0.9, planet: 4.2 },
  mars: { points: 4096, cool: [1, 0.26, 0.06], hot: [1, 0.50, 0.16], gain: 1.8, line: 0.9, planet: 4.6 },
  sun: { points: 4096, cool: [1, 0.75, 0.4], hot: [1, 0.75, 0.4], gain: 1.4, line: 0.9, planet: 5 },
  mercury: { points: 4096, cool: [0.35, 0.5, 0.8], hot: [0.5, 0.65, 0.9], gain: 0.5, line: 0.75, planet: 2.4 },
  venus: { points: 4096, cool: [1, 0.60, 0.27], hot: [1, 0.88, 0.68], gain: 2, line: 1, planet: 7 },
  earth: { points: 4096, cool: [0.45, 0.75, 1], hot: [0.6, 0.85, 1], gain: 1.4, line: 0.9, planet: 4.2 },
  moon: { points: 4096, cool: [0.6, 0.7, 0.9], hot: [0.7, 0.8, 1], gain: 0.14, line: 0.7, planet: 2.2 },
};

/** The Sun is this much larger in its own view. */
const SUN_GROWTH = 2;

/** The size of a planet in pixels of a frame 1080 high. */
export const planetSize = (body: BodyId, s: number): number => LOOKS[body].planet * (body === 'sun' ? 1 + (SUN_GROWTH - 1) * (1 - s) : 1);
