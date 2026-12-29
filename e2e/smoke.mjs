/**
 * End-to-end smoke test for the playground.
 *
 * Serves the production build the same way GitHub Pages does — under the
 * `/ng-gsap/` base href, with index.html as the 404 fallback — so this also
 * verifies that deep links and the base-href config actually work, not just
 * that the animations run.
 *
 * Run with: yarn e2e   (after `yarn build:lib && yarn build:playground`)
 */
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { chromium } from 'playwright';

const DIST = new URL('../dist/playground/browser/', import.meta.url).pathname;
const BASE_PATH = '/ng-gsap';
const PORT = 4288;

const MIME = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.ico': 'image/x-icon',
  '.svg': 'image/svg+xml',
  '.json': 'application/json',
};

const server = createServer(async (req, res) => {
  const path = decodeURIComponent(new URL(req.url, `http://localhost:${PORT}`).pathname);
  const relative = path.startsWith(BASE_PATH) ? path.slice(BASE_PATH.length) : path;
  const target = normalize(relative === '/' || relative === '' ? '/index.html' : relative);
  // Prerendered routes land at <route>/index.html, which is how static hosts
  // (GitHub Pages included) resolve an extensionless path.
  const candidates = extname(target)
    ? [join(DIST, target)]
    : [join(DIST, target, 'index.html'), join(DIST, target)];

  for (const file of candidates) {
    try {
      const body = await readFile(file);
      res.writeHead(200, { 'content-type': MIME[extname(file)] ?? 'application/octet-stream' });
      res.end(body);
      return;
    } catch {
      // try the next candidate
    }
  }

  {
    // SPA fallback — exactly what pages.yml's 404.html copy does in production
    res.writeHead(200, { 'content-type': 'text/html' });
    res.end(await readFile(join(DIST, 'index.html')));
  }
});

await new Promise((resolve) => server.listen(PORT, resolve));
const BASE = `http://localhost:${PORT}${BASE_PATH}`;

const failures = [];
const consoleErrors = [];

function check(name, condition, detail = '') {
  const ok = Boolean(condition);
  console.log(`${ok ? '  ok  ' : ' FAIL '} ${name}${detail ? ` — ${detail}` : ''}`);
  if (!ok) {
    failures.push(name);
  }
}

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
page.on(
  'console',
  (m) => m.type() === 'error' && consoleErrors.push(`${page.url()} :: ${m.text()}`),
);
page.on('pageerror', (e) => consoleErrors.push(`${page.url()} :: ${e.message}`));

const box = async (selector) => (await page.locator(selector).first().boundingBox()) ?? { x: 0 };
const settle = (ms = 900) => page.waitForTimeout(ms);

try {
  // Every route renders — reached as a deep link, i.e. through the SPA fallback.
  const routes = [
    ['/', 'ng-gsap'],
    ['/docs/getting-started', 'Getting started'],
    ['/docs/api', 'API reference'],
    ['/docs/guides', 'Guides'],
    ['/basic-tween', 'Basic tween'],
    ['/timeline', 'Timeline'],
    ['/context-safe', 'Event handlers'],
    ['/scrubber', 'Two-way scrubber'],
    ['/list', 'Signal-driven list'],
    ['/scroll-progress', 'ScrollTrigger progress'],
    ['/scroll-pin', 'Pinned scroll story'],
    ['/smooth-scroll', 'Smooth scrolling'],
    ['/text-reveal', 'Text reveal'],
    ['/flip-grid', 'Flip grid'],
    ['/svg-draw', 'SVG draw-in'],
    ['/pointer-follow', 'Pointer follower'],
    ['/svg-morph', 'Morph along a path'],
    ['/draggable', 'Drag and throw'],
    ['/observer-sections', 'Swipe sections'],
  ];

  for (const [route, heading] of routes) {
    await page.goto(BASE + route, { waitUntil: 'networkidle' });
    const h1 = await page.locator('h1').first().innerText();
    check(`deep link ${route}`, h1 === heading, `h1="${h1}"`);
  }

  // The box slides out, and slides back rather than snapping back.
  await page.goto(`${BASE}/basic-tween`, { waitUntil: 'networkidle' });
  await settle(900); // let the entrance finish
  const beforeX = (await box('.box')).x;
  await page.locator('.box').click();
  await settle(1200);
  const movedBy = Math.round((await box('.box')).x - beforeX);
  check('basic tween opens', movedBy > 150, `moved ${movedBy}px`);
  await page.locator('.box').click();
  await page.waitForTimeout(120);
  const midway = Math.round((await box('.box')).x - beforeX);
  await settle(1200);
  const closedAt = Math.round((await box('.box')).x - beforeX);
  check(
    'basic tween animates back instead of snapping',
    midway > 20 && Math.abs(closedAt) <= 1,
    `${midway}px mid-way, ${closedAt}px at rest`,
  );

  // Clicked again mid-slide, it turns around from where it is.
  await page.locator('.box').click();
  await page.waitForTimeout(120);
  const [turnedAt, afterTurn] = await page.evaluate(async () => {
    const el = document.querySelector('.box');
    // The middle, because the box also rotates and that changes its outline.
    const x = () => {
      const { left, width } = el.getBoundingClientRect();
      return left + width / 2;
    };
    const frame = () => new Promise((resolve) => window.requestAnimationFrame(resolve));
    const home = el.offsetLeft + el.offsetWidth / 2 + el.offsetParent.getBoundingClientRect().left;
    const before = x() - home;
    el.click();
    await frame();
    await frame();
    return [Math.round(before), Math.round(x() - home)];
  });
  check(
    'basic tween turns around mid-slide without a jump',
    turnedAt > 20 && turnedAt < 200 && Math.abs(afterTurn - turnedAt) < 40,
    `${turnedAt}px, then ${afterTurn}px`,
  );

  // injectGSAP re-runs when a signal it reads changes: a new stagger rebuilds the timeline.
  await page.goto(`${BASE}/timeline`, { waitUntil: 'networkidle' });
  await settle(2500);
  const filled = async () => Number(await page.locator('.progress').getAttribute('aria-valuenow'));
  const finished = await filled();
  await page.locator('input[type=range]').fill('0.3');
  await page.waitForTimeout(250);
  const rebuilt = await filled();
  check(
    'injectGSAP re-runs when a signal it reads changes',
    finished === 1 && rebuilt < 0.9,
    `progress ${finished} → ${rebuilt.toFixed(2)}`,
  );

  // contextSafe handlers really do create tweens.
  await page.goto(`${BASE}/context-safe`, { waitUntil: 'networkidle' });
  await settle(700);
  const chip = page.locator('.chip').first();
  const before = await chip.evaluate((el) => getComputedStyle(el).transform);
  await chip.click();
  await settle();
  const after = await chip.evaluate((el) => getComputedStyle(el).transform);
  check('contextSafe handler animates', before !== after);

  // gsapScrub seeks the timeline, and animationSignals mirrors it back.
  await page.goto(`${BASE}/scrubber`, { waitUntil: 'networkidle' });
  await settle(400);
  const scrubBefore = (await box('.box.a')).x;
  await page.locator('input[type=range]').fill('1');
  await settle(500);
  const scrubbed = Math.round((await box('.box.a')).x - scrubBefore);
  const readout = await page.locator('.readout dd').first().innerText();
  check('gsapScrub seeks the timeline', scrubbed > 150, `moved ${scrubbed}px`);
  check('animationSignals mirrors progress', readout.startsWith('1'), `progress=${readout}`);

  // Enter/leave driven by the list signal.
  await page.goto(`${BASE}/list`, { waitUntil: 'networkidle' });
  await settle(400);
  const initial = await page.locator('.item').count();
  await page.locator('.btn-accent').click();
  await settle();
  const added = await page.locator('.item').count();
  await page.locator('.item .btn').first().click();
  await settle();
  const removed = await page.locator('.item').count();
  check(
    'list enter/leave',
    added === initial + 1 && removed === initial,
    `${initial} → ${added} → ${removed}`,
  );

  // ScrollTrigger genuinely drives signals (this is the bit jsdom cannot test).
  await page.goto(`${BASE}/scroll-progress`, { waitUntil: 'networkidle' });
  await settle(400);
  const textBefore = await page.locator('main').innerText();
  await page.mouse.wheel(0, 1400);
  await settle(600);
  const textAfter = await page.locator('main').innerText();
  check('ScrollTrigger updates signals on scroll', textBefore !== textAfter);

  // Lenis lives exactly as long as the toggle and the page do. It tags <html>
  // with a `lenis` class while running, which makes its lifetime observable.
  await page.goto(`${BASE}/smooth-scroll`, { waitUntil: 'networkidle' });
  await settle(400);
  const lenisRunning = () =>
    page.evaluate(() => document.documentElement.classList.contains('lenis'));
  const startedOnLoad = await lenisRunning();
  await page.locator('.controls .btn').click();
  await settle(300);
  const stoppedByToggle = !(await lenisRunning());
  await page.locator('.controls .btn').click();
  await settle(300);
  const restartedByToggle = await lenisRunning();
  await page.locator('nav a', { hasText: 'Pinned scroll story' }).first().click();
  await settle(600);
  const stoppedOnLeave = !(await lenisRunning());
  check(
    'Lenis follows the toggle and is torn down on navigation',
    startedOnLoad && stoppedByToggle && restartedByToggle && stoppedOnLeave,
    `load=${startedOnLoad} off=${stoppedByToggle} on=${restartedByToggle} leave=${stoppedOnLeave}`,
  );

  // DrawSVGPlugin writes an animating dasharray.
  await page.goto(`${BASE}/svg-draw`, { waitUntil: 'domcontentloaded' });
  await settle(250);
  const dashMid = await page
    .locator('.draw-path')
    .evaluate((el) => getComputedStyle(el).strokeDasharray);
  await settle(1800);
  const dashEnd = await page
    .locator('.draw-path')
    .evaluate((el) => getComputedStyle(el).strokeDasharray);
  check(
    'DrawSVGPlugin draws the path',
    dashMid !== dashEnd && dashMid !== 'none',
    `${dashMid} → ${dashEnd}`,
  );

  // MorphSVG rewrites the outline while MotionPath moves it along the curve.
  await page.goto(`${BASE}/svg-morph`, { waitUntil: 'networkidle' });
  await settle(400);
  const outline = () => page.locator('.shape').getAttribute('d');
  const [outlineBefore, shapeBefore] = [await outline(), await box('.shape')];
  await page.getByRole('button', { name: 'Star' }).click();
  await settle(1500);
  const travelled = Math.round((await box('.shape')).x - shapeBefore.x);
  check(
    'MorphSVG and MotionPath follow the signal',
    (await outline()) !== outlineBefore && travelled > 150,
    `moved ${travelled}px`,
  );

  // A thrown puck lands on the 48px grid, and its position reaches the signal.
  await page.goto(`${BASE}/draggable`, { waitUntil: 'networkidle' });
  await settle(400);
  const puck = await box('.puck');
  await page.mouse.move(puck.x + 24, puck.y + 24);
  await page.mouse.down();
  await page.mouse.move(puck.x + 190, puck.y + 110, { steps: 8 });
  await page.mouse.up();
  await settle(3500);
  const landed = (await page.locator('.readout').innerText()).match(/\d+/g).map(Number);
  check(
    'Draggable snaps to the grid and reports through a signal',
    landed.every((value) => value > 0 && value % 48 === 0),
    landed.join(', '),
  );

  // A drag and a button drive the same signal; one swipe moves one section.
  await page.goto(`${BASE}/observer-sections`, { waitUntil: 'networkidle' });
  await settle(400);
  const stage = await box('.stage');
  await page.mouse.move(stage.x + 400, stage.y + 100);
  await page.mouse.down();
  await page.mouse.move(stage.x + 150, stage.y + 100, { steps: 10 });
  await page.mouse.up();
  await settle(900);
  const afterSwipe = await page.locator('.readout').innerText();
  await page.getByRole('button', { name: 'Next' }).click();
  await settle(900);
  const afterButton = await page.locator('.readout').innerText();
  const lastPanel = Math.round((await page.locator('.panel').nth(2).boundingBox()).x - stage.x);
  check(
    'Observer swipes and buttons drive the sections',
    afterSwipe === '2 / 4' && afterButton === '3 / 4' && Math.abs(lastPanel) <= 1,
    `${afterSwipe} → ${afterButton}, panel offset ${lastPanel}px`,
  );

  // quickTo carries the lead dot to the pointer.
  await page.goto(`${BASE}/pointer-follow`, { waitUntil: 'networkidle' });
  await settle(400);
  const followStage = await box('.example-stage');
  const pointer = { x: followStage.x + 80, y: followStage.y + 60 };
  await page.mouse.move(pointer.x, pointer.y, { steps: 4 });
  await settle(700);
  const dot = await box('.dot');
  const miss = Math.round(
    Math.hypot(dot.x + dot.width / 2 - pointer.x, dot.y + dot.height / 2 - pointer.y),
  );
  check('quickTo follows the pointer', miss <= 2, `${miss}px away`);

  // Flip reorders the grid. Compare the whole order, not just the first tile —
  // a random shuffle can legitimately leave any single position unchanged.
  await page.goto(`${BASE}/flip-grid`, { waitUntil: 'networkidle' });
  await settle(400);
  const tileOrder = () => page.locator('.tile').allInnerTexts();
  const orderBefore = await tileOrder();
  let orderAfter = orderBefore;
  for (let attempt = 0; attempt < 5 && orderAfter.join() === orderBefore.join(); attempt++) {
    await page.locator('button').first().click();
    await settle(900);
    orderAfter = await tileOrder();
  }
  check(
    'Flip reorders the grid',
    orderAfter.join() !== orderBefore.join() && orderAfter.length === orderBefore.length,
    `${orderBefore.join(',')} → ${orderAfter.join(',')}`,
  );

  // Adding glides the others along and fades the new one in; removing fades it out.
  const tiles = page.locator('.tile');
  const count = await tiles.count();
  const second = await box('.tile');
  await page.getByRole('button', { name: 'Add' }).click();
  await page.waitForTimeout(150);
  const adding = {
    count: await tiles.count(),
    opacity: Number(await tiles.first().evaluate((el) => getComputedStyle(el).opacity)),
    moved: Math.round((await tiles.nth(1).boundingBox()).x - second.x),
  };
  await settle(900);
  const slot = Math.round((await tiles.nth(1).boundingBox()).x - second.x);
  check(
    'injectFlip adds a tile',
    adding.count === count + 1 &&
      adding.opacity > 0 &&
      adding.opacity < 1 &&
      adding.moved > 0 &&
      adding.moved < slot,
    `opacity ${adding.opacity.toFixed(2)}, neighbour ${adding.moved}px of ${slot}px`,
  );
  await page.getByRole('button', { name: 'Remove' }).click();
  await page.waitForTimeout(150);
  const leaving = await page.locator('.tile[inert]').count();
  await settle(900);
  check(
    'injectFlip removes a tile',
    leaving === 1 && (await tiles.count()) === count,
    `${leaving} fading out, then ${await tiles.count()} left`,
  );

  // SplitText splits into per-word elements (it adds no classes, hence the tag check).
  await page.goto(`${BASE}/text-reveal`, { waitUntil: 'domcontentloaded' });
  await settle(250);
  const split = await page.evaluate(() => {
    const title = document.querySelector('.hero-title');
    return Array.from(title?.children ?? []).filter((el) => el.tagName === 'DIV').length;
  });
  check('SplitText splits the heading', split > 0, `${split} word nodes`);

  // Pinned ScrollTrigger: the panel must actually pin, and every chapter must
  // get a turn at full opacity without two ever being visible at once.
  //
  // Reached by clicking through the nav, not by deep link. A route transition
  // leaves a transform on the routed view, and any transform makes it the
  // containing block for position: fixed — which silently breaks the pin. Deep
  // linking skips the transition entirely and would miss that.
  await page.goto(`${BASE}/docs/api`, { waitUntil: 'networkidle' });
  await settle(500);
  await page.locator('nav a', { hasText: 'Pinned scroll story' }).first().click();
  await settle(800);

  const pinnedTop = await page.evaluate(() => {
    window.scrollTo(0, 900);
    return new Promise((resolve) =>
      setTimeout(() => {
        const story = document.querySelector('.story');
        resolve({
          top: Math.round(story.getBoundingClientRect().top),
          position: getComputedStyle(story).position,
        });
      }, 250),
    );
  });
  check(
    'pin survives an in-app route transition',
    pinnedTop.position === 'fixed' && pinnedTop.top >= 0 && pinnedTop.top < 200,
    `${pinnedTop.position} at top ${pinnedTop.top}`,
  );
  await page.evaluate(() => window.scrollTo(0, 0));
  await settle(300);
  const chapterCount = await page.locator('.chapter').count();
  const peaks = new Array(chapterCount).fill(0);
  let pinnedSamples = 0;
  let worstOverlap = 0;
  const scrollable = await page.evaluate(
    () => document.documentElement.scrollHeight - window.innerHeight,
  );

  for (let y = 0; y <= scrollable; y += Math.max(40, Math.round(scrollable / 40))) {
    await page.evaluate((value) => window.scrollTo(0, value), y);
    await page.waitForTimeout(40);
    const sample = await page.evaluate(() => {
      const story = document.querySelector('.story');
      const opacities = [...document.querySelectorAll('.chapter')].map((chapter) =>
        Number(getComputedStyle(chapter).opacity),
      );
      return { pinned: getComputedStyle(story).position === 'fixed', opacities };
    });
    sample.opacities.forEach((value, index) => {
      peaks[index] = Math.max(peaks[index], value);
    });
    if (sample.pinned) {
      pinnedSamples++;
    }
    worstOverlap = Math.max(
      worstOverlap,
      Math.abs(sample.opacities.reduce((total, value) => total + value, 0) - 1),
    );
  }
  await page.evaluate(() => window.scrollTo(0, 0));

  check('pinned section actually pins', pinnedSamples > 5, `${pinnedSamples} pinned samples`);
  check(
    'every chapter reaches full opacity',
    peaks.every((peak) => peak > 0.9),
    peaks.map((peak) => peak.toFixed(2)).join(', '),
  );
  check(
    'chapters crossfade without double-exposure',
    worstOverlap < 0.05,
    `worst |sum - 1| = ${worstOverlap.toFixed(3)}`,
  );

  // Route transitions (ng-gsap/router) — this site animates its own navigation.
  await page.goto(`${BASE}/docs/api`, { waitUntil: 'networkidle' });
  await settle(600);
  await page.locator('nav a', { hasText: 'Basic tween' }).first().click();
  // Sampled mid-transition: the incoming view should still be moving.
  await page.waitForTimeout(90);
  const midTransition = await page.evaluate(() => {
    const view = document.querySelector('router-outlet')?.nextElementSibling;
    if (!(view instanceof HTMLElement)) {
      return null;
    }
    const style = getComputedStyle(view);
    return { opacity: Number(style.opacity), transform: style.transform };
  });
  await settle(700);
  const settled = await page.evaluate(() => {
    const view = document.querySelector('router-outlet')?.nextElementSibling;
    return view instanceof HTMLElement ? Number(getComputedStyle(view).opacity) : null;
  });
  check(
    'route transition animates the incoming view',
    midTransition !== null && midTransition.opacity < 1,
    `mid-flight opacity ${midTransition?.opacity}`,
  );
  check('route transition settles at full opacity', settled === 1, `settled at ${settled}`);

  check('no console errors anywhere', consoleErrors.length === 0, consoleErrors.join(' | '));
} finally {
  await browser.close();
  server.close();
}

if (failures.length) {
  console.error(`\n${failures.length} check(s) failed:\n  - ${failures.join('\n  - ')}`);
  process.exit(1);
}
console.log('\nAll e2e checks passed.');
