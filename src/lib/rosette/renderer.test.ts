import { expect, it } from 'vitest';
import { LOOP_BARS, type BodyId } from './elements';
import { place } from './radial';
import { loop } from './renderer';

it.each((Object.keys(LOOP_BARS) as BodyId[]).filter(id => id !== 'moon'))('draws %s as a smooth curve', id => {
  const path = loop(id);
  for (const s of [1, 0.5, 0]) {
    const points = path.map(point => place(id, point, s));
    /** How far the straight pieces stray from the curve, at most, in pixels of a frame 1080 high. */
    let off = 0;
    for (let i = 2; i < points.length; i++) {
      const [[ax, ay], [bx, by], [cx, cy]] = points.slice(i - 2, i + 1);
      off = Math.max(off, Math.hypot(bx - (ax + cx) / 2, by - (ay + cy) / 2) / 4);
    }
    expect(off).toBeLessThan(0.3);
  }
});
