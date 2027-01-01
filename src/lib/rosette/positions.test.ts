import { describe, expect, it } from 'vitest';
import fixture from './rosette.json';
import type { BodyId } from './elements';
import { project } from './radial';

describe('rosette positions', () => {
  it('covers ten bodies', () => {
    expect(new Set(fixture.positions.map(p => p.body)).size).toBe(10);
    expect(fixture.positions).toHaveLength(150);
  });
  it.each(fixture.positions)('$body at bar $bar, s $s', ({ body, bar, s, x, y }) => {
    const [px, py] = project(body as BodyId, bar, s);
    expect(px).toBeCloseTo(x, 6);
    expect(py).toBeCloseTo(y, 6);
  });
  it('has the hits of each looping planet', () => {
    expect(fixture.hits.venus).toHaveLength(5);
    expect(fixture.hits.mars).toHaveLength(7);
    expect(fixture.hits.jupiter).toHaveLength(11);
  });
});
