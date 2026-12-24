'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');

const root = path.resolve(__dirname, '../..');
const origin = 'https://hammadmalik.dev';
const navigation = [
  ['home', 'Home'],
  ['work', 'Work'],
  ['experience', 'Experience'],
  ['skills', 'Skills'],
  ['education', 'Education'],
  ['certifications', 'Credentials'],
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

function renderHome(assets) {
  const fields = {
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

function renderSitemap() {
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <url><loc>${origin}/</loc></url>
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
  const assets = {
    styles: versionedAsset('styles.css'),
    script: versionedAsset('script.js'),
  };
  const outputs = new Map([
    ['index.html', renderHome(assets)],
    ['sitemap.xml', renderSitemap()],
  ]);
  const problems = [];
  if (check) {
    for (const [file, html] of outputs) {
      const problem = checkOutput(file, html);
      if (problem) problems.push(problem);
    }
  }
  if (problems.length) {
    console.error(problems.join('\n'));
    console.error(
      'Regenerate changed or missing files with node .github/site/build.cjs.',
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
