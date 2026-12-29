# Reviewers — launch it, screenshot it, play it, fix it, loop

15 reviewer agents (02:17 HKT order): each actually launches WEB-AC headless, screenshots
their area, compares against `recon/` reference, fixes mismatches in code, re-screenshots,
minimum 3 iterations or until no visible mismatch remains.

## Harness
`qa/reviewers/harness.mjs` (puppeteer-core in `qa-tools/`, headless shell, SwiftShader WebGL).
Proof: `node qa/reviewers/harness.mjs --prove qa/reviewers/harness-proof-menu.png`

```js
import { launchGame, clickText, shot, sleep, holdKeys, fps, gameState } from './harness.mjs';
const s = await launchGame();            // flock + RAM gate inside; queues if busy
await clickText(s.page, 'Quick Drive');
await shot(s.page, 'qa/reviewers/main-menu/iter1.png');
console.log(s.errors, await gameState(s.page));
await s.close();                          // ALWAYS, promptly
```

Rules: one browser at a time (flock `/tmp/webac-browser.lock` enforced by harness),
RAM gate 350MiB, 1280×720 dsf=1, claim files in CLAIMS.md before editing, no git in
reviewers, original assets only. Output per area: `qa/reviewers/<area>/iter<N>.png` +
`REPORT.md`. Navigation: real clicks/keys first; `window.__webac` API only as fallback,
and a broken UI path is itself a bug to fix.
