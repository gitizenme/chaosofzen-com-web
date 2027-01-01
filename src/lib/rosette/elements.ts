// Copied from planetary-rosettes b57fc13. Checked by positions.test.ts.
export type PlanetId = 'mercury'|'venus'|'earth'|'mars'|'jupiter'|'saturn'|'uranus'|'neptune';
export type OrbiterId = Exclude<PlanetId,'earth'> | 'moon';        // bodies with four clips
export type BodyId = PlanetId | 'sun' | 'moon';

/** a: semi-major axis (AU); e: eccentricity; the body completes `orbits` orbits in `bars` bars. */
export const ELEMENTS: Record<PlanetId, {a:number; e:number; perihelionDeg:number; orbits:number; bars:number}> = {
  mercury: { a: 0.387099,  e: 0.20563, perihelionDeg: 77.456,  orbits: 29, bars: 7 },
  venus:   { a: 0.723332,  e: 0.00677, perihelionDeg: 131.533, orbits: 13, bars: 8 },
  earth:   { a: 1.000003,  e: 0.01671, perihelionDeg: 102.947, orbits: 1,  bars: 1 },
  mars:    { a: 1.523662,  e: 0.09341, perihelionDeg: 336.041, orbits: 8,  bars: 15 },
  jupiter: { a: 5.203363,  e: 0.04839, perihelionDeg: 14.754,  orbits: 1,  bars: 12 },
  saturn:  { a: 9.537070,  e: 0.05415, perihelionDeg: 92.432,  orbits: 1,  bars: 29 },
  uranus:  { a: 19.191264, e: 0.04717, perihelionDeg: 170.964, orbits: 1,  bars: 84 },
  neptune: { a: 30.068963, e: 0.00859, perihelionDeg: 44.971,  orbits: 1,  bars: 164 },
};

export const LOOP_BARS: Record<OrbiterId, number> = {
  mercury: ELEMENTS.mercury.bars,
  venus: ELEMENTS.venus.bars,
  mars: ELEMENTS.mars.bars,
  jupiter: ELEMENTS.jupiter.bars,
  saturn: ELEMENTS.saturn.bars,
  uranus: ELEMENTS.uranus.bars,
  neptune: ELEMENTS.neptune.bars,
  moon: 8,
};

/** True heliocentric longitude of every planet at bar 0. */
export const START_LONGITUDE_DEG = 100.46;
