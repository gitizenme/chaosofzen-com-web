import { describe, expect, it } from 'vitest';
import fixture from './rosette.json';
import { loopBars } from './radial';
import { HITS, ringsAt } from './rings';
import { EVERYONE, START, type Shown } from './steps';

const FROM_THE_START = { venus: 0, mars: 0, jupiter: 0 };
const A_MOMENT = 0.001;

it('has the hits of the project', () => {
  expect(HITS).toEqual(fixture.hits);
});

describe.each(['venus', 'mars', 'jupiter'] as const)('the rings of %s', body => {
  const shown: Shown = ['earth', body];
  const hits = fixture.hits[body], loop = loopBars(body);

  it.each([0, 1, 7])('start at each hit in loop %i and last half a bar', turn => {
    for (const hit of hits) {
      const start = hit + turn * loop;
      if (start > 0) expect(ringsAt(start - A_MOMENT, shown, FROM_THE_START)).toEqual([]);
      for (const [after, age] of [[A_MOMENT, 0.002], [0.25, 0.5], [0.499, 0.998]]) {
        const rings = ringsAt(start + after, shown, FROM_THE_START);
        expect(rings).toHaveLength(1);
        expect(rings[0].body).toBe(body);
        expect(rings[0].hitBar).toBeCloseTo(start, 9);
        expect(rings[0].age).toBeCloseTo(age, 6);
      }
      expect(ringsAt(start + 0.5 + A_MOMENT, shown, FROM_THE_START)).toEqual([]);
    }
  });

  it('do not come from a hit before the body was added', () => {
    const now = hits[1] + 0.2;
    expect(ringsAt(now, shown, { [body]: hits[1] + 0.1 })).toEqual([]);
    expect(ringsAt(now, shown, { [body]: hits[1] - 0.1 })).toHaveLength(1);
  });

  it('need the body to be shown', () => {
    expect(ringsAt(hits[1] + 0.1, START, FROM_THE_START)).toEqual([]);
  });
});

it('come from no other body', () => {
  const added = Object.fromEntries(EVERYONE.map(body => [body, 0]));
  const others = EVERYONE.filter(body => !(body in FROM_THE_START)), found = new Set<string>();
  for (let bar = 0; bar < 40; bar += 0.1) {
    expect(ringsAt(bar, others, added)).toEqual([]);
    for (const ring of ringsAt(bar, EVERYONE, added)) found.add(ring.body);
  }
  expect([...found].sort()).toEqual(['jupiter', 'mars', 'venus']);
});
