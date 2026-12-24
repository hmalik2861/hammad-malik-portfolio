const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { parse } = require('parse5');
const { chromium, firefox, webkit } = require('playwright');

const root = path.resolve(__dirname, '../..');
const site = 'https://hammadmalik.dev/';
const origin = new URL(site).origin;
const virtual = 'https://portfolio.test';
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8');
const attr = (node, name) => node.attrs?.find((a) => a.name === name)?.value;
function walk(node) {
  return [node, ...(node.childNodes || []).flatMap(walk)];
}
function contents(node) {
  return node.nodeName === '#text' ? node.value : (node.childNodes || []).map(contents).join('');
}
function documentFor(file) {
  const errors = [];
  const nodes = walk(parse(read(file), { onParseError: (e) => errors.push(e.code) }));
  assert.deepEqual(errors, [], file + ' HTML parse errors');
  return nodes;
}
function sitemapURLs() {
  const xml = read('sitemap.xml');
  assert.match(xml, /<urlset\b[^>]*xmlns=["']http:\/\/www\.sitemaps\.org\/schemas\/sitemap\/0\.9["']/);
  assert.match(xml, /<\/urlset>\s*$/);
  const urls = [...xml.matchAll(/<url\b[^>]*>\s*<loc>([^<]+)<\/loc>[\s\S]*?<\/url>/g)].map((m) =>
    m[1].trim(),
  );
  assert.equal(new Set(urls).size, urls.length, 'duplicate sitemap URL');
  const slugs = ['existing', 'new'].flatMap((file) =>
    JSON.parse(read('.github/site/' + file + '.json')).map((a) => a.slug),
  );
  assert.deepEqual(urls, [site, ...slugs.map((slug) => site + 'insights/' + slug + '/')]);
  assert.ok(urls.includes(site));
  for (const url of urls.filter((u) => u !== site)) {
    assert.match(url, /^https:\/\/hammadmalik\.dev\/insights\/[a-z0-9]+(?:-[a-z0-9]+)*\/$/);
  }
  return urls;
}
function fileFor(url) {
  return new URL(url).pathname.replace(/^\//, '') + 'index.html';
}
function schemaNodes(value) {
  if (Array.isArray(value)) return value.flatMap(schemaNodes);
  if (!value || typeof value !== 'object') return [];
  return [value, ...schemaNodes(value['@graph'])];
}
function hasType(node, type) {
  return [node?.['@type']].flat().includes(type);
}

test('robots and sitemap advertise all published canonical pages', () => {
  const robots = read('robots.txt');
  assert.match(robots, /^Sitemap:\s*https:\/\/hammadmalik\.dev\/sitemap\.xml\s*$/im);
  for (const url of sitemapURLs()) assert.ok(fs.existsSync(path.join(root, fileFor(url))), url);
});

test('each page has unique metadata, valid structured data and resolvable local links', () => {
  const linksByPage = new Map();
  const titles = new Set(),
    descriptions = new Set();
  for (const url of sitemapURLs()) {
    const file = fileFor(url);
    const nodes = documentFor(file);
    const tags = (name) => nodes.filter((n) => n.tagName === name);
    const meta = (key) =>
      tags('meta').filter((n) => attr(n, 'name') === key || attr(n, 'property') === key);
    const oneMeta = (key) => {
      assert.equal(meta(key).length, 1, file + ' ' + key);
      const value = attr(meta(key)[0], 'content');
      assert.ok(value?.trim(), file + ' empty ' + key);
      return value;
    };
    assert.equal(tags('title').length, 1);
    const title = contents(tags('title')[0]).trim();
    const description = oneMeta('description');
    assert.ok(title && !titles.has(title), file + ' duplicate or empty title');
    assert.ok(!descriptions.has(description), file + ' duplicate description');
    titles.add(title);
    descriptions.add(description);
    const canonical = tags('link').filter((n) => attr(n, 'rel') === 'canonical');
    assert.equal(canonical.length, 1, file);
    assert.equal(attr(canonical[0], 'href'), url);
    assert.equal(oneMeta('og:url'), url);
    assert.equal(oneMeta('twitter:url'), url);
    assert.equal(oneMeta('author'), 'Hammad Malik');
    assert.match(oneMeta('robots'), /^index, follow$/);
    for (const prefix of ['og', 'twitter']) {
      assert.equal(oneMeta(prefix + ':title'), title);
      assert.equal(oneMeta(prefix + ':description'), description);
      const image = new URL(oneMeta(prefix + ':image'));
      assert.equal(image.origin, origin);
      assert.ok(fs.existsSync(path.join(root, image.pathname.slice(1))));
    }
    assert.equal(tags('h1').length, 1, file + ' h1 count');
    const scripts = tags('script').filter((n) => attr(n, 'type') === 'application/ld+json');
    assert.ok(scripts.length, file + ' structured data missing');
    const schemas = scripts.flatMap((n) => schemaNodes(JSON.parse(contents(n))));
    if (url === site) {
      const profile = schemas.find((n) => hasType(n, 'ProfilePage'));
      assert.ok(profile && hasType(profile.mainEntity, 'Person'), 'ProfilePage with Person');
      assert.equal(profile.mainEntity['@id'], site + '#person');
      assert.ok(fs.existsSync(path.join(root, new URL(profile.mainEntity.image).pathname.slice(1))));
      const sameAs = [profile.mainEntity.sameAs].flat();
      assert.ok(
        sameAs.some((s) => /^https:\/\/(www\.)?github\.com\//i.test(s)),
        'GitHub identity',
      );
      assert.ok(
        sameAs.some((s) => /^https:\/\/(www\.)?linkedin\.com\//i.test(s)),
        'LinkedIn identity',
      );
    } else {
      const article = schemas.find((n) => hasType(n, 'Article'));
      assert.ok(article && article.author, file + ' Article author');
      assert.equal(article.author['@id'], site + '#person');
      assert.equal(article.url, url);
      assert.equal(article.headline, contents(tags('h1')[0]).trim());
    }
    const ids = nodes.map((n) => attr(n, 'id')).filter(Boolean);
    assert.equal(new Set(ids).size, ids.length, file + ' duplicate ids');
    const links = new Set();
    linksByPage.set(url, links);
    for (const a of tags('a')) {
      const href = attr(a, 'href');
      if (!href) continue;
      const link = new URL(href, url);
      if (link.origin !== origin) continue;
      links.add(link.origin + link.pathname);
      const local = link.pathname.endsWith('/') ? fileFor(link.href) : link.pathname.slice(1);
      assert.ok(fs.existsSync(path.join(root, local)), file + ' broken link ' + href);
      if (link.hash && local.endsWith('.html')) {
        const target = local === file ? nodes : documentFor(local);
        assert.ok(
          target.some((n) => attr(n, 'id') === decodeURIComponent(link.hash.slice(1))),
          file + ' broken fragment ' + href,
        );
      }
    }
  }
  // Follow case study links and article pagination from the homepage.
  const reachable = new Set([site]);
  for (const page of reachable) {
    for (const href of linksByPage.get(page)) {
      if (linksByPage.has(href)) reachable.add(href);
    }
  }
  for (const url of linksByPage.keys()) assert.ok(reachable.has(url), 'Unreachable page ' + url);
});

test('homepage exposes experience, certifications and profile expertise', () => {
  const nodes = documentFor('index.html');
  function visibleText(node) {
    if (
      ['script', 'style', 'template', 'noscript'].includes(node.tagName) ||
      attr(node, 'hidden') !== undefined ||
      attr(node, 'aria-hidden') === 'true'
    )
      return '';
    return node.nodeName === '#text' ? node.value : (node.childNodes || []).map(visibleText).join(' ');
  }
  for (const [id, terms] of [
    [
      'experience',
      [/Security\s+Champions/i, /SSDLC/i, /Cypress/i, /Playwright/i, /proof[\s-]+of[\s-]+concept/i],
    ],
    ['certifications', [/ISTQB/i, /Certified\s+Tester\s+Foundation\s+Level/i, /CTFL/i, /IREB/i]],
  ]) {
    const section = nodes.find((n) => attr(n, 'id') === id);
    assert.ok(section, 'Missing section ' + id);
    const text = visibleText(section).replace(/\s+/g, ' ');
    for (const term of terms) assert.match(text, term, id + ' missing ' + term);
  }
  const schemas = nodes
    .filter((n) => n.tagName === 'script' && attr(n, 'type') === 'application/ld+json')
    .flatMap((n) => schemaNodes(JSON.parse(contents(n))));
  const profile = schemas.find((n) => hasType(n, 'ProfilePage'));
  assert.ok(hasType(profile?.mainEntity, 'Person'));
  const person = profile.mainEntity;
  const expertise = person.knowsAbout.join(' ');
  for (const term of [/Playwright/i, /Cypress/i, /security requirements/i, /SSDLC/i]) {
    assert.match(expertise, term);
  }
  const credentials = person.hasCredential
    .filter((c) => hasType(c, 'EducationalOccupationalCredential'))
    .map((c) => c.name);
  for (const term of [
    /ISTQB.*Certified Tester Foundation Level/i,
    /IREB.*Requirements Engineering/i,
  ]) {
    assert.ok(
      credentials.some((name) => term.test(name)),
      'Missing credential ' + term,
    );
  }
});

test('articles render without overflow or accessibility violations on desktop and phone', async (t) => {
  const engine = process.env.QA_BROWSER || 'chromium';
  const browser = await { chromium, firefox, webkit }[engine].launch({
    channel: engine === 'chromium' ? process.env.QA_CHROME || undefined : undefined,
  });
  t.after(() => browser.close());
  const page = await browser.newPage({ reducedMotion: 'reduce', serviceWorkers: 'block' });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.context().route('**/*', async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    if (request.method() !== 'GET' || url.origin !== virtual) {
      errors.push('Unexpected request ' + request.url());
      return route.abort();
    }
    const file = url.pathname.endsWith('/') ? fileFor(url.href) : url.pathname.slice(1);
    const resolved = path.resolve(root, file);
    if (
      !resolved.startsWith(root + path.sep) ||
      !fs.existsSync(resolved) ||
      !fs.statSync(resolved).isFile()
    ) {
      errors.push('Missing file ' + file);
      return route.abort();
    }
    return route.fulfill({ path: resolved });
  });
  for (const url of sitemapURLs().filter((u) => u !== site)) {
    for (const width of [1280, 390]) {
      await page.setViewportSize({ width, height: 844 });
      await page.goto(virtual + new URL(url).pathname);
      assert.equal(await page.locator('h1').count(), 1);
      const layout = await page.evaluate(async () => {
        await document.fonts.ready;
        return { width: document.documentElement.scrollWidth, viewport: window.innerWidth };
      });
      assert.ok(layout.width <= layout.viewport, url + ' overflow at ' + width);
      const toggle = page.locator('.theme-toggle');
      assert.ok(await toggle.isVisible());
      if (width === 390) await toggle.click();
      assert.equal(
        await page.locator('html').getAttribute('data-theme'),
        width === 390 ? 'light' : 'dark',
      );
      await page.evaluate(require('axe-core').source);
      const failures = await page.evaluate(async () => {
        const result = await axe.run(document, {
          runOnly: {
            type: 'tag',
            values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'],
          },
        });
        return result.violations.map((v) => [v.id, v.nodes.slice(0, 4).map((n) => n.target)]);
      });
      assert.deepEqual(failures, [], url + ' at ' + width);
      if (width === 390) await toggle.click();
    }
  }
  assert.deepEqual(errors, []);
});
