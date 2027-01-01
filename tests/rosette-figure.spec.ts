import { test, expect, type Browser, type Locator, type Page } from '@playwright/test';
import { moonAngle } from '../src/lib/rosette/orbit';
import { moonDistance, project } from '../src/lib/rosette/radial';
import { HITS } from '../src/lib/rosette/rings';

const POST = '/blog/planetary-rosettes';
const EVERYONE = 'earth moon venus mars mercury sun jupiter saturn uranus neptune';
const NEPTUNE = 'Neptune draws 163 loops in 164 years. That is everyone.';

/** Each button in turn, and what the figure says after it is pressed. */
const STEPS = [
  ['Add the Moon', 'The Moon, our nearest neighbor. Eight years bring 99 new moons.'],
  ['Add Venus', 'Venus comes closest of the planets. It draws five loops in eight years.'],
  ['Add Mars', 'Mars draws seven loops in 15 years.'],
  ['Add Mercury', 'Mercury draws 22 loops in seven years.'],
  ['Add the Sun', 'The Sun goes around us once a year, or so it looks from here.'],
  ['Add Jupiter', 'Jupiter draws 11 loops in 12 years.'],
  ['Add Saturn', 'Saturn draws 28 loops in 29 years.'],
  ['Add Uranus', 'Uranus draws 83 loops in 84 years.'],
  ['Add Neptune', NEPTUNE],
] as const;

const figure = (page: Page) => page.getByTestId('rosette');
const canvas = (page: Page) => page.getByRole('img', { name: 'Paths of the planets, seen from a point between the Sun and Earth' });
const still = (page: Page) => page.getByRole('img', { name: /^Ten bodies seen from Earth/ });
const slider = (page: Page) => page.getByRole('slider', { name: 'Viewpoint, from Earth to the Sun' });
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });

/** The figure draws only while it is on screen, and the post has text above it. */
const reachFigure = (page: Page) => figure(page).evaluate(f => f.scrollIntoView({ block: 'center', behavior: 'instant' }));

async function open(page: Page) {
  await page.goto(POST);
  await reachFigure(page);
  await expect(button(page, 'Add the Moon')).toBeVisible();
  await expect(canvas(page)).toHaveAttribute('data-bar', /^\d/);
}

async function add(page: Page, count: number) {
  for (const [name] of STEPS.slice(0, count)) await button(page, name).click();
}

const bar = async (page: Page) => Number(await canvas(page).getAttribute('data-bar'));
const picture = (page: Page) => canvas(page).evaluate((c: HTMLCanvasElement) => c.toDataURL());
const viewpoint = (page: Page, value: string) => expect(figure(page)).toHaveAttribute('data-viewpoint', value);

async function box(locator: Locator) {
  const found = await locator.boundingBox();
  if (!found) throw new Error('not on the page');
  // Firefox gives 43.99997 for 44.
  const round = (v: number) => Math.round(v * 100) / 100;
  return { x: round(found.x), y: round(found.y), width: round(found.width), height: round(found.height) };
}

test('starts with Earth', async ({ page }) => {
  await open(page);
  await expect(figure(page)).toHaveAttribute('data-shown', 'earth');
  await expect(figure(page)).toContainText('Earth, where we are watching from.');
  await expect(button(page, 'Show all')).toBeVisible();
  await expect(slider(page)).toHaveValue('0');
  await viewpoint(page, '1.00');
});

test('adds in order', async ({ page }) => {
  await open(page);
  for (const [name, says] of STEPS) {
    await button(page, name).click();
    await expect(figure(page).locator('[aria-live="polite"]')).toHaveText(says);
  }
  await expect(figure(page)).toHaveAttribute('data-shown', EVERYONE);
  await expect(button(page, 'Start again')).toBeVisible();
  await expect(button(page, 'Show all')).toHaveCount(0);
});

test('three fast clicks add three bodies', async ({ page }) => {
  await open(page);
  // In one go, before the page can redraw the button.
  await button(page, 'Add the Moon').evaluate((b: HTMLButtonElement) => { b.click(); b.click(); b.click(); });
  await expect(figure(page)).toHaveAttribute('data-shown', 'earth moon venus mars');
});

test('show all', async ({ page }) => {
  await open(page);
  await button(page, 'Show all').click();
  await expect(figure(page)).toHaveAttribute('data-shown', EVERYONE);
  await expect(figure(page)).toContainText(NEPTUNE);
});

test('start again', async ({ page }) => {
  await open(page);
  await button(page, 'Show all').click();
  await slider(page).fill('1');
  await viewpoint(page, '0.00');
  await button(page, 'Start again').click();
  await expect(figure(page)).toHaveAttribute('data-shown', 'earth');
  await expect(slider(page)).toHaveValue('0');
  await viewpoint(page, '1.00');
});

test('start again leaves nothing behind', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await open(page);
  const halfway = async () => {
    await slider(page).fill('0.5');
    await viewpoint(page, '0.50');
    await page.waitForTimeout(100);
    return picture(page);
  };
  const first = await halfway();
  await button(page, 'Show all').click();
  await button(page, 'Start again').click();
  await viewpoint(page, '1.00');
  await page.waitForTimeout(100);
  expect(await halfway()).toBe(first);
});

test('start again takes the thread of the Sun away, even on the way to the Sun', async ({ page }) => {
  await page.clock.install();
  await open(page);
  await button(page, 'Show all').click();
  await page.clock.runFor(4000);
  await button(page, 'Start again').click();
  await slider(page).fill('0.7');
  await page.clock.runFor(4000);
  await viewpoint(page, '0.30');
  await page.clock.pauseAt(Date.now() + 60_000);
  /** Light along a body's path, well away from the body itself. */
  const light = async (id: 'sun' | 'earth') => {
    const now = await bar(page);
    const points = Array.from({ length: 21 }, (_, i) => project(id, now + 0.3 + i * 0.02, 0.3));
    const found = await canvas(page).evaluate((c: HTMLCanvasElement, at) => {
      const k = Math.min(c.width, c.height) / 2 / (0.3 * 62 + 0.7 * 205) * 0.97, g = c.getContext('2d')!;
      return at.map(([x, y]) => {
        const [red, green, blue] = g.getImageData(Math.round(c.width / 2 + x * k), Math.round(c.height / 2 - y * k), 1, 1).data;
        return red + green + blue;
      });
    }, points);
    return found.sort((a, b) => a - b)[10];
  };
  expect(await light('earth')).toBeGreaterThan(80);
  expect(await light('sun')).toBeLessThan(40);
});

for (const [when, count] of [['at Earth alone', 0], ['after two', 2], ['with everyone', 9]] as const) {
  test(`slider ${when}`, async ({ page }) => {
    await open(page);
    await add(page, count);
    await slider(page).fill('1');
    await viewpoint(page, '0.00');
    await slider(page).fill('0');
    await viewpoint(page, '1.00');
  });
}

test('sideways drag', async ({ page }) => {
  await open(page);
  await canvas(page).scrollIntoViewIfNeeded();
  const { x, y, width, height } = await box(canvas(page));
  const [startX, startY] = [x + width * 0.2, y + height / 2];
  await page.mouse.move(startX, startY);
  await page.mouse.down();
  await page.mouse.move(startX + width * 0.3, startY, { steps: 5 });
  await viewpoint(page, '0.50');
  // Below the picture, where only a captured pointer still reaches it.
  await page.mouse.move(startX + width * 0.45, y + height + 30, { steps: 5 });
  await viewpoint(page, '0.25');
  await page.mouse.move(startX + width * 0.6, startY, { steps: 5 });
  await viewpoint(page, '0.00');
  await expect(slider(page)).toHaveValue('1');
  await page.mouse.up();
  await page.mouse.move(startX, startY);
  await expect(slider(page)).toHaveValue('1');
});

test('a drag belongs to the pointer that began it', async ({ page }) => {
  await open(page);
  await canvas(page).scrollIntoViewIfNeeded();
  const { x, y, width, height } = await box(canvas(page));
  const [startX, startY] = [x + width * 0.2, y + height / 2];
  const other = (type: string, clientX: number, init: PointerEventInit = {}) => canvas(page).dispatchEvent(type, {
    pointerId: 77, pointerType: 'touch', isPrimary: false, button: 0, buttons: 1, clientX, clientY: startY, bubbles: true, ...init,
  });

  // A second finger alone.
  await other('pointerdown', startX);
  await other('pointermove', startX + width * 0.3);
  await expect(slider(page)).toHaveValue('0');

  // Another pointer during a drag of the mouse.
  await page.mouse.move(startX, startY);
  await page.mouse.down();
  await page.mouse.move(startX + width * 0.3, startY);
  await expect(slider(page)).toHaveValue('0.5');
  await other('pointermove', startX + width * 0.6);
  await expect(slider(page)).toHaveValue('0.5');
  await other('pointerup', startX + width * 0.6, { buttons: 0 });
  await page.mouse.move(startX + width * 0.6, startY);
  await expect(slider(page)).toHaveValue('1');
  await page.mouse.up();
});

test('a drag ends when the button was let go unseen', async ({ page }) => {
  await open(page);
  await canvas(page).scrollIntoViewIfNeeded();
  const { x, y, width, height } = await box(canvas(page));
  await page.evaluate(() => addEventListener('pointerup', event => event.stopImmediatePropagation(), true));
  await page.mouse.move(x + width * 0.2, y + height / 2);
  await page.mouse.down();
  await page.mouse.move(x + width * 0.5, y + height / 2);
  await expect(slider(page)).toHaveValue('0.5');
  await page.mouse.up();
  await page.mouse.move(x + width * 0.8, y + height / 2);
  await page.waitForTimeout(200);
  await expect(slider(page)).toHaveValue('0.5');
});

test('Control and a click do not drag', async ({ page }) => {
  await open(page);
  await canvas(page).scrollIntoViewIfNeeded();
  const { x, y, width, height } = await box(canvas(page));
  await page.keyboard.down('Control');
  await page.mouse.move(x + width * 0.2, y + height / 2);
  await page.mouse.down();
  await page.mouse.move(x + width * 0.5, y + height / 2);
  await page.waitForTimeout(200);
  await expect(slider(page)).toHaveValue('0');
  await page.mouse.up();
  await page.keyboard.up('Control');
});

test('two fingers can zoom into the picture', async ({ page }) => {
  await open(page);
  // Some browsers name the two in the other order.
  const allowed = await canvas(page).evaluate(c => getComputedStyle(c.parentElement!).touchAction);
  expect(allowed.split(' ').sort()).toEqual(['pan-y', 'pinch-zoom']);
});

/** Luminance, as in WCAG, of each pixel from top to bottom through the slider's track, away from its thumb. */
async function throughTrack(page: Page): Promise<number[]> {
  const shot = (await slider(page).screenshot()).toString('base64');
  return page.evaluate(async data => {
    const image = new Image();
    image.src = `data:image/png;base64,${data}`;
    await image.decode();
    const c = document.createElement('canvas');
    c.width = image.width;
    c.height = image.height;
    const g = c.getContext('2d')!;
    g.drawImage(image, 0, 0);
    const line = g.getImageData(Math.round(c.width * 0.75), 0, 1, c.height).data;
    return Array.from({ length: c.height }, (_, y) => {
      const [red, green, blue] = Array.from(line.slice(4 * y, 4 * y + 3),
        v => v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4);
      return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
    });
  }, shot);
}
const contrast = (a: number, b: number) => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);

test('the track of the slider can be seen', async ({ page }) => {
  await open(page);
  const line = await throughTrack(page);
  const track = line[Math.round(line.length / 2)], around = line[Math.round(line.length * 0.1)];
  expect(contrast(track, around)).toBeGreaterThanOrEqual(3);
  // Browsers draw a white track of their own in some modes. Ours is never that bright.
  expect(track).toBeLessThan(0.3);
});

test('the controls can be seen in forced colors', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'Only Chromium draws forced colors in a test.');
  await page.emulateMedia({ forcedColors: 'active' });
  await open(page);
  const line = await throughTrack(page), around = line[Math.round(line.length * 0.1)];
  expect(Math.max(...line.slice(Math.round(line.length / 3), Math.round(line.length * 2 / 3)).map(v => contrast(v, around)))).toBeGreaterThanOrEqual(3);
  for (const name of ['Add the Moon', 'Show all']) {
    const edge = await button(page, name).evaluate(b => {
      const { borderTopWidth, borderTopStyle, borderTopColor } = getComputedStyle(b);
      return { width: parseFloat(borderTopWidth), style: borderTopStyle, same: borderTopColor === getComputedStyle(document.body).backgroundColor };
    });
    expect(edge).toEqual({ width: 1, style: 'solid', same: false });
  }
});

/** A page on a phone, and a finger that swipes on it from the point given. Only Chromium lets a test do that. */
async function phone(browser: Browser) {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  const page = await context.newPage();
  const touch = await context.newCDPSession(page);
  const swipe = (x: number, y: number, xDistance: number, yDistance: number) => touch.send('Input.synthesizeScrollGesture', {
    x, y, xDistance, yDistance, gestureSourceType: 'touch', speed: 600,
  });
  return { context, page, swipe };
}
const scrolled = (page: Page) => page.evaluate(() => scrollY);

test('sideways swipe on a phone', async ({ browser, browserName }) => {
  test.skip(browserName !== 'chromium', 'Only Chromium lets a test make a real touch gesture.');
  const { context, page, swipe } = await phone(browser);
  await open(page);
  const { x, y, width, height } = await box(canvas(page));
  const start = await scrolled(page);
  await swipe(x + width / 2, y + height / 2, width * 0.3, 0);
  await expect.poll(async () => Number(await figure(page).getAttribute('data-viewpoint'))).toBeLessThan(0.7);
  expect(await scrolled(page)).toBe(start);
  await context.close();
});

test('upward swipe on a phone', async ({ browser, browserName }) => {
  test.skip(browserName !== 'chromium', 'Only Chromium lets a test make a real touch gesture.');
  const { context, page, swipe } = await phone(browser);

  // Chromium 151 on the Linux of CI passes touches on but never scrolls by them, not even an empty page.
  await page.setContent('<!doctype html><meta name="viewport" content="width=device-width"><body style="height: 5000px">');
  await swipe(195, 420, 30, -250);
  await page.waitForTimeout(300);
  test.skip(await scrolled(page) === 0, 'This browser does not scroll an empty page by touch.');

  await open(page);
  const { x, y, width, height } = await box(canvas(page));
  const start = await scrolled(page);
  // A thumb never moves quite straight up.
  await swipe(x + width / 2, y + height / 2, 30, -250);
  await expect.poll(() => scrolled(page)).toBeGreaterThan(start + 150);
  await expect(slider(page)).toHaveValue('0');
  await viewpoint(page, '1.00');
  await context.close();
});

test('a touch that turns into a scroll puts the picture back', async ({ page }) => {
  await open(page);
  await canvas(page).scrollIntoViewIfNeeded();
  const { x, y, width, height } = await box(canvas(page));
  await page.evaluate(() => addEventListener('pointerdown', event => { document.body.dataset.pointer = String(event.pointerId); }, true));
  await page.mouse.move(x + width * 0.2, y + height / 2);
  await page.mouse.down();
  await page.mouse.move(x + width * 0.5, y + height / 2);
  await expect(slider(page)).toHaveValue('0.5');

  // What a browser sends when it takes the touch for itself.
  const pointerId = Number(await page.locator('body').getAttribute('data-pointer'));
  await canvas(page).dispatchEvent('pointercancel', { pointerId, isPrimary: true, bubbles: true });
  await expect(slider(page)).toHaveValue('0');
  await viewpoint(page, '1.00');
  await page.mouse.move(x + width * 0.8, y + height / 2);
  await page.waitForTimeout(200);
  await expect(slider(page)).toHaveValue('0');
  await page.mouse.up();
});

test('keyboard only', async ({ page, browserName }) => {
  await open(page);
  // Safari's Tab passes over buttons unless Option is held.
  const tab = browserName === 'webkit' ? 'Alt+Tab' : 'Tab';
  const first = button(page, 'Add the Moon');
  for (let i = 0; i < 40 && !(await first.evaluate(b => b === document.activeElement)); i++) await page.keyboard.press(tab);
  await expect(first).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(figure(page)).toHaveAttribute('data-shown', 'earth moon');
  await expect(button(page, 'Add Venus')).toBeFocused();

  await page.keyboard.press(tab);
  await expect(button(page, 'Show all')).toBeFocused();
  await page.keyboard.press(tab);
  await expect(slider(page)).toBeFocused();
  for (let i = 0; i < 10; i++) await page.keyboard.press('ArrowRight');
  await viewpoint(page, '0.90');

  // The button goes away when pressed; the keyboard reader must not lose their place.
  await page.keyboard.press(`Shift+${tab}`);
  await page.keyboard.press('Enter');
  await expect(figure(page)).toHaveAttribute('data-shown', EVERYONE);
  await expect(button(page, 'Start again')).toBeFocused();
});

test('reduced motion', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await open(page);
  const before = await bar(page), alone = await picture(page);
  await page.waitForTimeout(1000);
  expect(await bar(page)).toBe(before);

  await add(page, 2);
  await expect(figure(page)).toHaveAttribute('data-shown', 'earth moon venus');
  await page.waitForTimeout(100);
  const added = await picture(page);
  expect(added).not.toBe(alone);
  await page.waitForTimeout(1000);
  expect(await picture(page)).toBe(added);

  await slider(page).fill('1');
  await viewpoint(page, '0.00');
});

test('reduced motion repaints only when something changed', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await open(page);
  await page.waitForTimeout(100);
  const corner = () => canvas(page).evaluate((c: HTMLCanvasElement) => c.getContext('2d')!.getImageData(0, 0, 1, 1).data[3]);
  await canvas(page).evaluate((c: HTMLCanvasElement) => {
    const g = c.getContext('2d')!;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, c.width, c.height);
  });
  await page.waitForTimeout(200);
  expect(await corner()).toBe(0);
  await button(page, 'Add the Moon').click();
  await expect.poll(corner).toBe(255);
});

test('off screen', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 400 });
  await open(page);
  await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight));
  await expect(canvas(page)).not.toBeInViewport();
  await page.waitForTimeout(200);
  const away = await bar(page);
  await page.waitForTimeout(1000);
  expect(await bar(page)).toBe(away);
  await canvas(page).scrollIntoViewIfNeeded();
  await expect.poll(() => bar(page)).toBeGreaterThan(away);
});

test('hidden tab', async ({ page }) => {
  await open(page);
  const hide = (hidden: boolean) => page.evaluate(value => {
    Object.defineProperty(document, 'hidden', { configurable: true, value });
    document.dispatchEvent(new Event('visibilitychange'));
  }, hidden);
  await hide(true);
  const away = await bar(page);
  await page.waitForTimeout(500);
  expect(await bar(page)).toBe(away);
  await hide(false);
  await expect.poll(() => bar(page)).toBeGreaterThan(away);
});

test('long absence', async ({ page }) => {
  await page.clock.install();
  await open(page);
  await page.clock.pauseAt(Date.now() + 60_000);
  const before = await bar(page);
  await page.clock.fastForward('05:00');
  await page.clock.runFor(50);
  const after = await bar(page);
  expect(after).toBeGreaterThan(before);
  expect(after - before).toBeLessThan(0.02);
});

test('the circle of the Moon starts from the Moon', async ({ page }) => {
  await page.clock.install();
  await open(page);
  await page.clock.pauseAt(Date.now() + 60_000);
  await button(page, 'Add the Moon').click();
  await expect(figure(page)).toHaveAttribute('data-shown', 'earth moon');
  const start = moonAngle(await bar(page));
  await page.clock.runFor(600); // a fifth of the circle, 72 degrees

  /** Light on the circle, this many degrees on from where the Moon joined. */
  const light = (degrees: number) => canvas(page).evaluate((c: HTMLCanvasElement, angle) => {
    const radius = 22 * Math.min(c.width, c.height) / 2 / 62 * 0.97;
    const [r, g, b] = c.getContext('2d')!.getImageData(
      Math.round(c.width / 2 + radius * Math.cos(angle)), Math.round(c.height / 2 - radius * Math.sin(angle)), 1, 1).data;
    return r + g + b;
  }, start + degrees * Math.PI / 180);
  expect(await light(10)).toBeGreaterThan(80);
  expect(await light(60)).toBeGreaterThan(80);
  expect(await light(100)).toBeLessThan(40);
  expect(await light(180)).toBeLessThan(40);
});

test('the circle of the Moon stays around Earth when the viewpoint moves', async ({ page }) => {
  await page.clock.install();
  await open(page);
  await button(page, 'Add the Moon').click();
  await expect(figure(page)).toHaveAttribute('data-shown', 'earth moon');
  await slider(page).fill('0.1');
  await page.clock.runFor(5000);
  await viewpoint(page, '0.90');
  await page.clock.pauseAt(Date.now() + 60_000);

  /** The light at many places on a circle as large as the Moon's, around this point. The middle one, by size. */
  const light = (from: readonly [number, number]) => canvas(page).evaluate((c: HTMLCanvasElement, { from: [x, y], away }) => {
    const k = Math.min(c.width, c.height) / 2 / (0.9 * 62 + 0.1 * 205) * 0.97, g = c.getContext('2d')!;
    return Array.from({ length: 72 }, (_, i) => {
      const angle = i * Math.PI / 36;
      const [red, green, blue] = g.getImageData(Math.round(c.width / 2 + (x + away * Math.cos(angle)) * k),
        Math.round(c.height / 2 - (y + away * Math.sin(angle)) * k), 1, 1).data;
      return red + green + blue;
    }).sort((a, b) => a - b)[36];
  }, { from, away: moonDistance(0.9) });
  // Earth moves, and the circle must move with it.
  for (let i = 0; i < 3; i++) {
    expect(await light(project('earth', await bar(page), 0.9))).toBeGreaterThan(80);
    expect(await light([0, 0])).toBeLessThan(40);
    await page.clock.runFor(2500);
  }
});

test('a thread is brighter where the body is slow', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await open(page);
  await add(page, 2);
  await expect(figure(page)).toHaveAttribute('data-shown', 'earth moon venus');
  await page.waitForTimeout(200);
  /** The light on the path of Venus, this many bars after each time it is closest. */
  const light = (after: number) => canvas(page).evaluate((c: HTMLCanvasElement, at) => {
    const k = Math.min(c.width, c.height) / 2 / 285 * 0.97, g = c.getContext('2d')!;
    return at.map(([x, y]) => {
      // The middle of the line is somewhere in these few pixels.
      const { data } = g.getImageData(Math.round(c.width / 2 + x * k) - 2, Math.round(c.height / 2 - y * k) - 2, 5, 5);
      return Math.max(...Array.from({ length: 25 }, (_, i) => data[4 * i] + data[4 * i + 1] + data[4 * i + 2]));
    }).sort((a, b) => a - b)[2];
  }, HITS.venus!.map(hit => project('venus', hit + after, 1)));
  const slow = await light(0), fast = await light(0.8);
  expect(fast).toBeGreaterThan(150);
  expect(slow).toBeGreaterThan(fast * 1.5);
});

test('rings spread from Venus, dimmer than its thread', async ({ page }) => {
  await page.clock.install();
  await open(page);
  await add(page, 2);
  await expect(figure(page)).toHaveAttribute('data-shown', 'earth moon venus');
  await page.clock.pauseAt(Date.now() + 60_000);
  const hit = HITS.venus![1];
  /** The light at many places all round the hit, this far from it, in halves of the picture's height. The middle one, by size. */
  const light = (distance: number) => canvas(page).evaluate((c: HTMLCanvasElement, { from: [x, y], away }) => {
    const k = Math.min(c.width, c.height) / 2 / 285 * 0.97, g = c.getContext('2d')!, half = c.height / 2;
    return Array.from({ length: 72 }, (_, i) => {
      const angle = i * Math.PI / 36;
      const [red, green, blue] = g.getImageData(Math.round(c.width / 2 + x * k + away * half * Math.cos(angle)),
        Math.round(half - y * k + away * half * Math.sin(angle)), 1, 1).data;
      return red + green + blue;
    }).sort((a, b) => a - b)[36];
  }, { from: project('venus', hit, 1), away: distance });
  const until = async (time: number) => { while (await bar(page) < time) await page.clock.runFor(100); };

  await until(hit - 0.03);
  const before = await light(0.45);
  await until(hit + 0.15); // the first circle has run 0.45
  const ring = await light(0.45);
  expect(ring).toBeGreaterThan(before + 40);
  expect(ring).toBeLessThan(250);
  await until(hit + 0.52);
  expect(await light(0.45)).toBeLessThan(before + 10);
});

// From the Sun, Mercury goes over the same line 29 times. Drawn too thin, that adds up to white.
test('a thread that repeats stays its own colour', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await open(page);
  await button(page, 'Show all').click();
  await slider(page).fill('1');
  await viewpoint(page, '0.00');
  const points = Array.from({ length: 40 }, (_, i) => project('mercury', 0.03 + i * 0.005, 0));
  const reds = await canvas(page).evaluate((c: HTMLCanvasElement, at) => {
    const k = Math.min(c.width, c.height) / 2 / 530 * 0.97, g = c.getContext('2d')!;
    return at.map(([x, y]) => g.getImageData(Math.round(c.width / 2 + x * k), Math.round(c.height / 2 - y * k), 1, 1).data[0]);
  }, points);
  const middle = reds.sort((a, b) => a - b)[20];
  expect(middle).toBeGreaterThan(15);
  expect(middle).toBeLessThan(100);
});

for (const [density, used] of [[1, 1], [3, 2]] as const) {
  test.describe(`on a screen of density ${density}`, () => {
    test.use({ deviceScaleFactor: density });
    test('resize', async ({ page }) => {
      await page.setViewportSize({ width: 1280, height: 720 });
      await open(page);
      await add(page, 3);
      const sharp = () => canvas(page).evaluate((c: HTMLCanvasElement, scale) =>
        c.width - Math.round(c.getBoundingClientRect().width * scale), used);
      await expect.poll(sharp).toBe(0);
      const wide = (await box(canvas(page))).width;
      await page.setViewportSize({ width: 390, height: 844 });
      await expect.poll(sharp).toBe(0);
      expect((await box(canvas(page))).width).toBeLessThan(wide);
      await expect(figure(page)).toHaveAttribute('data-shown', 'earth moon venus mars');
    });
  });
}

for (const [where, width, fontSize] of [['at 320 px', 320, '100%'], ['with text at 200%', 1280, '200%']] as const) {
  test(`narrow ${where}`, async ({ page }) => {
    await page.setViewportSize({ width, height: 720 });
    await open(page);
    await page.addStyleTag({ content: `html { font-size: ${fontSize} }` });
    const [scrollWidth, clientWidth] = await page.evaluate(() =>
      [document.documentElement.scrollWidth, document.documentElement.clientWidth]);
    expect(scrollWidth).toBeLessThanOrEqual(clientWidth);
    for (const control of [button(page, 'Add the Moon'), button(page, 'Show all'), slider(page)]) {
      const at = await box(control);
      expect(at.x).toBeGreaterThanOrEqual(0);
      expect(at.x + at.width).toBeLessThanOrEqual(clientWidth);
      expect(at.width).toBeGreaterThanOrEqual(44);
      expect(at.height).toBeGreaterThanOrEqual(44);
    }
  });
}

for (const [width, shape] of [[1280, 1.25], [390, 1]] as const) {
  test(`shape at ${width} px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    await open(page);
    const at = await box(canvas(page));
    expect(Math.abs(at.width / at.height - shape)).toBeLessThanOrEqual(0.01);
  });
}

for (const width of [320, 390, 768, 1280]) {
  test(`the page keeps still when the controls appear at ${width} px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    // The page as it is until the script arrives.
    await page.route(/RosetteFigure/, route => route.abort());
    await page.goto(POST);
    await expect(still(page)).toBeVisible();
    await page.evaluate(() => document.fonts.ready);
    await expect(figure(page).getByRole('button')).toHaveCount(0);
    const before = (await box(figure(page))).height;

    await page.unroute(/RosetteFigure/);
    await open(page);
    await page.evaluate(() => document.fonts.ready);
    expect((await box(figure(page))).height).toBe(before);
  });
}

async function expectStillPicture(page: Page) {
  await expect(still(page)).toBeVisible();
  await expect.poll(() => still(page).evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
  await expect(canvas(page)).toHaveCount(0);
  await expect(figure(page).getByRole('button')).toHaveCount(0);
  await expect(figure(page).getByRole('slider')).toHaveCount(0);
  // Nothing under the picture, not even an empty space.
  expect((await box(figure(page))).height - (await box(still(page))).height).toBeLessThan(1);
}

test('no canvas', async ({ page }) => {
  await page.addInitScript(() => { HTMLCanvasElement.prototype.getContext = () => null; });
  const script = page.waitForResponse(/RosetteFigure/);
  await page.goto(POST);
  await reachFigure(page);
  await script;
  await page.waitForTimeout(500);
  await expectStillPicture(page);
});

test.describe('no scripts', () => {
  test.use({ javaScriptEnabled: false });
  test('shows the still picture', async ({ page }) => {
    await page.goto(POST);
    await expectStillPicture(page);
  });
});

test('the controls already say the right thing in the page as it was built', async ({ request }) => {
  const html = await (await request.get(POST)).text();
  for (const text of ['Earth, where we are watching from.', 'Add the Moon', 'Show all']) expect(html).toContain(text);
});

// Firefox puts a slider back where it was when a page is loaded again. The picture would not follow it.
test('a reload starts again with the slider and the picture together', async ({ page }) => {
  await open(page);
  // Only Firefox needs this, and CI has no Firefox, so the cure is checked as well as the effect.
  await expect(slider(page)).toHaveAttribute('autocomplete', 'off');
  await slider(page).fill('1');
  await viewpoint(page, '0.00');
  await page.reload();
  await reachFigure(page);
  await expect(canvas(page)).toHaveAttribute('data-bar', /^\d/);
  await expect(slider(page)).toHaveValue('0');
  await viewpoint(page, '1.00');
});
