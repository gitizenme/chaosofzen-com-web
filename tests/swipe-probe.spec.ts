// Temporary: reports what the page receives when a phone swipes on the picture. To be removed.
import { test } from '@playwright/test';

const ways: [string, { sideFirst?: boolean; x?: number; speed?: number; on?: string; wait?: number }][] = [
  ['as in the test', { sideFirst: true }],
  ['as in the test, after a pause', { sideFirst: true, wait: 1500 }],
  ['no sideways swipe first', {}],
  ['straight up', { x: 0 }],
  ['slow', { speed: 200 }],
  ['on the caption', { on: '[data-part=caption]' }],
];
for (const [name, { sideFirst, x = 30, speed = 600, on = '[data-part=canvas]', wait = 0 }] of ways) {
  test(`probe: ${name}`, async ({ browser }, info) => {
    test.skip(info.project.name !== 'light');
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
    const page = await context.newPage();
    await page.goto('/blog/planetary-rosettes/');
    await page.locator('[data-part=canvas]').waitFor();
    await page.getByTestId('rosette').evaluate(f => f.scrollIntoView({ block: 'center', behavior: 'instant' }));
    await page.waitForTimeout(500);
    await page.evaluate(() => {
      const w = window as any, t0 = performance.now();
      w.seen = [];
      for (const e of ['pointerdown', 'pointermove', 'pointerup', 'pointercancel', 'touchstart', 'touchend', 'touchcancel', 'scroll', 'scrollend'])
        addEventListener(e, (v: any) => w.seen.push(`${Math.round(performance.now() - t0)} ${e}${v.clientX === undefined ? '' : ` ${Math.round(v.clientX)},${Math.round(v.clientY)}`}${v.cancelable === false ? '' : ' c'} y${Math.round(scrollY)}`), { capture: true, passive: true });
    });
    const touch = await context.newCDPSession(page);
    const swipe = async (selector: string, xDistance: number, yDistance: number) => {
      const r = (await page.locator(selector).boundingBox())!, began = Date.now();
      await touch.send('Input.synthesizeScrollGesture', { x: r.x + r.width / 2, y: r.y + r.height / 2, xDistance, yDistance, gestureSourceType: 'touch', speed });
      return { at: r, took: Date.now() - began };
    };
    const state = () => page.evaluate(() => {
      const w = window as any;
      return { scrollY, room: document.documentElement.scrollHeight - innerHeight, view: document.querySelector<HTMLElement>('[data-rosette]')!.dataset.viewpoint, seen: w.seen.splice(0) };
    });
    const frames = await page.evaluate(() => new Promise<number>(done => {
      let n = 0;
      const began = performance.now(), next = () => { n++; performance.now() - began > 1000 ? done(n) : requestAnimationFrame(next); };
      next();
    }));
    const said: unknown[] = [{ version: browser.version(), frames, before: (await state()).scrollY }];
    if (sideFirst) {
      said.push({ side: await swipe('[data-part=canvas]', 100, 0), ...(await state()) });
      await page.locator('[data-part=slider]').fill('0');
      await page.waitForTimeout(wait);
    }
    said.push({ up: await swipe(on, x, -250), ...(await state()) });
    await page.waitForTimeout(1500);
    said.push({ later: await state() });
    console.log(`PROBE ${name}: ${JSON.stringify(said)}`);
    await context.close();
  });
}
