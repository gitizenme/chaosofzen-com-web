// Copied from planetary-rosettes b57fc13. Checked by positions.test.ts.
import { ELEMENTS, START_LONGITUDE_DEG, type PlanetId } from './elements';

export type Vec2 = readonly [number, number];

const TAU = 2 * Math.PI;
const RAD = Math.PI / 180;
const MOON_TURNS_PER_8_BARS = 107;

function meanAnomalyAtStart(e: number, perihelionDeg: number): number {
  const nu = (START_LONGITUDE_DEG - perihelionDeg) * RAD;
  const E = 2 * Math.atan2(Math.sqrt(1 - e) * Math.sin(nu / 2), Math.sqrt(1 + e) * Math.cos(nu / 2));
  return E - e * Math.sin(E);
}

function eccentricAnomaly(M: number, e: number): number {
  let E = M;
  for (let i = 0; i < 15; i++) E -= (E - e * Math.sin(E) - M) / (1 - e * Math.cos(E));
  return E;
}

/** Heliocentric ecliptic position in AU. */
export function helio(body: PlanetId | 'sun', bar: number): Vec2 {
  if (body === 'sun') return [0, 0];
  const { a, e, perihelionDeg, orbits, bars } = ELEMENTS[body];
  const M = meanAnomalyAtStart(e, perihelionDeg) + TAU * bar * orbits / bars;
  const E = eccentricAnomaly(M, e);
  const x = a * (Math.cos(E) - e);
  const y = a * Math.sqrt(1 - e * e) * Math.sin(E);
  const w = perihelionDeg * RAD;
  return [x * Math.cos(w) - y * Math.sin(w), x * Math.sin(w) + y * Math.cos(w)];
}

/** Position in a frame centred s of the way from the Sun (0) to Earth (1). */
export function view(body: PlanetId | 'sun', bar: number, s: number): Vec2 {
  const [x, y] = helio(body, bar);
  const [ex, ey] = helio('earth', bar);
  return [x - s * ex, y - s * ey];
}

/** Direction of the Moon from Earth, in radians; new (towards the Sun) at bar 0. */
export function moonAngle(bar: number): number {
  const [ex, ey] = helio('earth', 0);
  return Math.atan2(-ey, -ex) + TAU * MOON_TURNS_PER_8_BARS * bar / 8;
}
