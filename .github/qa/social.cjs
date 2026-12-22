const { chromium } = require('playwright');
const { pathToFileURL } = require('node:url');
const path = require('node:path');
(async () => {
  const browser = await chromium.launch({ channel: process.env.QA_CHROME || undefined });
  try {
    const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
    await page.goto(pathToFileURL(path.resolve(__dirname, 'social.html')).href);
    await page.evaluate(() => Promise.all(Array.from(document.images, (e) => e.decode())));
    await page.screenshot({ path: path.resolve(__dirname, '../../assets/social-preview-v3.png') });
  } finally {
    await browser.close();
  }
})();
