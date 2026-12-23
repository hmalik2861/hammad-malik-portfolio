'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');

const root = path.resolve(__dirname, '../..');
const origin = 'https://hammadmalik.dev';
const author = 'Hammad Malik';
const formatDate = new Intl.DateTimeFormat('en-US', {
  dateStyle: 'long',
  timeZone: 'UTC',
});
const socialImage = origin + '/assets/social-preview-v5.png';
const imageAlt =
  'Hammad Malik, Software Quality Engineer in Germany. Portrait and QR code for hammadmalik.dev.';

const navigation = [
  ['home', 'Home'],
  ['work', 'Work'],
  ['experience', 'Experience'],
  ['skills', 'Skills'],
  ['education', 'Education'],
  ['certifications', 'Credentials'],
  ['insights', 'Insights'],
  ['contact', 'Contact'],
];

const escape = (text) =>
  text.replace(
    /[&<>"']/g,
    (character) =>
      ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;',
      })[character],
  );

const articlePath = ({ slug }) => `/insights/${slug}/`;

const normalizeNewlines = (content) => content.replace(/\r\n/g, '\n');

function versionedAsset(file) {
  const content = normalizeNewlines(fs.readFileSync(path.join(root, file), 'utf8'));
  const version = createHash('sha256').update(content).digest('hex').slice(0, 12);
  return `${file}?v=${version}`;
}

function renderNavigation(desktop) {
  return navigation
    .map(([id, label]) => {
      if (desktop && id === 'contact') {
        return `<a href="#${id}" class="nav-link header-contact">Let’s talk
  <svg class="icon out" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
    <path d="M5 19 19 5M6 5h13v13" />
  </svg>
</a>`;
      }
      return `<a href="#${id}" class="nav-link">${escape(label)}</a>`;
    })
    .join('\n');
}

function renderHome(articles, assets) {
  const insights = articles
    .map(
      (article) => `<li>
  <a href="${articlePath(article)}">${escape(article.title)}<span aria-hidden="true">→</span></a>
</li>`,
    )
    .join('\n');
  const fields = {
    INSIGHTS: insights,
    DESKTOP_NAV: renderNavigation(true),
    MOBILE_NAV: renderNavigation(false),
    STYLES: assets.styles,
    SCRIPT: assets.script,
  };
  const template = normalizeNewlines(fs.readFileSync(path.join(__dirname, 'home.html'), 'utf8'));
  const placeholders = /^([ \t]*)\{\{([A-Z_]+)\}\}[ \t]*$|\{\{([A-Z_]+)\}\}/gm;
  const used = new Set();
  const html = template.replace(placeholders, (_placeholder, indent, block, inline) => {
    const name = block ?? inline;
    if (!Object.hasOwn(fields, name)) throw new Error(`Unknown home.html field {{${name}}}.`);
    used.add(name);
    const markup = fields[name];
    return block
      ? markup
          .split('\n')
          .map((line) => indent + line)
          .join('\n')
      : markup;
  });
  for (const name of Object.keys(fields)) {
    if (!used.has(name)) throw new Error(`home.html is missing {{${name}}}.`);
  }
  return html;
}

function renderSection({ heading, paragraphs, code, language, table, link, flow }, index) {
  const html = [
    `          <section>`,
    `            <h2 id="section-${index + 1}">${escape(heading)}</h2>`,
  ];
  for (const paragraph of paragraphs) {
    html.push(`            <p>${escape(paragraph)}</p>`);
  }
  if (flow) {
    html.push('            <ol class="insight-flow" role="list">');
    for (const step of flow) html.push(`              <li>${escape(step)}</li>`);
    html.push('            </ol>');
  }
  if (code) {
    html.push('            <div class="insight-example">');
    if (language) html.push(`              <span class="insight-language">${escape(language)}</span>`);
    html.push(`              <pre><code>${escape(code)}</code></pre>`, '            </div>');
  }
  if (table) {
    const headingId = `section-${index + 1}`;
    const headers = table.headers.map((header) => `<th scope="col">${escape(header)}</th>`).join('');
    const rows = table.rows.map(
      (row) => `                  <tr>${row.map((cell) => `<td>${escape(cell)}</td>`).join('')}</tr>`,
    );
    html.push(
      '            <div class="insight-table">',
      `              <table aria-labelledby="${headingId}">`,
      `                <thead><tr>${headers}</tr></thead>`,
      '                <tbody>',
      ...rows,
      '                </tbody>',
      '              </table>',
      '            </div>',
    );
  }
  if (link) {
    html.push(
      `            <p><a class="insight-action" href="${escape(link.href)}">${escape(link.label)}</a></p>`,
    );
  }
  html.push('          </section>');
  return html.join('\n');
}

function renderArticle(article, next, assets) {
  const { title, description, intro, sections, published } = article;
  const publicationDate = formatDate.format(new Date(published));
  const pageTitle = escape(`${title} | ${author}`);
  const pageDescription = escape(description);
  const url = origin + articlePath(article);
  const structuredData = {
    '@context': 'https://schema.org',
    '@type': 'Article',
    headline: title,
    description,
    url,
    mainEntityOfPage: { '@type': 'WebPage', '@id': url },
    image: socialImage,
    inLanguage: 'en',
    datePublished: published,
    author: {
      '@type': 'Person',
      '@id': origin + '/#person',
      name: author,
      url: origin + '/',
    },
  };
  const jsonLd = JSON.stringify(structuredData, null, 2)
    .replace(/</g, '\\u003c')
    .split('\n')
    .map((line) => '      ' + line)
    .join('\n');
  const content = sections.map(renderSection).join('\n');

  return `<!doctype html>
<html lang="en" data-theme="dark">
  <head>
    <meta charset="UTF-8" />
    <meta
      http-equiv="Content-Security-Policy"
      content="default-src 'self'; base-uri 'none'; object-src 'none'; frame-src 'none'; img-src 'self' data:; connect-src 'self'; form-action 'none'; upgrade-insecure-requests"
    />
    <meta name="referrer" content="strict-origin-when-cross-origin" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <meta name="theme-color" content="#0e1420" />
    <meta name="robots" content="index, follow" />
    <meta name="description" content="${pageDescription}" />
    <meta name="author" content="${author}" />
    <link rel="canonical" href="${url}" />
    <meta property="og:type" content="article" />
    <meta property="og:title" content="${pageTitle}" />
    <meta property="og:description" content="${pageDescription}" />
    <meta property="og:url" content="${url}" />
    <meta property="og:site_name" content="${author}" />
    <meta property="og:image" content="${socialImage}" />
    <meta property="og:image:type" content="image/png" />
    <meta property="og:image:width" content="1200" />
    <meta property="og:image:height" content="630" />
    <meta property="og:image:alt" content="${imageAlt}" />
    <meta property="article:published_time" content="${published}" />
    <meta name="twitter:card" content="summary_large_image" />
    <meta name="twitter:title" content="${pageTitle}" />
    <meta name="twitter:description" content="${pageDescription}" />
    <meta name="twitter:url" content="${url}" />
    <meta name="twitter:image" content="${socialImage}" />
    <meta name="twitter:image:alt" content="${imageAlt}" />
    <link rel="icon" type="image/svg+xml" href="/assets/favicon.svg" />
    <link rel="manifest" href="/site.webmanifest" />
    <title>${pageTitle}</title>
    <link rel="preload" href="/assets/manrope.woff2" as="font" type="font/woff2" crossorigin />
    <link rel="stylesheet" href="/${assets.styles}" />
    <link rel="stylesheet" href="/${assets.articleStyles}" />
    <script src="/${assets.script}"></script>
    <script type="application/ld+json">
${jsonLd}
    </script>
  </head>
  <body id="top" class="insight-page">
    <a class="skip-link" href="#main">Skip to content</a>
    <header class="site-header">
      <div class="shell bar">
        <a class="brand" href="/" aria-label="Hammad Malik, home">HM<span>.</span></a>
        <button type="button" class="theme-toggle" aria-label="Dark mode" aria-pressed="true" hidden>
          <svg class="icon moon" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
            <path d="M20 14A9 9 0 0 1 10 3a9 9 0 1 0 10 11Z" />
          </svg>
          <svg class="icon sun" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
            <path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5M17 12a5 5 0 1 1-10 0 5 5 0 0 1 10 0Z" />
          </svg>
        </button>
      </div>
    </header>
    <main id="main" tabindex="-1">
      <article aria-labelledby="insight-title">
        <header class="insight-hero">
          <div class="shell insight-measure">
            <nav aria-label="Breadcrumb">
              <a class="insight-breadcrumb" href="/#insights">
                <svg class="icon" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
                  <path d="M19 12H5m7-7-7 7 7 7" />
                </svg>
                All insights
              </a>
            </nav>
            <h1 id="insight-title">${escape(title)}</h1>
            <p class="insight-intro">${escape(intro)}</p>
            <p class="insight-byline">
              <span>By <a href="/" rel="author">${author}</a></span>
              <time datetime="${published}">${publicationDate}</time>
            </p>
          </div>
        </header>
        <div class="shell insight-measure insight-content">
${content}
          <nav class="insight-pagination" aria-label="More insights">
            <a class="insight-next" href="${articlePath(next)}">
              <span>
                <span class="insight-next-label">Next article</span>
                <span class="insight-next-title">${escape(next.title)}</span>
              </span>
              <svg class="icon" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
                <path d="M5 12h14m-7-7 7 7-7 7" />
              </svg>
            </a>
          </nav>
        </div>
      </article>
    </main>
    <footer class="insight-footer">
      <div class="shell footer-inner">
        <a class="brand" href="/" aria-label="Hammad Malik, home">HM<span>.</span></a>
        <p>© <span id="year">2026</span> ${author}</p>
        <div class="footer-links">
          <a href="#top">
            Back to top
            <svg class="icon" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
              <path d="M12 20V4m-7 7 7-7 7 7" />
            </svg>
          </a>
        </div>
      </div>
    </footer>
  </body>
</html>
`;
}

function readArticles() {
  const slugs = new Set();
  const isText = (value) => typeof value === 'string' && value.trim().length > 0;
  const isRecord = (value) => value && typeof value === 'object' && !Array.isArray(value);
  const requireField = (condition, field, expected) => {
    if (!condition) throw new Error(`${field} must be ${expected}.`);
  };
  const entries = [];
  for (const file of ['existing.json', 'new.json']) {
    const articles = JSON.parse(fs.readFileSync(path.join(__dirname, file), 'utf8'));
    requireField(Array.isArray(articles), file, 'an array of articles');
    for (const [index, article] of articles.entries()) {
      const location = `${file}[${index}]`;
      requireField(isRecord(article), location, 'an article object');
      const { slug, title, description, intro, sections } = article;
      requireField(
        isText(slug) && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) && !slugs.has(slug),
        `${location}.slug`,
        'a unique lowercase URL slug',
      );
      slugs.add(slug);
      requireField(
        /^\d{4}-\d{2}-\d{2}$/.test(article.published) &&
          new Date(article.published).toISOString().slice(0, 10) === article.published,
        location + '.published',
        'a valid ISO date',
      );
      for (const [field, value] of Object.entries({ title, description, intro })) {
        requireField(isText(value), `${location}.${field}`, 'non-empty text');
      }
      requireField(
        Array.isArray(sections) && sections.length,
        `${location}.sections`,
        'a non-empty array',
      );
      for (const [sectionIndex, section] of sections.entries()) {
        const key = `${location}.sections[${sectionIndex}]`;
        requireField(isRecord(section), key, 'a section object');
        const { heading, paragraphs, code, language, table, link } = section;
        requireField(isText(heading), `${key}.heading`, 'non-empty text');
        requireField(
          Array.isArray(paragraphs) && paragraphs.every(isText),
          `${key}.paragraphs`,
          'an array of paragraphs',
        );
        if (section.flow !== undefined)
          requireField(
            Array.isArray(section.flow) && section.flow.length && section.flow.every(isText),
            key + '.flow',
            'an array of steps',
          );
        if (code !== undefined) requireField(isText(code), `${key}.code`, 'a non-empty code example');
        if (language !== undefined)
          requireField(
            isText(language) && code,
            `${key}.language`,
            'non-empty text on a code example',
          );
        if (table !== undefined) {
          requireField(isRecord(table), `${key}.table`, 'a table object');
          const { headers, rows } = table;
          requireField(
            Array.isArray(headers) && headers.length && headers.every(isText),
            `${key}.table.headers`,
            'an array of column headings',
          );
          requireField(
            Array.isArray(rows) &&
              rows.length &&
              rows.every(
                (row) =>
                  Array.isArray(row) &&
                  row.length === headers.length &&
                  row.every((cell) => typeof cell === 'string'),
              ),
            `${key}.table.rows`,
            'an array of rows with one text value per column',
          );
        }
        if (link !== undefined) {
          requireField(isRecord(link), `${key}.link`, 'a link object');
          requireField(isText(link.label), `${key}.link.label`, 'non-empty text');
          const destination = isText(link.href) && URL.parse(link.href, origin);
          requireField(
            destination?.protocol === 'https:',
            `${key}.link.href`,
            'a relative or HTTPS URL',
          );
        }
      }
      entries.push(article);
    }
  }
  requireField(entries.length >= 2, 'The article collection', 'at least two articles');
  return entries;
}

function renderSitemap(articles) {
  const urls = ['/', ...articles.map(articlePath)];
  const entries = urls.map((url) => `  <url><loc>${escape(origin + url)}</loc></url>`);
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${entries.join('\n')}
</urlset>
`;
}

function checkOutput(relativePath, expected) {
  try {
    const actual = fs.readFileSync(path.join(root, relativePath), 'utf8');
    return normalizeNewlines(actual) === expected ? null : `Changed: ${relativePath}`;
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
    return `Missing: ${relativePath}`;
  }
}

function main(args) {
  if (args.length > 1 || (args.length === 1 && args[0] !== '--check')) {
    throw new Error('Usage: node .github/site/build.cjs [--check]');
  }
  const check = args[0] === '--check';
  const articles = readArticles();
  const assets = {
    styles: versionedAsset('styles.css'),
    script: versionedAsset('script.js'),
    articleStyles: versionedAsset('insights/article.css'),
  };
  const outputs = new Map([
    ['index.html', renderHome(articles, assets)],
    ['sitemap.xml', renderSitemap(articles)],
  ]);
  for (const [index, article] of articles.entries()) {
    const file = articlePath(article).slice(1) + 'index.html';
    const next = articles[(index + 1) % articles.length];
    outputs.set(file, renderArticle(article, next, assets));
  }

  const problems = [];
  for (const directory of fs.readdirSync(path.join(root, 'insights'), { withFileTypes: true })) {
    if (!directory.isDirectory()) continue;
    const file = `insights/${directory.name}/index.html`;
    if (!outputs.has(file) && fs.existsSync(path.join(root, file))) {
      problems.push(`Orphan article: ${file}`);
    }
  }
  if (check) {
    for (const [file, html] of outputs) {
      const problem = checkOutput(file, html);
      if (problem) problems.push(problem);
    }
  }
  if (problems.length) {
    console.error(problems.join('\n'));
    console.error(
      'Remove orphan article pages and regenerate changed or missing files with node .github/site/build.cjs.',
    );
    process.exitCode = 1;
    return;
  }

  if (!check) {
    for (const [file, html] of outputs) {
      const target = path.join(root, file);
      fs.mkdirSync(path.dirname(target), { recursive: true });
      fs.writeFileSync(target, html, 'utf8');
    }
  }
  console.log(`${check ? 'Checked' : 'Generated'} ${outputs.size} site files.`);
}

try {
  main(process.argv.slice(2));
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
