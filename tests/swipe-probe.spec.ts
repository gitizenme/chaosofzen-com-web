// Temporary: finds out which browser and page scroll when a phone swipes up. To be removed.
import { test } from '@playwright/test';

const PLAIN = '<!doctype html><meta name="viewport" content="width=device-width"><body style="margin:0;height:5000px">plain';
for (const channel of [undefined, 'chromium'])
  for (const where of ['plain', '/', '/blog/planetary-rosettes/'])
    for (const isMobile of [true, false])
      test(`probe: ${channel ?? 'shell'} ${where} mobile=${isMobile}`, async ({ playwright, baseURL }, info) => {
        test.skip(info.project.name !== 'light');
        const browser = await playwright.chromium.launch({ channel: process.env.PROBE_CHANNEL ?? channel });
        const context = await browser.newContext({ baseURL, viewport: { width: 390, height: 844 }, hasTouch: true, isMobile });
        const page = await context.newPage();
        if (where === 'plain') await page.setContent(PLAIN);
        else await page.goto(where);
        const figure = page.getByTestId('rosette');
        if (await figure.count()) await figure.evaluate(f => f.scrollIntoView({ block: 'center', behavior: 'instant' }));
        await page.waitForTimeout(500);
        const y = () => page.evaluate(() => scrollY), before = await y();
        const touch = await context.newCDPSession(page);
        const moved: number[] = [];
        for (const yDistance of [-250, 250, -250]) {
          const was = await y();
          await touch.send('Input.synthesizeScrollGesture', { x: 195, y: 420, xDistance: 30, yDistance, gestureSourceType: 'touch', speed: 600 });
          await page.waitForTimeout(300);
          moved.push((await y()) - was);
        }
        console.log(`PROBE ${info.title}: ${JSON.stringify({ version: browser.version(), before, moved })}`);
        await browser.close();
      });
