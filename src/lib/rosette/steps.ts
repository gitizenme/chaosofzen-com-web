// The order in which the figure adds bodies, what it says about each, and how much room they need.
import type { BodyId } from './elements';

/** Bodies in the picture, in the order they joined. */
export type Shown = readonly BodyId[];

/** Who joins Earth, from the closest approach outwards. */
export const ORDER: readonly BodyId[] = [
  'moon', 'venus', 'mars', 'mercury', 'sun', 'jupiter', 'saturn', 'uranus', 'neptune',
];
export const START: Shown = ['earth'];
export const EVERYONE: Shown = [...START, ...ORDER];

const CAPTIONS: Record<BodyId, string> = {
  earth: 'Earth, where we are watching from.',
  moon: 'The Moon, our nearest neighbor. Eight years bring 99 new moons.',
  venus: 'Venus comes closest of the planets. It draws five loops in eight years.',
  mars: 'Mars draws seven loops in 15 years.',
  mercury: 'Mercury draws 22 loops in seven years.',
  sun: 'The Sun goes around us once a year, or so it looks from here.',
  jupiter: 'Jupiter draws 11 loops in 12 years.',
  saturn: 'Saturn draws 28 loops in 29 years.',
  uranus: 'Uranus draws 83 loops in 84 years.',
  neptune: 'Neptune draws 163 loops in 164 years. That is everyone.',
};

const NAMES: Record<BodyId, string> = {
  earth: 'Earth', moon: 'the Moon', venus: 'Venus', mars: 'Mars', mercury: 'Mercury',
  sun: 'the Sun', jupiter: 'Jupiter', saturn: 'Saturn', uranus: 'Uranus', neptune: 'Neptune',
};

/** Half the frame a body needs as seen from Earth, in px of a frame 1080 high. */
const EARTH_REACH: Record<BodyId, number> = {
  earth: 62, moon: 62, sun: 200, venus: 285, mercury: 285,
  mars: 436, jupiter: 495, saturn: 515, uranus: 527, neptune: 535,
};

/** The same as seen from the Sun. Bodies not listed need SUN_REACH_INNER. */
const SUN_REACH: Partial<Record<BodyId, number>> = {
  mars: 235, jupiter: 350, saturn: 410, uranus: 485, neptune: 530,
};
const SUN_REACH_INNER = 205;

export function nextBody(shown: Shown): BodyId | null {
  return ORDER.find(body => !shown.includes(body)) ?? null;
}

export function addNext(shown: Shown): Shown {
  const body = nextBody(shown);
  return body ? [...shown, body] : shown;
}

export function caption(shown: Shown): string {
  return CAPTIONS[shown[shown.length - 1]];
}

export function buttonLabel(shown: Shown): string {
  const body = nextBody(shown);
  return body ? `Add ${NAMES[body]}` : 'Start again';
}

/** Half the frame needed for `shown`, at viewpoint `s`: 1 is Earth, 0 is the Sun. */
export function reach(shown: Shown, s: number): number {
  const fromEarth = Math.max(...shown.map(body => EARTH_REACH[body]));
  const fromSun = Math.max(...shown.map(body => SUN_REACH[body] ?? SUN_REACH_INNER));
  return s * fromEarth + (1 - s) * fromSun;
}
