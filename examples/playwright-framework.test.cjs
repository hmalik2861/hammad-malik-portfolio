const assert = require('node:assert/strict');
const { after, before, test } = require('node:test');
const { chromium } = require('../.github/qa/node_modules/playwright');
const { openInventory } = require('./playwright-framework/inventory-fixture.cjs');

let browser;
before(async () => {
  browser = await chromium.launch({ channel: process.env.QA_CHROME || undefined });
});
after(async () => {
  await browser?.close();
});

test('Inventory search reports one match and shows its part', async (t) => {
  const { search, results, parts } = await openInventory(t, browser);
  await search.fill('  PRESSURE  ');
  assert.equal(await results.textContent(), '1 matching item');
  assert.deepEqual(await parts.allTextContents(), ['Pressure gauge']);
});

test('Inventory search reports zero matches and restores all parts when cleared', async (t) => {
  const { search, results, parts } = await openInventory(t, browser);
  await search.fill('valve');
  assert.equal(await results.textContent(), '0 matching items');
  assert.equal(await parts.count(), 0);

  await search.clear();
  assert.equal(await results.textContent(), '3 matching items');
  assert.deepEqual(await parts.allTextContents(), ['Pressure gauge', 'Thermal probe', 'Flow meter']);
});
