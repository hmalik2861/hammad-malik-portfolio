const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium, firefox, webkit } = require('playwright');
const { parse } = require('parse5');
const { PNG } = require('pngjs');
const jsQR = require('jsqr');
const root = path.resolve(__dirname, '../..');
const read = (f) => fs.readFileSync(path.join(root, f));
const site = 'https://hammadmalik.dev/';
const target = 'https://formsubmit.co/ajax/hammad2861@gmail.com';
const engine = process.env.QA_BROWSER || 'chromium';
const base = 'https://portfolio.test/';
let browser;
test.before(async () => {
  browser = await { chromium, firefox, webkit }[engine].launch({
    channel: engine === 'chromium' ? process.env.QA_CHROME || undefined : undefined,
  });
});
test.after(async () => {
  await browser?.close();
});

// A virtual site with no network passthrough. Even native POSTs cannot leave the test browser.
async function open(t, options = {}, responder, gate) {
  const page = await browser.newPage({
    viewport: { width: 1440, height: 900 },
    reducedMotion: 'reduce',
    serviceWorkers: 'block',
    ...options,
  });
  const problems = [],
    posts = [];
  page.on('pageerror', (e) => problems.push(e.message));
  page.on('console', (m) => {
    if (
      /violat.*content security|blocked by content security|refused to (load|execute)/i.test(m.text())
    )
      problems.push(m.text());
  });
  page.setDefaultTimeout(5000);
  await page.context().route('**/*', async (r) => {
    const req = r.request(),
      url = new URL(req.url());
    if (req.method() === 'POST') {
      if (req.url() === base + 'api/contact') {
        if (gate) return gate(r);
        assert.doesNotMatch(req.postData(), /name="_captcha"/);
        return r.fulfill({ json: { validated: true } });
      }
      posts.push(req.url());
      if (req.url() === target && responder) return responder(r, posts);
      problems.push('Unexpected submission: ' + req.url());
      return r.abort();
    }
    if (req.method() === 'OPTIONS' && req.url() === target)
      return r.fulfill({
        status: 204,
        headers: {
          'Access-Control-Allow-Origin': '*',
          'Access-Control-Allow-Headers': '*',
          'Access-Control-Allow-Methods': 'POST',
        },
      });
    if (req.method() === 'GET' && url.origin === new URL(base).origin) {
      const key = url.pathname === '/' ? 'index.html' : url.pathname.slice(1);
      if (/^(index\.html|script\.js|styles\.css|site\.webmanifest|assets\/[\w.-]+)$/.test(key))
        return r.fulfill({ path: path.join(root, key) });
    }
    problems.push('Unexpected network request: ' + url.href);
    return r.abort();
  });
  t.after(async () => {
    await page.context().close();
    assert.deepEqual(problems, []);
  });
  await page.goto(base);
  return { page, posts };
}

test('HTML parses, links resolve, social metadata, domain, QR and PDF agree', async (t) => {
  const errors = [];
  parse(read('index.html').toString(), { onParseError: (e) => errors.push(e.code) });
  assert.deepEqual(errors, []);
  assert.equal(read('CNAME').toString().trim(), 'hammadmalik.dev');
  assert.equal(read('assets/Hammad-Malik-Resume.pdf').subarray(0, 5).toString(), '%PDF-');
  const { page } = await open(t);
  const problems = await page.evaluate(() => {
    const errors = [];
    const ids = Array.from(document.querySelectorAll('[id]'), (e) => e.id);
    if (new Set(ids).size !== ids.length) errors.push('duplicate id');
    for (const a of document.links) {
      if (a.hash && !ids.includes(a.hash.slice(1))) errors.push(a.href);
      if (a.target === '_blank' && !a.relList.contains('noreferrer')) errors.push('opener ' + a.href);
    }
    if (document.querySelectorAll('h1').length !== 1) errors.push('headings');
    JSON.parse(document.querySelector('script[type="application/ld+json"]').textContent);
    return errors;
  });
  assert.deepEqual(problems, []);
  assert.equal(await page.locator('link[rel=canonical]').getAttribute('href'), site);
  assert.equal(await page.locator('[property="og:url"]').getAttribute('content'), site);
  const card = await page.locator('[property="og:image"]').getAttribute('content');
  assert.equal(await page.locator('[name="twitter:image"]').getAttribute('content'), card);
  assert.ok(card.startsWith(site + 'assets/'));
  assert.equal(await page.locator('#contact-form').getAttribute('data-form-endpoint'), target);
  assert.equal(await page.locator('#contact-form').getAttribute('action'), '/api/contact');
  assert.equal(await page.locator('a[href="mailto:hammad2861@gmail.com"]').count(), 4);
  assert.equal(await page.locator('.story').count(), 2);
  for (const key of [card.slice(site.length), 'assets/qr-hammadmalik-dev.png']) {
    const { data, width, height } = PNG.sync.read(read(key));
    if (key.includes('preview')) assert.deepEqual([width, height], [1200, 630]);
    assert.equal(jsQR(new Uint8ClampedArray(data), width, height)?.data, site);
  }
});
test('all sections track scroll, back to top and mobile keyboard work', async (t) => {
  const { page } = await open(t);
  assert.equal(await page.locator('#insights, a[href$="#insights"]').count(), 0);
  assert.match(await page.locator('#certifications + #contact .kicker').innerText(), /^05\s+Contact$/i);
  for (const id of [
    'work',
    'experience',
    'skills',
    'education',
    'certifications',
    'contact',
  ]) {
    await page.locator('.desktop-nav a[href="#' + id + '"]').click();
    await page.waitForSelector('.desktop-nav a[href="#' + id + '"][aria-current="location"]');
    assert.ok(
      await page.locator('#' + id + ' h2').evaluate((e) => e.getBoundingClientRect().top >= 60),
    );
  }
  for (const s of [
    '.desktop-nav a[href="#home"]',
    '.site-header .brand',
    '.footer-links a[href="#home"]',
  ]) {
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    await page.locator(s).click();
    await page.waitForFunction(() => window.scrollY === 0);
  }
  await page.setViewportSize({ width: 390, height: 844 });
  const toggle = page.locator('.menu-toggle');
  await toggle.click();
  await page.keyboard.press('Escape');
  assert.equal(await page.locator('.menu').evaluate((e) => e.open), false);
  assert.ok(await toggle.evaluate((e) => document.activeElement === e));
  await toggle.click();
  await page.locator('.mobile-nav [href="#contact"]').click();
  assert.equal(await page.locator('.menu').evaluate((e) => e.open), false);
  assert.ok(await page.evaluate(() => window.scrollY > 1000));
  await page.locator('.footer-links a[href="#home"]').click();
  await page.waitForFunction(() => window.scrollY === 0);
});
test('18 responsive widths and first screen actions', async (t) => {
  const { page } = await open(t);
  for (const width of [
    320, 360, 375, 390, 414, 540, 541, 600, 760, 761, 768, 820, 960, 961, 1024, 1121, 1280, 1440,
  ]) {
    await page.setViewportSize({ width, height: 844 });
    const size = await page.evaluate(() => [
      innerWidth,
      document.documentElement.scrollWidth,
      document.querySelector('.button-secondary').getBoundingClientRect().bottom,
    ]);
    assert.equal(size[0], size[1], JSON.stringify(size));
    if (width <= 540) assert.ok(size[2] < 844, JSON.stringify(size));
  }
  for (const width of [390, 1440]) {
    await page.setViewportSize({ width, height: 844 });
    for (const selector of ['h1', 'a.button-primary[href="#contact"]', 'a.button-secondary']) {
      const element = page.locator(selector);
      assert.ok(await element.isVisible(), selector);
      const bounds = await element.boundingBox();
      assert.ok(bounds.y >= 0 && bounds.y + bounds.height <= 844, `${selector} at ${width}px`);
    }
  }
  await page.evaluate(() => (document.documentElement.style.fontSize = '200%'));
  for (const width of [320, 390, 600, 768, 1024, 1280]) {
    await page.setViewportSize({ width, height: 850 });
    const layout = await page.evaluate(() => ({
      width: document.documentElement.scrollWidth,
      overflow: [...document.querySelectorAll('body *')]
        .filter((el) => el.getBoundingClientRect().right > innerWidth + 1)
        .map((el) => el.className || el.tagName),
    }));
    assert.equal(layout.width, width, JSON.stringify(layout));
    assert.ok(await page.locator('.menu-toggle').isVisible());
  }
});
test('content, links and menu work without scripts', async (t) => {
  const { page } = await open(t, {
    javaScriptEnabled: false,
    reducedMotion: 'no-preference',
    viewport: { width: 390, height: 844 },
  });
  assert.equal(
    await page.locator('body').evaluate((e) => getComputedStyle(e).backgroundColor),
    'rgb(14, 20, 32)',
  );
  for (const sel of [
    'h1',
    '.hero-portrait-col',
    '.story',
    '.stats-section',
    '.contact-copy',
    '#contact-form',
    '.button-secondary',
  ]) {
    const el = page.locator(sel).first();
    assert.ok(await el.isVisible(), sel);
    assert.equal(
      await el.evaluate((e) => {
        while (e) {
          if (getComputedStyle(e).opacity === '0') return false;
          e = e.parentElement;
        }
        return true;
      }),
      true,
    );
  }
  assert.match(await page.locator('.stats-grid').textContent(), /10\+/);
  assert.equal(await page.locator('a[href="mailto:hammad2861@gmail.com"]').count(), 4);
  assert.match(await page.locator('.email-address').textContent(), /hammad2861@gmail\.com/);
  await page.locator('.menu-toggle').click();
  assert.ok(await page.locator('.mobile-nav a').first().isVisible());
  await page.locator('.mobile-nav [href="#experience"]').click();
  await page.waitForURL(base + '#experience');
  // The page has no script timers. Poll from Node until native smooth scrolling settles.
  const heading = page.locator('#experience h2');
  const uncovered = () =>
    heading.evaluate((title) => {
      const box = title.getBoundingClientRect();
      return (
        box.top >= 0 &&
        box.top < 200 &&
        title.contains(document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2))
      );
    });
  const deadline = Date.now() + 5000;
  while (Date.now() < deadline && !(await uncovered())) {
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  assert.ok(await uncovered(), 'The opened menu must not cover Experience');
});
test('dark is the default and explicit theme choices persist', async (t) => {
  const { page } = await open(t, { colorScheme: 'light' });
  const toggle = page.locator('button.theme-toggle');
  const html = page.locator('html');
  const checkTheme = async (theme) => {
    const dark = theme === 'dark';
    assert.equal(await html.getAttribute('data-theme'), theme);
    assert.equal(await toggle.getAttribute('aria-pressed'), String(dark));
    assert.equal(
      await page.locator('meta[name="theme-color"]').getAttribute('content'),
      dark ? '#0e1420' : '#fafbf9',
    );
    assert.equal(
      await page.locator('body').evaluate((e) => getComputedStyle(e).backgroundColor),
      dark ? 'rgb(14, 20, 32)' : 'rgb(250, 251, 249)',
    );
  };

  await checkTheme('dark');
  await toggle.click();
  await checkTheme('light');
  await page.reload();
  await checkTheme('light');
  await toggle.click();
  await checkTheme('dark');
  await page.reload();
  await checkTheme('dark');
});

test('case study disclosures work with the keyboard and editorial content is present', async (t) => {
  const { page } = await open(t);
  const stories = page.locator('.story');
  assert.equal(await stories.count(), 2);
  for (const story of await stories.all()) {
    const details = story.locator('details');
    const summary = details.locator(':scope > summary');
    assert.equal(await details.evaluate((e) => e.open), false);
    await summary.press('Enter');
    assert.equal(await details.evaluate((e) => e.open), true);

    const illustration = story.locator('img');
    await illustration.scrollIntoViewIfNeeded();
    assert.ok(
      await illustration.evaluate(async (image) => {
        await image.decode();
        return image.complete && image.naturalWidth > 0;
      }),
    );

    await summary.press('Space');
    assert.equal(await details.evaluate((e) => e.open), false);
  }
  assert.equal(await page.locator('.experience-item').count(), 7);
  assert.deepEqual(
    (await page.locator('#work .story .meta span:first-child').allTextContents()).map((s) => s.trim()),
    ['Uhlmann Pac-Systeme', 'CloudPlex'],
  );
  assert.equal(await stories.nth(1).locator('img').getAttribute('src'), 'assets/cloud-deployment.svg');
  for (const name of ['Hays', 'trackle GmbH']) {
    assert.ok(await page.locator('.experience-item h3').filter({ hasText: name }).count());
  }
  assert.equal(await page.locator('#about').count(), 1);
  assert.equal(await page.locator('#values').count(), 1);
});
const fill = async (p) => {
  for (const [id, value] of Object.entries({
    name: 'Local tester',
    email: 'qa@example.com',
    subject: 'Offline',
    message: 'My draft',
  }))
    await p.locator('#' + id).fill(value);
};
const send = (p) => p.locator('.form-submit').click();
const fake = (r, json, status = 200) =>
  r.fulfill({ status, json, headers: { 'Access-Control-Allow-Origin': '*' } });
test('blank fields, whitespace and malformed email stay local', async (t) => {
  const { page, posts } = await open(t);
  // The live region must already be exposed when the first status arrives.
  assert.equal(await page.getByRole('status').count(), 1);
  await send(page);
  assert.equal(await page.evaluate(() => document.activeElement.id), 'name');
  await fill(page);
  await page.locator('#email').fill('bad');
  await send(page);
  assert.equal(await page.evaluate(() => document.activeElement.id), 'email');
  await fill(page);
  await page.locator('#message').fill('   ');
  await send(page);
  assert.equal(await page.evaluate(() => document.activeElement.id), 'message');
  assert.equal(posts.length, 0);
});
for (const [name, reply, success] of [
  ['accepted boolean', (r) => fake(r, { success: true }), true],
  ['accepted string', (r) => fake(r, { success: 'true' }), true],
  ['negative 200', (r) => fake(r, { success: 'false' }), false],
  ['missing confirmation', (r) => fake(r, {}), false],
  [
    'invalid JSON',
    (r) => r.fulfill({ status: 200, body: 'broken', headers: { 'Access-Control-Allow-Origin': '*' } }),
    false,
  ],
  ['server error', (r) => fake(r, { success: true }, 500), false],
  ['network failure', (r) => r.abort(), false],
]) {
  test('form handles ' + name + ' exactly once', async (t) => {
    const { page, posts } = await open(t, {}, reply);
    await fill(page);
    await send(page);
    await page.waitForFunction(() =>
      /accepted|unconfirmed/.test(document.querySelector('#form-status').textContent),
    );
    assert.equal(await page.locator('#message').inputValue(), success ? '' : 'My draft');
    assert.equal(await page.locator('.recovery').isVisible(), !success);
    assert.equal(await page.locator('.form-submit').isEnabled(), true);
    assert.deepEqual(posts, [target]);
  });
}
test('slow response blocks a second submission and times out safely', async (t) => {
  const { page, posts } = await open(t, {}, async () => {});
  await page.clock.install();
  await fill(page);
  await send(page);
  await page.waitForFunction(() => document.querySelector('.form-submit').disabled);
  await page.keyboard.press('Enter');
  await page.locator('form').evaluate((f) => f.requestSubmit());
  await page.clock.fastForward(9000);
  assert.match(await page.locator('#form-status').textContent(), /waiting/);
  await page.clock.fastForward(121_000);
  await page.waitForSelector('.copy-draft');
  assert.deepEqual(posts, [target]);
  assert.equal(await page.locator('#message').inputValue(), 'My draft');
  await send(page); // Playwright dismisses the explicit retry confirmation.
  assert.deepEqual(posts, [target]);
});
test('only an explicitly confirmed retry resends a retained draft', async (t) => {
  const { page, posts } = await open(t, {}, (r, requests) =>
    fake(r, { success: requests.length === 2 }),
  );
  await fill(page);
  await send(page);
  await page.waitForSelector('.copy-draft');
  await send(page); // Dismissing the prompt keeps the same draft.
  assert.deepEqual(posts, [target]);
  assert.equal(await page.locator('#message').inputValue(), 'My draft');
  page.once('dialog', (prompt) => prompt.accept());
  await send(page);
  await page.waitForSelector('form.is-success');
  assert.deepEqual(posts, [target, target]);
  assert.equal(await page.locator('#message').inputValue(), '');
});
test('automated accessibility checks on desktop and phone in both themes', async (t) => {
  const { page } = await open(t, { colorScheme: 'light' });
  await page.evaluate(require('axe-core').source);
  for (const width of [1280, 390]) {
    await page.setViewportSize({ width, height: 844 });
    const toggle = page.locator('button.theme-toggle');
    for (const theme of ['light', 'dark']) {
      const pressed = String(theme === 'dark');
      if ((await toggle.getAttribute('aria-pressed')) !== pressed) await toggle.click();
      const failures = await page.evaluate(async () => {
        const r = await axe.run(document, {
          runOnly: {
            type: 'tag',
            values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'],
          },
        });
        return r.violations.map((v) => [v.id, v.nodes.slice(0, 4).map((n) => n.target)]);
      });
      assert.deepEqual(failures, [], `${theme} at ${width}px: ${JSON.stringify(failures)}`);
    }
  }
});

test('mobile menu follows the CSS breakpoint and the phone loads a small portrait', async (t) => {
  const { page } = await open(t, { viewport: { width: 390, height: 844 } });
  assert.match(
    await page.locator('.portrait img').evaluate((i) => i.currentSrc),
    /portrait-160\.webp$/,
  );
  await page.locator('.menu-toggle').click();
  await page.setViewportSize({ width: 1280, height: 844 });
  await page.waitForFunction(() => !document.querySelector('.menu').open);
  await page.setViewportSize({ width: 390, height: 844 });
  assert.equal(await page.locator('.mobile-nav').isVisible(), false);
});
test('Copy draft exposes all four fields if clipboard permission is denied', async (t) => {
  const { page, posts } = await open(t, {}, (r) => fake(r, {}, 502));
  await page.evaluate(() =>
    Object.defineProperty(navigator, 'clipboard', { value: undefined, configurable: true }),
  );
  await fill(page);
  await send(page);
  await page.locator('.copy-draft').click();
  const box = page.locator('.draft-fallback');
  const draft = await box.inputValue();
  for (const field of ['Local tester', 'qa@example.com', 'Offline', 'My draft'])
    assert.ok(draft.includes(field));
  assert.ok(await box.evaluate((e) => e.selectionStart === 0 && e.selectionEnd === e.value.length));
  await page.locator('#subject').fill('Edited');
  assert.equal(await box.isVisible(), false);
  assert.deepEqual(posts, [target]);
});
test('a rate-limited retry preserves the prior duplicate-send warning', async (t) => {
  const { page, posts } = await open(t, {}, (r, requests) =>
    fake(r, { success: false }, requests.length === 1 ? 502 : 429),
  );
  await fill(page);
  await send(page);
  await page.locator('.copy-draft').waitFor();
  page.once('dialog', (dialog) => dialog.accept());
  await send(page);
  await page.getByText(/Wait a minute/).waitFor();
  let warned = false;
  page.once('dialog', (dialog) => {
    warned = true;
    return dialog.dismiss();
  });
  await send(page);
  assert.ok(warned);
  assert.deepEqual(posts, [target, target]);
});
test('rate limit retains the draft and explains how to retry', async (t) => {
  const { page, posts } = await open(t, {}, (r) => fake(r, { success: false }, 429));
  await fill(page);
  await send(page);
  await page.locator('.copy-draft').waitFor();
  assert.match(await page.locator('#form-status').innerText(), /Wait a minute/);
  assert.equal(await page.locator('#message').inputValue(), 'My draft');
  assert.deepEqual(posts, [target]);
});

for (const [reason, response] of [
  ['rate limit', { status: 429 }],
  ['validation failure', { status: 400 }],
  ['unexpected JSON', { json: { success: true } }],
  ['temporary error', { status: 503 }],
]) {
  test('validation stops delivery on ' + reason, async (t) => {
    const { page, posts } = await open(t, {}, undefined, (r) => r.fulfill(response));
    await fill(page);
    await send(page);
    await page.locator('.copy-draft').waitFor();
    assert.equal(await page.locator('#message').inputValue(), 'My draft');
    assert.deepEqual(posts, []);
  });
}
