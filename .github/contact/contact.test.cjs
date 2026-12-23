const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { test } = require('node:test');

const worker = import('./worker.mjs').then(({ default: entry }) => entry);
const origin = 'https://hammadmalik.dev';
const endpoint = `${origin}/api/contact`;
const provider = 'https://formsubmit.co/hammad2861@gmail.com';
const visitor = '2001:db8::1';
const valid = {
  name: 'Taylor Example',
  email: 'taylor+portfolio@example.test',
  subject: 'Portfolio enquiry',
  message: 'A project in progress.\nCan we talk?',
  _honey: '',
};

function submission(overrides = {}, { native = false, ...options } = {}) {
  const fields = Object.entries({ ...valid, ...overrides }).filter(([, value]) => value !== undefined);
  const body = native ? new URLSearchParams(fields) : new FormData();
  if (!native) for (const [name, value] of fields) body.append(name, value);
  return makeRequest(body, {
    accept: native ? 'text/html,application/xhtml+xml' : 'application/json',
    ...options,
  });
}

function makeRequest(
  body,
  { accept = 'application/json', url = endpoint, headers, method = 'POST' } = {},
) {
  const requestHeaders = new Headers({
    Accept: accept,
    Origin: origin,
    'CF-Connecting-IP': visitor,
    'Sec-Fetch-Site': 'same-origin',
  });
  for (const [name, value] of Object.entries(headers || {})) {
    if (value === null) requestHeaders.delete(name);
    else requestHeaders.set(name, value);
  }
  return new Request(url, { method, headers: requestHeaders, body, duplex: 'half' });
}

function setup(
  t,
  { deliver = () => Response.json({ success: true }), limit = { success: true } } = {},
) {
  const fetchCalls = t.mock.method(globalThis, 'fetch', deliver).mock;
  const rateCalls = t.mock.fn(async () => {
    if (limit instanceof Error) throw limit;
    return limit;
  });
  const env = { CONTACT_RATE_LIMITER: { limit: rateCalls } };
  return {
    fetchCalls,
    rateCalls: rateCalls.mock,
    run: async (request, requestEnv = env) => (await worker).fetch(request, requestEnv),
  };
}

async function assertResult(response, status) {
  assert.equal(response.status, status);
  assert.equal(response.headers.get('Cache-Control'), 'no-store');
  assert.equal(response.headers.get('Access-Control-Allow-Origin'), null);
  assert.match(response.headers.get('Content-Type'), /^application\/json\b/);
  assert.deepEqual(await response.json(), { validated: status === 200 });
}

test('deploys an exact route with public preview URLs and observability disabled', () => {
  const config = JSON.parse(readFileSync(join(__dirname, 'wrangler.jsonc')));
  assert.equal(config.main, 'worker.mjs');
  assert.equal(config.workers_dev, false);
  assert.equal(config.preview_urls, false);
  assert.equal(config.observability.enabled, false);
  assert.deepEqual(config.routes, [
    { pattern: 'hammadmalik.dev/api/contact', zone_name: 'hammadmalik.dev' },
  ]);
  assert.equal(config.ratelimits.length, 1);
  assert.equal(config.ratelimits[0].name, 'CONTACT_RATE_LIMITER');
  assert.deepEqual(config.ratelimits[0].simple, { limit: 5, period: 60 });
});

test('validation returns no personal data and never sends email', async (t) => {
  const { run, rateCalls, fetchCalls } = setup(t);
  await assertResult(
    await run(
      submission({ name: '  Taylor Example ', message: 'A project in progress.\r\nCan we talk?' }),
    ),
    200,
  );
  assert.equal(fetchCalls.callCount(), 0);
  assert.deepEqual(rateCalls.calls[0].arguments, [{ key: visitor }]);
});
test('native forms keep their POST and follow only the fixed provider URL', async (t) => {
  const { run, fetchCalls } = setup(t);
  const response = await run(
    submission(
      { name: '名'.repeat(100), subject: '題'.repeat(160), message: '界'.repeat(4000) },
      { native: true },
    ),
  );
  assert.equal(response.status, 307);
  assert.equal(response.headers.get('Location'), provider);
  assert.equal(await response.text(), '');
  assert.equal(fetchCalls.callCount(), 0);
});

test('rejects alternate origins, routes, methods, and media types before checking the binding', async (t) => {
  const { run, rateCalls, fetchCalls } = setup(t);
  for (const [request, expected] of [
    [submission({}, { url: 'http://hammadmalik.dev/api/contact' }), 404],
    [submission({}, { url: 'https://www.hammadmalik.dev/api/contact' }), 404],
    [submission({}, { url: 'https://hammadmalik.dev/api/contact/' }), 404],
    [submission({}, { url: `${endpoint}?to=taylor` }), 404],
    [makeRequest(undefined, { method: 'OPTIONS' }), 405],
    [submission({}, { headers: { Origin: 'https://evil.example' } }), 403],
    [submission({}, { headers: { Origin: 'https://www.hammadmalik.dev' } }), 403],
    [submission({}, { headers: { Origin: 'null' } }), 403],
    [submission({}, { headers: { Origin: null } }), 403],
    [submission({}, { headers: { 'Sec-Fetch-Site': 'same-site' } }), 403],
    [makeRequest('{}', { headers: { 'Content-Type': 'application/json' } }), 415],
  ])
    await assertResult(await run(request), expected);

  const get = await run(makeRequest(undefined, { method: 'GET' }));
  assert.equal(get.headers.get('Allow'), 'POST');
  await assertResult(get, 405);
  assert.equal(rateCalls.callCount(), 0);
  assert.equal(fetchCalls.callCount(), 0);
});

test('rate limit denial and binding failure never reach the provider', async (t) => {
  await t.test('over quota', async (t) => {
    const { run, rateCalls, fetchCalls } = setup(t, { limit: { success: false } });
    const response = await run(submission());
    assert.equal(response.headers.get('Retry-After'), '60');
    await assertResult(response, 429);
    assert.equal(rateCalls.callCount(), 1);
    assert.equal(fetchCalls.callCount(), 0);
  });

  await t.test('missing address and binding error', async (t) => {
    const { run, rateCalls, fetchCalls } = setup(t, { limit: new Error('test binding failure') });
    await assertResult(
      await run(
        submission(
          {},
          {
            headers: {
              'CF-Connecting-IP': null,
              'X-Forwarded-For': '203.0.113.23',
            },
          },
        ),
      ),
      503,
    );
    assert.equal(rateCalls.callCount(), 0);
    await assertResult(await run(submission()), 503);
    assert.equal(rateCalls.callCount(), 1);
    assert.equal(fetchCalls.callCount(), 0);
  });
});

test('validates required fields, lengths, controls, and the honeypot', async (t) => {
  const { run, fetchCalls } = setup(t);
  for (const fields of [
    { name: undefined },
    { email: undefined },
    { subject: undefined },
    { message: undefined },
    { name: '  ' },
    { name: 'a'.repeat(101) },
    { name: 'Taylor\nCc: somebody' },
    { email: 'not-an-address' },
    { email: 'a..b@example.test' },
    { email: 'taylor@example..test' },
    { email: 'taylor@example.test\r\nBcc: other@example.test' },
    { email: `${'a'.repeat(64)}@${'b'.repeat(63)}.${'c'.repeat(63)}.${'d'.repeat(62)}` },
    { subject: 'a'.repeat(161) },
    { subject: 'Question\u2028Bcc: somebody' },
    { message: 'a'.repeat(4001) },
    { message: 'Hello\u0000there' },
    { _honey: 'test' },
    { _honey: ' ' },
  ])
    await assertResult(await run(submission(fields)), 400);
  assert.equal(fetchCalls.callCount(), 0);
  await assertResult(
    await run(submission({ _honey: undefined, message: 'Hello\tthere\nHello again.' })),
    200,
  );
  assert.equal(fetchCalls.callCount(), 0);
});

test('rejects duplicate, excessive, file, and unknown fields including provider controls', async (t) => {
  const { run, fetchCalls } = setup(t);
  for (const name of [
    '_redirect',
    '_next',
    '_subject',
    '_template',
    '_captcha',
    '_url',
    '_cc',
    '__proto__',
  ]) {
    const body = new URLSearchParams(Object.entries(valid));
    body.append(name, 'unexpected');
    await assertResult(await run(makeRequest(body)), 400);
  }

  const duplicates = new FormData();
  for (const [name, value] of Object.entries(valid)) {
    if (name !== '_honey') duplicates.append(name, value);
  }
  duplicates.append('name', 'Duplicate sender');
  await assertResult(await run(makeRequest(duplicates)), 400);
  await assertResult(
    await run(
      makeRequest(
        'name=Taylor&na%6de=Duplicate&email=taylor%40example.test&subject=Hi&message=Hello',
        {
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        },
      ),
    ),
    400,
  );
  await assertResult(
    await run(submission({ message: new Blob(['attachment']), _honey: undefined })),
    400,
  );
  await assertResult(
    await run(makeRequest('broken', { headers: { 'Content-Type': 'multipart/form-data' } })),
    400,
  );
  assert.equal(fetchCalls.callCount(), 0);
});

test('enforces the actual byte cap even with a missing or inaccurate Content-Length', async (t) => {
  const { run, fetchCalls } = setup(t);
  const mediaType = 'application/x-www-form-urlencoded';
  await assertResult(
    await run(
      makeRequest('short', {
        headers: {
          'Content-Type': mediaType,
          'Content-Length': '49153',
        },
      }),
    ),
    413,
  );

  for (const length of [null, '1']) {
    let remaining = 20;
    let cancelled = false;
    const body = new ReadableStream({
      pull(controller) {
        if (remaining-- === 0) controller.close();
        else controller.enqueue(new Uint8Array(4096));
      },
      cancel() {
        cancelled = true;
      },
    });
    await assertResult(
      await run(
        makeRequest(body, {
          headers: {
            'Content-Type': mediaType,
            'Content-Length': length,
          },
        }),
      ),
      413,
    );
    assert.equal(cancelled, true);
    assert.ok(remaining > 0);
  }
  assert.equal(fetchCalls.callCount(), 0);
});

test('invalid native submissions never redirect or echo private input', async (t) => {
  const { run, fetchCalls } = setup(t);
  const response = await run(submission({ name: '', message: 'private draft' }, { native: true }));
  assert.equal(response.status, 400);
  assert.equal(response.headers.get('Location'), null);
  const html = await response.text();
  assert.match(html, /Message not sent/);
  assert.doesNotMatch(html, /private draft/);
  assert.equal(fetchCalls.callCount(), 0);
});
