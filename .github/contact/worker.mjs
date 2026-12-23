const ORIGIN = 'https://hammadmalik.dev';
const CONTACT_PATH = '/api/contact';
const EMAIL = 'hammad2861@gmail.com';

const MAX_FORM_BYTES = 48 * 1024;
const FIELD_LIMITS = { name: 100, email: 254, subject: 160, message: 4000 };
const MAX_FORM_FIELDS = Object.keys(FIELD_LIMITS).length + 1;

const EMAIL_LOCAL = /^[a-z0-9!#$%&'*+/=?^_`{|}~-]+(?:\.[a-z0-9!#$%&'*+/=?^_`{|}~-]+)*$/i;
const EMAIL_DOMAIN = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/i;
const SINGLE_LINE_CONTROLS = /[\u0000-\u001f\u007f-\u009f\u2028\u2029]/;
const MESSAGE_CONTROLS = /[\u0000-\u0008\u000b-\u001f\u007f-\u009f]/;

class BodyTooLarge extends Error {}

async function readBody(message, byteLimit) {
  if (Number(message.headers.get('Content-Length')) > byteLimit) throw new BodyTooLarge();
  if (!message.body) return new Uint8Array();

  const reader = message.body.getReader();
  const chunks = [];
  let bytes = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > byteLimit) {
        void reader.cancel().catch(() => {});
        throw new BodyTooLarge();
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }

  const body = new Uint8Array(bytes);
  let offset = 0;
  for (const chunk of chunks) {
    body.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return body;
}

function parseFields(form) {
  const fields = new Map();
  for (let [name, value] of form) {
    if (fields.size >= MAX_FORM_FIELDS || fields.has(name) || typeof value !== 'string') {
      return null;
    }
    if (name === '_honey') {
      if (value !== '') return null;
    } else {
      if (!Object.hasOwn(FIELD_LIMITS, name)) return null;
      if (name === 'message') value = value.replace(/\r\n/g, '\n');
      const controls = name === 'message' ? MESSAGE_CONTROLS : SINGLE_LINE_CONTROLS;
      if (value.length > FIELD_LIMITS[name] || controls.test(value)) return null;
      value = value.trim();
      if (!value) return null;
    }
    fields.set(name, value);
  }

  if (Object.keys(FIELD_LIMITS).some((name) => !fields.has(name))) return null;
  const [local, domain, extra] = fields.get('email').split('@');
  if (extra !== undefined || !domain || local.length > 64 || !EMAIL_LOCAL.test(local) || !EMAIL_DOMAIN.test(domain)) {
    return null;
  }
  return fields;
}

function reply(request, status, extraHeaders = {}) {
  const validated = status === 200;
  const headers = {
    'Cache-Control': 'no-store',
    'Content-Security-Policy': "default-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
    'Referrer-Policy': 'no-referrer',
    'X-Content-Type-Options': 'nosniff',
    'X-Robots-Tag': 'noindex',
    Vary: 'Accept',
    ...extraHeaders,
  };
  const accept = request.headers.get('Accept') || '';
  if (accept.split(',').some((type) => type.split(';')[0].trim().toLowerCase() === 'application/json')) {
    return Response.json({ validated }, { status, headers });
  }

  // A native POST keeps the browser as the sender and FormSubmit's default CAPTCHA.
  if (validated) {
    return new Response(null, {status:307, headers:{...headers,
      'Referrer-Policy':'strict-origin-when-cross-origin',
      Location: 'https://formsubmit.co/' + EMAIL}});
  }
  const title = 'Message not sent';
  const message = status === 429 ? 'Wait a minute before trying again.' :
    'The form could not be validated. Check your details or email me directly.';
  return new Response(
    `<!doctype html>
<html lang="en">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title} | Hammad Malik</title>
<main>
  <h1>${title}</h1>
  <p>${message}</p>
  <p><a href="/#contact">Return to the contact form</a></p>
  <p><a href="mailto:${EMAIL}">Email Hammad directly</a></p>
</main>
</html>`,
    { status, headers: { ...headers, 'Content-Type': 'text/html; charset=utf-8' } },
  );
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.origin !== ORIGIN || url.pathname !== CONTACT_PATH || url.search) return reply(request, 404);
    if (request.method !== 'POST') return reply(request, 405, { Allow: 'POST' });

    const fetchSite = request.headers.get('Sec-Fetch-Site');
    if (request.headers.get('Origin') !== ORIGIN || (fetchSite !== null && fetchSite !== 'same-origin')) {
      return reply(request, 403);
    }

    const contentType = request.headers.get('Content-Type') || '';
    const mediaType = contentType.split(';')[0].trim().toLowerCase();
    if (mediaType !== 'multipart/form-data' && mediaType !== 'application/x-www-form-urlencoded') {
      return reply(request, 415);
    }

    // Cloudflare sets this header at the edge for the exact public route.
    const address = request.headers.get('CF-Connecting-IP');
    if (!address || !/^[0-9a-f:.]{3,45}$/i.test(address)) return reply(request, 503);
    try {
      const { success } = await env.CONTACT_RATE_LIMITER.limit({ key: address });
      if (success !== true) return reply(request, 429, { 'Retry-After': '60' });
    } catch {
      return reply(request, 503);
    }

    let fields;
    try {
      const bytes = await readBody(request, MAX_FORM_BYTES);
      const form = await new Response(bytes, { headers: { 'Content-Type': contentType } }).formData();
      fields = parseFields(form);
    } catch (error) {
      return reply(request, error instanceof BodyTooLarge ? 413 : 400);
    }
    if (!fields) return reply(request, 400);

    // This is validation only. Never report acceptance or contact a mail service here.
    return reply(request, 200);
  },
};
