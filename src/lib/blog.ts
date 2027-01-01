/** Newest first. Two posts of one day fall back to their id, so the order never depends on how the files were read. */
export function newestFirst<T extends { id: string; data: { publishedAt: Date } }>(posts: readonly T[]): T[] {
  return [...posts].sort((a, b) =>
    b.data.publishedAt.getTime() - a.data.publishedAt.getTime() || a.id.localeCompare(b.id));
}

// Both in UTC: a bare date in frontmatter is midnight UTC, which is still the
// day before on a machine west of Greenwich.
const READABLE = new Intl.DateTimeFormat('en-US', { dateStyle: 'long', timeZone: 'UTC' });

export const readableDate = (date: Date): string => READABLE.format(date);
export const isoDay = (date: Date): string => date.toISOString().slice(0, 10);
