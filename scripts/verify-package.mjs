/**
 * Verifies the package the way a stranger would consume it.
 *
 * Packs dist/ng-gsap, generates a throwaway Angular app, installs the tarball,
 * runs `ng add ng-gsap`, imports all five entry points, and builds. This is the
 * only check that exercises the published exports map, the peer dependency
 * ranges, and the schematic — none of which internal builds can catch, because
 * internally everything resolves through tsconfig path mappings instead.
 *
 * The built app is then opened in a browser, to prove a tween actually runs.
 *
 * Run with: yarn verify:package [angular major]   (after `yarn build:lib`)
 * The major defaults to 22; CI also runs the oldest supported one, 21.
 */
import { execFileSync } from 'node:child_process';
import { createServer } from 'node:http';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const major = process.argv[2] ?? '22';
if (!/^\d+$/.test(major)) {
  throw new Error(`Expected an Angular major version, got "${major}".`);
}

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const workspace = await mkdtemp(join(tmpdir(), 'ng-gsap-verify-'));
// A dedicated cache keeps this independent of the machine's npm cache state.
const env = { ...process.env, npm_config_cache: join(workspace, 'npm-cache') };

const run = (command, args, cwd) =>
  execFileSync(command, args, { cwd, env, stdio: 'inherit', encoding: 'utf-8' });

function step(message) {
  console.log(`\n── ${message}`);
}

/** Serves the built app and checks that injectGSAP and injectFlip really move things. */
async function verifyInBrowser(dist) {
  const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' };
  const server = createServer(async (req, res) => {
    const file = req.url === '/' ? '/index.html' : req.url;
    try {
      const body = await readFile(join(dist, file));
      res.setHeader('content-type', types[extname(file)] ?? 'application/octet-stream');
      res.end(body);
    } catch {
      res.statusCode = 404;
      res.end();
    }
  });
  await new Promise((resolve) => server.listen(0, resolve));
  const browser = await chromium.launch();

  try {
    const page = await browser.newPage();
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    page.on('console', (message) => message.type() === 'error' && errors.push(message.text()));

    await page.goto(`http://localhost:${server.address().port}/`);
    await page.locator('button').first().click();
    await page.waitForTimeout(1500);
    const transform = await page.locator('.box').evaluate((el) => el.style.transform);

    if (!transform.includes('220px')) {
      throw new Error(`The tween did not run: transform is "${transform}"`);
    }

    // Halfway through, all three are there: two on the move and one fading out.
    await page.locator('.swap').click();
    await page.waitForTimeout(200);
    const during = await page.locator('.card').allInnerTexts();
    const moving = await page.locator('.card').first().getAttribute('style');
    await page.waitForTimeout(800);
    const after = await page.locator('.card').allInnerTexts();
    if (during.join() !== 'C,A,B' || !moving?.includes('translate') || after.join() !== 'C,A') {
      throw new Error(`injectFlip did not run: ${during} (${moving}), then ${after}`);
    }

    if (errors.length) {
      throw new Error(`Console errors: ${errors.join(' | ')}`);
    }
    console.log(`   the box moved (${transform}) and the cards swapped, with no console errors`);
  } finally {
    await browser.close();
    server.close();
  }
}

try {
  step('Packing dist/ng-gsap');
  run('npm', ['pack', './dist/ng-gsap', '--pack-destination', workspace], root);
  const { version } = JSON.parse(await readFile(join(root, 'dist/ng-gsap/package.json'), 'utf-8'));
  const tarball = join(workspace, `ng-gsap-${version}.tgz`);

  step(`Generating a fresh Angular ${major} application`);
  run(
    'npx',
    [
      '--yes',
      `@angular/cli@${major}`,
      'new',
      'consumer',
      '--skip-git',
      '--skip-tests',
      '--style=scss',
      '--ssr=false',
      '--defaults',
      '--package-manager=npm',
    ],
    workspace,
  );
  const app = join(workspace, 'consumer');

  step('Installing the tarball');
  run('npm', ['install', tarball], app);

  step('Running the ng-add schematic');
  run('npx', ['ng', 'generate', 'ng-gsap:ng-add', '--plugins', '--defaults'], app);

  const config = await readFile(join(app, 'src/app/app.config.ts'), 'utf-8');
  for (const expected of ['provideGsap', "from 'ng-gsap'", 'ScrollTrigger']) {
    if (!config.includes(expected)) {
      throw new Error(`ng-add did not write ${expected} into app.config.ts`);
    }
  }
  console.log('   ng-add wrote provideGsap() and its imports');

  step('Importing every entry point');
  await writeFile(
    join(app, 'src/app/app.ts'),
    `import { Component, ElementRef, signal, viewChild } from '@angular/core';
import { gsap } from 'gsap';
import { animationSignals, gsapScrub, injectGSAP } from 'ng-gsap';
import { injectFlip } from 'ng-gsap/flip';
import { injectScrollTrigger } from 'ng-gsap/scroll-trigger';
import { advanceGsap, provideGsapTesting } from 'ng-gsap/testing';

// The testing entry point is meant for specs, but the consumer app has none;
// referencing it here still proves the export resolves and type-checks.
export const testingTools = [advanceGsap, provideGsapTesting];

@Component({
  selector: 'app-root',
  template: \`<button (click)="open.set(true)">Open</button>
    <div #container><div class="box"></div></div>
    @for (card of cards(); track card) { <div class="card">{{ card }}</div> }
    <button class="swap" (click)="cards.set(['C', 'A'])">Swap</button>
    <p>{{ scroll.progress() }}{{ playback.isActive() }}{{ progress() }}</p>\`,
})
export class App {
  private container = viewChild.required<ElementRef>('container');
  protected open = signal(false);
  protected cards = signal(['A', 'B', 'C']);
  private timeline = gsap.timeline({ paused: true });
  protected progress = gsapScrub(this.timeline);
  protected playback = animationSignals(this.timeline, { killOnDestroy: false });
  protected scroll = injectScrollTrigger({ trigger: this.container });

  constructor() {
    injectGSAP(() => { gsap.to('.box', { x: this.open() ? 220 : 0 }); }, { scope: this.container });
    injectFlip('.card', () => this.cards(), { duration: 0.5 });
  }
}
`,
  );

  // The generated config's exact shape is the CLI's business. Editing its
  // providers array by string surgery once silently no-op'd, which left this
  // entry point unverified while the script still reported success. A sibling
  // export resolves ng-gsap/router against the published exports map and
  // types regardless of how the CLI lays the file out.
  const appConfig = await readFile(join(app, 'src/app/app.config.ts'), 'utf-8');
  await writeFile(
    join(app, 'src/app/app.config.ts'),
    `${appConfig}
import { provideGsapRouteTransitions } from 'ng-gsap/router';
import { gsap as gsapCore } from 'gsap';

export const routeTransitions = provideGsapRouteTransitions({
  enter: ({ element }) => gsapCore.from(element, { autoAlpha: 0, duration: 0.3 }),
});
`,
  );

  step('Building the consumer application');
  run('npx', ['ng', 'build'], app);

  const { version: angular } = JSON.parse(
    await readFile(join(app, 'node_modules/@angular/core/package.json'), 'utf-8'),
  );
  if (angular.split('.')[0] !== major) {
    throw new Error(`Expected Angular ${major}, but the consumer app installed ${angular}`);
  }

  step('Running the consumer application');
  await verifyInBrowser(join(app, 'dist/consumer/browser'));

  console.log(
    `\nPackage verified on Angular ${angular}: exports map, peer ranges, schematic, all five entry points and live animations.`,
  );
} finally {
  await rm(workspace, { recursive: true, force: true });
}
