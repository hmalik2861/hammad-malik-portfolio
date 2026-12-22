const { chromium } = require('playwright');
const path = require('node:path');
const root = path.resolve(__dirname, '../..');
(async () => {
  const browser = await chromium.launch({ channel: process.env.QA_CHROME || undefined });
  try {
    const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
    await page.route('**/*', (r) => {
      const u = new URL(r.request().url());
      if (u.origin !== 'https://preview.test') return r.abort();
      if (u.pathname === '/') return r.fulfill({ path: path.join(__dirname, 'social.html') });
      if (/^\/assets\/[\w.-]+\.(svg|png|jpg|woff2)$/.test(u.pathname))
        return r.fulfill({ path: path.join(root, u.pathname) });
      return r.abort();
    });
    await page.goto('https://preview.test/');
    await page.evaluate(async () => {
      await document.fonts.ready;
      await Promise.all([...document.images].map((e) => e.decode()));
      if ([...document.fonts].some((f) => f.status !== 'loaded'))
        throw Error('Missing social card font');
    });
    await page.screenshot({ path: path.join(root, 'assets/social-preview-v5.png') });
  } finally {
    await browser.close();
  }
})();
