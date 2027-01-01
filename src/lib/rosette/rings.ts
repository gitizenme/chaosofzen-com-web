// The rings that spread from a planet each time it is hit, as in the set.
import type { BodyId } from './elements';
import { loopBars } from './radial';
import type { Shown } from './steps';

/** One group of rings. It spreads from where `body` was at `hitBar`, and `age` runs from 0 to below 1. */
export interface Ring { body: BodyId; hitBar: number; age: number }

/** In bars. */
const RING_LASTS = 0.5;

/** The bars of one loop at which each planet is hit. Copied from planetary-rosettes b57fc13. Checked by rings.test.ts. */
export const HITS: Partial<Record<BodyId, readonly number[]>> = {
  venus: [0, 1.5943373069695892, 3.204296919822742, 4.793570714207021, 6.400621501871057],
  mars: [
    0, 2.1019262866004187, 4.198866694162771, 6.3072276943552925, 8.453542840618095, 10.675049403576383,
    12.871642426296082,
  ],
  jupiter: [
    0, 1.0862416566884996, 2.1689839523285372, 3.250605146116036, 4.333566108627319, 5.4201175583778065,
    6.511891056718274, 7.60918179142589, 8.710187776667981, 9.811208554917817, 10.908447498774535,
  ],
};

/** The rings to be seen at `bar`. `added` is the bar at which each body joined: it was not there for earlier hits. */
export function ringsAt(bar: number, shown: Shown, added: Partial<Record<BodyId, number>>): Ring[] {
  return shown.flatMap(body => (HITS[body] ?? []).flatMap(hit => {
    const loop = loopBars(body), hitBar = hit + Math.floor((bar - hit) / loop) * loop;
    const age = (bar - hitBar) / RING_LASTS;
    return age < 1 && hitBar >= (added[body] ?? 0) ? [{ body, hitBar, age }] : [];
  }));
}
