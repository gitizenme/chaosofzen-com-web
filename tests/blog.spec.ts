import { statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { test, expect, type Page } from '@playwright/test';

const POST = '/blog/planetary-rosettes';
const SITE = 'https://chaosofzen.com';

const meta = (page: Page, name: string) => page.locator(`meta[property="${name}"]`);

/** Every post the index links to, so that a new post is covered without an edit here. */
async function posts(page: Page): Promise<string[]> {
  await page.goto('/blog');
  const links = await page.locator('main h2 a').evaluateAll(all => all.map(a => a.getAttribute('href')!));
  expect(links).toContain(POST);
  return links;
}

test('the index links to the post', async ({ page }) => {
  await page.goto('/blog');
  await expect(page).toHaveTitle('Blog — Chaos of Zen');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Blog');
  await expect(page.locator('main time').first()).toHaveAttribute('datetime', /^\d{4}-\d{2}-\d{2}$/);
  await page.locator('main').getByRole('link', { name: 'Planetary Rosettes', exact: true }).click();
  await expect(page).toHaveURL(/\/blog\/planetary-rosettes\/?$/);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Planetary Rosettes');
});

test('the index lists the newest post first', async ({ page }) => {
  await page.goto('/blog');
  const days = await page.locator('main time').evaluateAll(all => all.map(t => t.getAttribute('datetime')!));
  expect(days.length).toBeGreaterThan(0);
  expect(days).toEqual([...days].sort().reverse());
});

test('a post has one title, with the date and the byline above it', async ({ page }) => {
  for (const path of await posts(page)) {
    await page.goto(path);
    const title = page.getByRole('heading', { level: 1 });
    await expect(title, path).toHaveCount(1);
    await expect(page, path).toHaveTitle(`${await title.innerText()} — Chaos of Zen`);
    const line = page.locator('main article > :has(+ h1)');
    await expect(line, path).toHaveText(/^[A-Z][a-z]+ \d{1,2}, \d{4} · .*Chaos of Zen$/);
    await expect(line.locator('time'), path).toHaveAttribute('datetime', /^\d{4}-\d{2}-\d{2}$/);
    // The opening paragraph follows the title directly, because global.css sets it larger there.
    await expect(page.locator('main article > h1 + p'), path).toHaveCount(1);
  }
});

test('a post is its own canonical page, and says it is an article', async ({ page }) => {
  for (const path of await posts(page)) {
    await page.goto(path);
    // With the slash, like every page of this site: it is the address the host answers without a redirect.
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', `${SITE}${path}/`);
    await expect(meta(page, 'og:url')).toHaveAttribute('content', `${SITE}${path}/`);
    await expect(meta(page, 'og:type')).toHaveAttribute('content', 'article');
  }
  await page.goto('/');
  await expect(meta(page, 'og:url')).toHaveAttribute('content', `${SITE}/`);
  await expect(meta(page, 'og:type')).toHaveAttribute('content', 'website');
});

test('the post has a social image of its own, with a description', async ({ page }) => {
  await page.goto(POST);
  await expect(meta(page, 'og:image')).toHaveAttribute('content', `${SITE}/og/planetary-rosettes.jpg`);
  await expect(meta(page, 'og:image:alt')).toHaveAttribute('content', /.{20,}/);
  // A page without one has the usual card, and no description that belongs to another picture.
  await page.goto('/blog');
  await expect(meta(page, 'og:image')).toHaveAttribute('content', `${SITE}/og/default.png`);
  await expect(meta(page, 'og:image:alt')).toHaveCount(0);
});

test('every page has a social image that was built', async ({ request }) => {
  const sitemap = await (await request.get('/sitemap-0.xml')).text();
  const pages = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map(([, url]) => new URL(url).pathname);
  expect(pages).toEqual(expect.arrayContaining(['/', '/blog/', `${POST}/`]));

  const broken: string[] = [];
  for (const path of pages) {
    const html = await (await request.get(path)).text();
    const image = html.match(/<meta property="og:image" content="([^"]+)"/)?.[1];
    const answer = image && await request.get(new URL(image).pathname);
    if (!answer || answer.status() !== 200 || !/^image\/(png|jpeg)$/.test(answer.headers()['content-type'])) {
      broken.push(`${path} -> ${image}`);
    }
  }
  expect(broken).toEqual([]);
});

test('every picture in a post loads and is described', async ({ page }) => {
  for (const path of await posts(page)) {
    await page.goto(path);
    const pictures = page.locator('main figure > img:visible');
    for (let i = 0; i < await pictures.count(); i++) {
      const picture = pictures.nth(i);
      await picture.scrollIntoViewIfNeeded();
      await expect.poll(() => picture.evaluate((img: HTMLImageElement) => img.naturalWidth), path).toBeGreaterThan(0);
      await expect(picture, path).toHaveAttribute('alt', /.{20,}/);
    }
  }
});

test('the blog asks no other site for anything', async ({ page, baseURL }) => {
  const own = new URL(baseURL!).host, elsewhere: string[] = [];
  page.on('request', request => {
    const url = new URL(request.url());
    if (/^(https?|wss?):$/.test(url.protocol) && url.host !== own) elsewhere.push(request.url());
  });
  for (const path of ['/blog', ...await posts(page)]) {
    await page.goto(path);
    // To the end and back, so that what loads late is asked for too.
    await page.evaluate(async () => {
      for (let y = 0; y < document.documentElement.scrollHeight; y += innerHeight / 2) {
        scrollTo(0, y);
        await new Promise(done => setTimeout(done, 30));
      }
    });
    await page.waitForLoadState('networkidle');
  }
  expect(elsewhere).toEqual([]);
});

for (const width of [320, 390]) {
  test(`nothing runs off the side at ${width} px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    for (const path of ['/', '/blog', ...await posts(page)]) {
      await page.goto(path);
      expect(await page.evaluate(() => document.documentElement.scrollWidth), path).toBeLessThanOrEqual(width);
      for (const link of await page.locator('nav[aria-label="Primary"] a').all()) {
        const at = (await link.boundingBox())!;
        expect(at.x, path).toBeGreaterThanOrEqual(0);
        expect(at.x + at.width, path).toBeLessThanOrEqual(width);
      }
    }
  });
}

test('the nav marks the blog, and only there', async ({ page }) => {
  const link = page.locator('nav[aria-label="Primary"]').getByRole('link', { name: 'Blog', exact: true });
  for (const path of ['/blog', POST]) {
    await page.goto(path);
    await expect(link, path).toHaveAttribute('aria-current', 'page');
  }
  await page.goto('/');
  await expect(link).not.toHaveAttribute('aria-current');
});

test('the footer carries the year of the build', async ({ page }) => {
  const built = statSync(fileURLToPath(new URL('../dist/index.html', import.meta.url))).mtime.getUTCFullYear();
  await page.goto('/blog');
  await expect(page.locator('footer')).toContainText(`© ${built} Chaos of Zen`);
});

// A merge to main publishes, so this is the gate: it fails while a post still
// holds a place its author has yet to fill. That is its job, not a defect.
test('no post holds an unfinished marker', async ({ page }) => {
  const unfinished: string[] = [];
  for (const path of ['/blog', ...await posts(page)]) {
    await page.goto(path);
    const text = await page.locator('main').innerText();
    const meta = await page.locator('head title, head meta').evaluateAll(all => all.map(el => el.getAttribute('content') ?? el.textContent ?? ''));
    const alts = await page.locator('main img').evaluateAll(all => all.map(img => img.getAttribute('alt') ?? ''));
    for (const found of [text, ...meta, ...alts].join('\n').match(/\[open\b.*|\b(?:TODO|TBD|FIXME)\b.*|\b[A-Z]+_ALT\b/gi) ?? []) {
      unfinished.push(`${path}: ${found}`);
    }
  }
  expect(unfinished).toEqual([]);
});
