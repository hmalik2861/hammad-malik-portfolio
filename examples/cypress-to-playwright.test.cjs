const assert = require('node:assert/strict');
const { test } = require('node:test');
const { chromium } = require('../.github/qa/node_modules/playwright');
const { serveOrders } = require('./cypress-to-playwright/orders-server.cjs');

test('Changes order QA-104 from Pending to Shipped and disables shipping', async (t) => {
  const app = await serveOrders();
  t.after(app.close);
  const browser = await chromium.launch({ channel: process.env.QA_CHROME || undefined });
  t.after(() => browser.close());

  const page = await browser.newPage();
  page.setDefaultTimeout(5000);
  await page.goto(app.baseUrl);
  await page.getByText('QA-104', { exact: true }).waitFor({ state: 'visible' });

  const status = page.getByRole('status', { name: 'Order status' });
  const ship = page.getByRole('button', { name: 'Ship order' });
  assert.equal(await status.textContent(), 'Pending');
  await ship.click();
  assert.equal(await status.textContent(), 'Shipped');
  assert.equal(await ship.isDisabled(), true);
});
