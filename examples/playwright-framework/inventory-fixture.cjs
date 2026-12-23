const assert = require('node:assert/strict');
const path = require('node:path');

async function openInventory(test, browser) {
  const context = await browser.newContext({ serviceWorkers: 'block' });
  const pageErrors = [];
  test.after(async () => {
    await context.close();
    assert.deepEqual(pageErrors, [], 'The inventory page raised a browser error');
  });

  const url = 'https://inventory.test/';
  await context.route('**/*', (route) => {
    if (route.request().url() === url && route.request().method() === 'GET') {
      return route.fulfill({ path: path.join(__dirname, 'inventory.html') });
    }
    return route.abort();
  });

  const page = await context.newPage();
  page.on('pageerror', (error) => pageErrors.push(error.message));
  page.setDefaultTimeout(5000);
  await page.goto(url);

  return {
    search: page.getByRole('searchbox', { name: 'Search inventory' }),
    results: page.getByRole('status'),
    parts: page.getByRole('rowheader'),
  };
}

module.exports = { openInventory };
