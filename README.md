# ng-gsap

[![npm](https://img.shields.io/npm/v/ng-gsap?color=brightgreen&label=npm)](https://www.npmjs.com/package/ng-gsap)
[![CI](https://github.com/grynyk/ng-gsap/actions/workflows/ci.yml/badge.svg)](https://github.com/grynyk/ng-gsap/actions/workflows/ci.yml)
[![license](https://img.shields.io/badge/license-MIT-7c4dff)](https://github.com/grynyk/ng-gsap/blob/main/LICENSE)

**[GSAP](https://gsap.com) for Angular, driven by signals.** Read a signal in your animation and it
re-runs when that signal changes. Cleanup and SSR are sorted.

```bash
ng add ng-gsap
```

```ts
injectGSAP(() => {
  this.cards(); // read it, and this re-runs when it changes
  gsap.from('.card', { y: 24, autoAlpha: 0, stagger: 0.05 });
}, { scope: this.list });
```

Works with Angular 21+ and gsap 3.12+.

- **[Docs and live examples](https://grynyk.github.io/ng-gsap/)**
- **[Full README](projects/ng-gsap/README.md)**, the one on [npm](https://www.npmjs.com/package/ng-gsap)
- **[Changelog](CHANGELOG.md)**

*Keywords: Angular GSAP, gsap/angular, ng-gsap, ngx-gsap.*

## Hacking on it

You need Node.js LTS and Yarn, which comes with Corepack. Stick to Yarn here, not npm or pnpm.

```bash
corepack enable
yarn install
yarn build:lib    # do this first: the docs site uses the built library
yarn start        # docs site on http://localhost:4200
```

Changed the library? Run `yarn build:lib` again, or keep `yarn watch` going.

| Before you push | What it checks |
| --- | --- |
| `yarn lint` and `yarn format:check` | Code style |
| `yarn test` | Library logic, in jsdom |
| `yarn test:browser` | The same tests in Chromium, where ScrollTrigger really runs |
| `yarn test:playground` | The docs site |
| `yarn build:playground` | Builds the site. The next two need it |
| `yarn verify:ssr` | Server output is clean |
| `yarn e2e` | Animations move in a real browser |
| `yarn verify:package` | The package installs and runs in a fresh app. Add `21` to test Angular 21 |

Three workflows run for you: `ci.yml` checks pushes to `main` and PRs, `pages.yml` deploys the docs from `main`,
and `release.yml` publishes to npm when you push a `v*` tag.

Sending a PR? Read [CONTRIBUTING.md](CONTRIBUTING.md) first. It covers scope, releases and the GSAP
quirks that will bite you.

## License

MIT, see [LICENSE](LICENSE).
