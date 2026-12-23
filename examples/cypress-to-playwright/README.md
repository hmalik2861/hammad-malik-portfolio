# Cypress to Playwright migration

The [Cypress spec](cypress/e2e/ship-order.cy.js) and [Playwright test](../cypress-to-playwright.test.cjs) exercise the same order workflow in a sample app. Both check that shipping order QA-104 changes its status from Pending to Shipped and disables the shipping button. Each runner starts the same local server on an available port. Reloading the page resets the order.

The Cypress spec selects elements with `data-cy` attributes and uses chained assertions. The Playwright test awaits actions and looks up the status and button by accessible role and name. The sample updates the status synchronously during the click.

Run Playwright from the repository root with Node.js 24 and npm:

```sh
npm ci --prefix .github/qa
npm exec --prefix .github/qa -- playwright install chromium
node --test --test-reporter=spec examples/cypress-to-playwright.test.cjs
```

Run the Cypress spec from the repository root:

```sh
npm ci --prefix examples/cypress-to-playwright
npm test --prefix examples/cypress-to-playwright
```

Expect one passing scenario in each runner. The Cypress install downloads the pinned version's bundled Electron binary. On Linux, the host also needs the system libraries required by Cypress.
