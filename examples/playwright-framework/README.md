# Playwright automation framework

Two browser tests exercise a sample warehouse inventory. The reusable fixture gives each test an isolated browser context, serves the HTML through Playwright routing, and fails teardown if the page raised an error. Tests share a browser process and use accessible names and roles to find controls.

From the repository root with Node.js 24 and npm:

```sh
npm ci --prefix .github/qa
npm exec --prefix .github/qa -- playwright install chromium
node --test --test-reporter=spec examples/playwright-framework.test.cjs
```

Expect two passing scenarios. An inventory search finds the pressure gauge even with uppercase input and surrounding whitespace. A search with no matches shows an empty result, and clearing it restores the three parts. The spec reporter prints each scenario with its result and duration.
