# Hammad Malik — Software Quality Engineer

[Portfolio](https://hammadmalik.dev/) · [Engineering notes](https://hammadmalik.dev/#insights) · [Release checks](https://github.com/hmalik2861/hammad-malik-portfolio/actions/workflows/quality.yml)

GitHub Pages serves the static site from the root of main. A small Node.js generator creates the homepage, articles and sitemap. Visitors need no JavaScript to read the site. Cloudflare handles the contact form validation on a single route.

## Engineering examples

These are independent demonstrations with sample data. Each README includes setup, commands and expected results.

- [Playwright framework](examples/playwright-framework/) — isolated browser fixtures and inventory tests
- [Cypress to Playwright](examples/cypress-to-playwright/) — the same order workflow in both runners
- [Sensor simulator](examples/sensor-simulator/) — stale data, recovery, duplicates and out-of-order measurements

## Editing the site

Use Node.js 24. Edit `.github/site/home.html` for the homepage, and `.github/site/build.cjs` for shared templates and navigation. Article sources are in `.github/site/existing.json` and `.github/site/new.json`. Append new articles to the latter with a stable slug, publication date, unique title, description, introduction and sections. Each section supports paragraphs, code, a table, a flow diagram and a related link.

Run these commands from the repository root. Generation uses only Node built-ins. Commit the generated HTML and sitemap alongside the sources. The check compares all outputs and reports stale, missing or orphaned pages. Shared CSS and JavaScript URLs change automatically when the files change.

```sh
node .github/site/build.cjs
node .github/site/build.cjs --check
python -m http.server 8000 --bind 127.0.0.1
```

Open http://127.0.0.1:8000. A static preview cannot send the form through the production Worker. Keep the original portrait for sharing and the JPEG fallback. The four WebP sizes are optimized for different viewports and pixel densities.

## Testing

```sh
npm ci --prefix .github/qa --ignore-scripts
npm exec --prefix .github/qa -- playwright install chromium firefox webkit
node --test .github/contact/contact.test.cjs examples/*.test.cjs
npm test --prefix .github/qa
QA_BROWSER=firefox npm test --prefix .github/qa
QA_BROWSER=webkit npm test --prefix .github/qa
```

On PowerShell, set `$env:QA_BROWSER` before each run. See the [migration README](examples/cypress-to-playwright/) for the additional Cypress run. The browser suite intercepts all form requests, including native submissions. The tests cover the rendered pages, keyboard and mobile behavior, accessibility, structured data, article links, the social QR code, contact validation, uncertain delivery and duplicate sends.

## Contact flow

The exact route `https://hammadmalik.dev/api/contact` is managed by the [Cloudflare Worker](.github/contact/worker.mjs). It validates the origin, field names, sizes, email format and honeypot. The rate limiter allows five attempts per minute per connecting address at each Cloudflare location. It is an approximate limit. Worker application logging and public preview URLs are disabled.

With JavaScript, the browser waits for successful validation before sending the draft to FormSubmit. Only an explicit provider acknowledgment clears the fields. Without JavaScript, validated form posts use a 307 redirect to the fixed provider endpoint. No form data enters the URL. The policy permits only this site and FormSubmit as form destinations. Cloudflare limits requests to this site's endpoint. It cannot police submissions sent independently to the public provider address. The direct email link remains available.

When changing the Worker, run its local tests, review the exact route and deploy the compatible handler before merging the corresponding site change. Use a scoped Wrangler session and sign out after verification. Never store Cloudflare credentials in the repository.

```sh
wrangler deploy --dry-run -c .github/contact/wrangler.jsonc
wrangler deploy -c .github/contact/wrangler.jsonc
```

A GET on the contact route should return 405 and Allow POST. Test delivery only with permission. Check both the provider response and receipt. After a timeout, check for delivery before considering a retry.

## Publishing and HTTPS

Start from current main, open a pull request and wait for Portfolio checks. Preserve CNAME, .nojekyll, asset names and the DNS TXT record for Search Console ownership. Verify both hostnames, deep links, the sitemap, the résumé and the published pages. To roll back a coordinated release, revert the site first and then the Worker if needed.

Cloudflare redirects public HTTP to HTTPS. GitHub Pages reported the proxied apex and www as ineligible for a native certificate at this release. Cloudflare's Full encryption setting remains unchanged. The edge certificate alone does not establish that the GitHub origin can be authenticated.

For a separate maintenance window, review [GitHub certificate provisioning](https://docs.github.com/en/pages/getting-started-with-github-pages/securing-your-github-pages-site-with-https) and [Cloudflare Full (strict)](https://developers.cloudflare.com/ssl/origin-configuration/ssl-modes/full-strict/). Record current DNS, routing and certificate state. Plan for the contact endpoint to be unavailable while bypassing the proxy. Use a verified fallback origin or an approved interruption before any DNS change. Confirm the origin certificate covers the requested names and validates directly before enabling stricter checks. Restore proxy coverage and verify the contact route, HTTPS and redirects on both hostnames. Revert to the recorded working settings if verification fails.
