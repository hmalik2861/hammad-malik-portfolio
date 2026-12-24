const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { parse } = require('parse5');

const root = path.resolve(__dirname, '../..');
const site = 'https://hammadmalik.dev/';
const origin = new URL(site).origin;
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
  assert.deepEqual(urls, [site]);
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

test('robots and sitemap advertise only the portfolio homepage', () => {
  const robots = read('robots.txt');
  assert.match(robots, /^Sitemap:\s*https:\/\/hammadmalik\.dev\/sitemap\.xml\s*$/im);
  for (const url of sitemapURLs()) assert.ok(fs.existsSync(path.join(root, fileFor(url))), url);
});

test('homepage metadata, structured data and local links are valid', () => {
  const url = site;
  const file = 'index.html';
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
  assert.ok(title, file + ' empty title');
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
  const ids = nodes.map((n) => attr(n, 'id')).filter(Boolean);
  assert.equal(new Set(ids).size, ids.length, file + ' duplicate ids');
  for (const a of tags('a')) {
    const href = attr(a, 'href');
    if (!href) continue;
    const link = new URL(href, url);
    if (link.origin !== origin) continue;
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

test('retired Insights pages and links stay out of the release', () => {
  const dir = path.join(root, 'insights');
  if (fs.existsSync(dir)) {
    const files = fs.readdirSync(dir, { recursive: true, withFileTypes: true });
    assert.deepEqual(files.filter((file) => file.isFile()).map((file) => file.name), []);
  }
  assert.doesNotMatch(read('index.html'), /(?:^|["'\/#])insights(?:[\/"'?#]|$)|the example below/i);
});
