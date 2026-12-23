'use strict';

function initNavigation() {
  const header = document.querySelector('.site-header');
  const menu = header.querySelector('.menu');
  const toggle = menu.querySelector('summary');
  const links = [...header.querySelectorAll('.nav-link')];
  const sections = [...document.querySelectorAll('main section[id]')];
  let lastActive;
  let queued = false;

  function update() {
    queued = false;
    header.classList.toggle('scrolled', window.scrollY > 16);
    const line = Math.max(header.offsetHeight + 20, window.innerHeight * 0.26);
    const section = sections.filter((item) => item.getBoundingClientRect().top <= line).pop();
    const atBottom =
      Math.ceil(window.innerHeight + window.scrollY) >= document.documentElement.scrollHeight;
    const active = atBottom ? '#contact' : section ? '#' + section.id : '#home';
    if (active === lastActive) return;
    lastActive = active;
    for (const link of links) {
      const current = link.hash === active;
      link.classList.toggle('active', current);
      if (current) link.setAttribute('aria-current', 'location');
      else link.removeAttribute('aria-current');
    }
  }

  function queueUpdate() {
    if (!queued) {
      queued = true;
      requestAnimationFrame(update);
    }
  }

  window.addEventListener('scroll', queueUpdate, { passive: true });
  for (const name of ['resize', 'pageshow', 'hashchange', 'load']) {
    window.addEventListener(name, queueUpdate);
  }
  document.addEventListener('click', (event) => {
    if (!menu.contains(event.target) || event.target.closest('a')) menu.open = false;
  });
  document.addEventListener('focusin', (event) => {
    if (!menu.contains(event.target)) menu.open = false;
  });
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && menu.open) {
      menu.open = false;
      toggle.focus();
    }
  });
  // Follow the container query, including when zoom or scrollbar width changes.
  const closeHiddenMenu = () => {
    if (menu.open && !menu.getClientRects().length) menu.open = false;
  };
  if ('ResizeObserver' in window) new ResizeObserver(closeHiddenMenu).observe(menu);
  else window.addEventListener('resize', closeHiddenMenu);
  header.classList.add('nav-ready');
  update();
}

function initContact(form) {
  const status = form.querySelector('#form-status');
  const button = form.querySelector('.form-submit');
  const text = button.querySelector('.button-text');
  const recovery = form.querySelector('.recovery');
  const fallback = recovery.querySelector('.draft-fallback');
  const fields = [...form.querySelectorAll('[required]')];
  let pending = false;
  let uncertain = false;

  function validate(field) {
    const empty = field.value && !field.value.trim();
    field.setCustomValidity(empty ? 'Please enter more than spaces.' : '');
  }

  for (const field of fields) {
    field.addEventListener('input', () => {
      fallback.hidden = true;
      fallback.value = '';
      validate(field);
      field.removeAttribute('aria-invalid');
      if (form.classList.contains('is-success')) {
        form.classList.remove('is-success');
        status.textContent = '';
      }
    });
    field.addEventListener('invalid', () => field.setAttribute('aria-invalid', 'true'));
  }

  form.querySelector('.copy-draft').addEventListener('click', async () => {
    const draft = fields.map((field) => field.labels[0].textContent + ': ' + field.value).join('\n\n');
    try {
      await navigator.clipboard.writeText(draft);
      fallback.hidden = true;
      fallback.value = '';
      status.textContent = 'Draft copied. You can paste it into your email.';
    } catch {
      fallback.value = draft;
      fallback.hidden = false;
      fallback.focus();
      fallback.select();
      status.textContent = 'Your full draft is selected. Use your device’s Copy command.';
    }
  });

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (pending) return;
    fields.forEach(validate);
    if (!form.reportValidity() || form.elements._honey.value) return;

    // A previous request may already have reached the provider.
    if (
      uncertain &&
      !window.confirm('The previous message may already have arrived. Send another copy?')
    )
      return;

    const body = new FormData(form);
    for (const field of fields) body.set(field.name, field.value.trim());
    pending = true;
    button.disabled = true;
    for (const field of fields) field.readOnly = true;
    recovery.hidden = true;
    fallback.hidden = true;
    fallback.value = '';
    form.classList.remove('is-success');
    text.textContent = 'Sending…';
    status.textContent = 'Submitting your message…';

    const controller = new AbortController();
    const delay = setTimeout(() => {
      status.textContent =
        'Still waiting for confirmation. Your draft is safe here. Please avoid sending it again.';
    }, 8000);
    let deliveryStarted = false;
    const timeout = setTimeout(() => controller.abort(), 120_000);
    try {
      const validation = await fetch(form.action, {
        method: 'POST',
        body,
        headers: { Accept: 'application/json' },
        redirect: 'error',
        signal: controller.signal,
        credentials: 'omit',
      });
      if (!validation.ok || (await validation.json()).validated !== true) {
        status.textContent =
          validation.status === 429
            ? 'Too many attempts. Wait a minute before retrying or email me directly.'
            : validation.status === 400
              ? 'Check your name, email address, subject and message. This attempt was not sent.'
              : 'Could not validate this attempt. Your draft is still here. Please try again or email me.';
        recovery.hidden = false;
        text.textContent = 'Try again';
        return;
      }
      body.set('_subject', 'New portfolio enquiry for Hammad Malik');
      body.set('_template', 'table');
      body.set('_captcha', 'false');
      deliveryStarted = true;
      const response = await fetch(form.dataset.formEndpoint, {
        method: 'POST',
        body,
        headers: { Accept: 'application/json' },
        credentials: 'omit',
        redirect: 'error',
        signal: controller.signal,
      });
      if (response.status === 429) {
        status.textContent = 'Too many attempts. Wait a minute before retrying or email me directly.';
        recovery.hidden = false;
        text.textContent = 'Try again';
        return;
      }
      if (!response.ok) throw new Error('Unconfirmed request');
      const result = await response.json();
      if (result?.success !== true && result?.success !== 'true') {
        throw new Error('Acceptance not confirmed');
      }
      form.reset();
      uncertain = false;
      form.classList.add('is-success');
      status.textContent = 'FormSubmit accepted your message. Thank you for getting in touch.';
      text.textContent = 'Send message';
    } catch {
      if (deliveryStarted) uncertain = true;
      status.textContent = !deliveryStarted
        ? 'This attempt could not be validated. Your draft is still here.'
        : 'Delivery is unconfirmed. Your draft is still here. The message may already have arrived. You can copy it or email me directly.';
      text.textContent = 'Try again';
      recovery.hidden = false;
    } finally {
      clearTimeout(delay);
      clearTimeout(timeout);
      for (const field of fields) field.readOnly = false;
      button.disabled = false;
      pending = false;
    }
  });
}

function setTheme(theme) {
  document.documentElement.dataset.theme = theme;
  document.querySelector('meta[name="theme-color"]').content =
    theme === 'dark' ? '#0e1420' : '#fafbf9';
}

// Apply a saved preference before the first paint. Storage may be disabled.
try {
  if (localStorage.getItem('portfolio-theme') === 'light') setTheme('light');
} catch {
  /* The page defaults to dark even without storage. */
}

document.addEventListener('DOMContentLoaded', () => {
  const form = document.querySelector('#contact-form');
  if (form) initContact(form);
  if (document.querySelector('.site-header .menu')) initNavigation();
  document.querySelector('#year').textContent = new Date().getFullYear();
  const toggle = document.querySelector('.theme-toggle');
  const dark = () => document.documentElement.dataset.theme === 'dark';
  toggle.hidden = false;
  toggle.setAttribute('aria-pressed', String(dark()));
  toggle.addEventListener('click', () => {
    const theme = dark() ? 'light' : 'dark';
    setTheme(theme);
    toggle.setAttribute('aria-pressed', String(dark()));
    try {
      localStorage.setItem('portfolio-theme', theme);
    } catch {
      /* Keep the change for this visit. */
    }
  });
});
