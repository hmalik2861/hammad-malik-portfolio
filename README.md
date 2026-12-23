# Hammad Malik — Software Quality Engineer

A static portfolio built with semantic HTML, CSS and a small browser script. No package installation or build is needed for the published site.

## Local development

Start a static server in this folder, for example `python -m http.server 8000 --bind 127.0.0.1`, then visit http://127.0.0.1:8000. The regular page has a live contact form. Use the isolated checks below to test it.

## Tests

Use Node.js 24 and run these commands from the repository root.

```sh
cd .github/qa
npm ci --ignore-scripts
npx playwright install chromium firefox webkit
npm test
QA_BROWSER=firefox npm test
QA_BROWSER=webkit npm test
```

On PowerShell, set `$env:QA_BROWSER = 'firefox'` or `'webkit'` before `npm test`. Remove that variable to return to Chromium. All test requests are intercepted. The test browser has no live form passthrough. Tests cover markup, QR decoding, navigation, responsive widths, keyboard access, accessibility checks, disabled scripts, provider responses, delays and duplicate sends.

## Search visibility

The homepage identifies Hammad Malik as the main subject of a ProfilePage. Each article in `insights/` links to the same author through `https://hammadmalik.dev/#person`. The HTML is ready to serve without a build step.

When adding an article, give it a unique directory, title, description, canonical URL and publication date. Update the homepage links, next-article links, sitemap and expected article count in the SEO tests. Keep the existing Cloudflare verification TXT record in place to maintain Search Console ownership.

## Publishing

Start each change from current main, use a short branch and check the pull request. The Portfolio checks job runs on pull requests and on main. GitHub Pages serves the root of main at https://hammadmalik.dev/. Preserve CNAME, .nojekyll and the case-sensitive asset names. Check the deployment status, then verify the public page and assets. Revert the affected change through a reviewed pull request if needed.

The HTML content policy limits scripts and assets to local sources and form traffic to FormSubmit. Redirects, origin TLS, framing protection and MIME type enforcement need configuration at the HTTP edge. After changing those settings, verify both hostnames, form behavior and the PDF download.

Keep the Cloudflare `email_off` comments around public email links. They keep those links usable without JavaScript. The same public address is also in the contact form and résumé.
