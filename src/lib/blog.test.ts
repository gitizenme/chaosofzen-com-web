import { describe, it, expect } from 'vitest';
import { newestFirst, readableDate, isoDay } from './blog';

const post = (id: string, day: string) => ({ id, data: { publishedAt: new Date(day) } });

describe('newestFirst', () => {
  it('puts the latest post at the top, whatever order they arrive in', () => {
    const posts = [post('b', '2026-12-31'), post('c', '2027-02-01'), post('a', '2026-01-05')];
    expect(newestFirst(posts).map(p => p.id)).toEqual(['c', 'b', 'a']);
    expect(newestFirst([...posts].reverse()).map(p => p.id)).toEqual(['c', 'b', 'a']);
  });

  it('orders two posts of one day the same way in every build', () => {
    const posts = [post('a', '2026-12-31'), post('b', '2026-12-31')];
    expect(newestFirst(posts).map(p => p.id)).toEqual(['a', 'b']);
    expect(newestFirst([...posts].reverse()).map(p => p.id)).toEqual(['a', 'b']);
  });

  it('leaves the list it was given alone', () => {
    const posts = [post('a', '2026-01-05'), post('b', '2026-12-31')];
    newestFirst(posts);
    expect(posts.map(p => p.id)).toEqual(['a', 'b']);
  });
});

// A bare date in frontmatter is midnight UTC. Anywhere west of Greenwich a
// local format shows the day before.
describe('dates', () => {
  it('are the ones written in the post, not the builder\'s local day', () => {
    const midnight = new Date('2026-12-31');
    expect(readableDate(midnight)).toBe('December 31, 2026');
    expect(isoDay(midnight)).toBe('2026-12-31');
  });
});
