const header = document.querySelector('.site-header');
const menuToggle = document.querySelector('.menu-toggle');
const mobileNav = document.querySelector('#mobile-nav');
const reveals = document.querySelectorAll('[data-reveal]');
const navLinks = document.querySelectorAll('.nav-link');

const setHeaderState = () => {
  header?.classList.toggle('scrolled', window.scrollY > 16);
};

setHeaderState();
window.addEventListener('scroll', setHeaderState, { passive: true });

menuToggle?.addEventListener('click', () => {
  const isOpen = mobileNav.classList.toggle('open');
  menuToggle.setAttribute('aria-expanded', String(isOpen));
});

mobileNav?.querySelectorAll('a').forEach((link) => {
  link.addEventListener('click', () => {
    mobileNav.classList.remove('open');
    menuToggle?.setAttribute('aria-expanded', 'false');
  });
});

if ('IntersectionObserver' in window) {
  const revealObserver = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        entry.target.classList.add('is-visible');
        revealObserver.unobserve(entry.target);
      });
    },
    { threshold: 0.12, rootMargin: '0px 0px -30px' }
  );

  reveals.forEach((element) => revealObserver.observe(element));

  const sections = [...document.querySelectorAll('main section[id], .site-header[id]')];
  const sectionObserver = new IntersectionObserver(
    (entries) => {
      const visible = entries
        .filter((entry) => entry.isIntersecting)
        .sort((a, b) => b.intersectionRatio - a.intersectionRatio)[0];
      if (!visible) return;
      navLinks.forEach((link) => {
        link.classList.toggle('active', link.getAttribute('href') === `#${visible.target.id}`);
      });
    },
    { threshold: 0.32, rootMargin: '-18% 0px -55%' }
  );

  sections.forEach((section) => sectionObserver.observe(section));

  const counters = document.querySelectorAll('[data-count]');
  const formatCount = (value) => new Intl.NumberFormat('en-US').format(value);
  const counterObserver = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        const counter = entry.target;
        const target = Number(counter.dataset.count);
        const startedAt = performance.now();
        const duration = 1200;
        const animate = (now) => {
          const progress = Math.min((now - startedAt) / duration, 1);
          const eased = 1 - Math.pow(1 - progress, 4);
          counter.textContent = formatCount(Math.round(target * eased));
          if (progress < 1) requestAnimationFrame(animate);
        };
        requestAnimationFrame(animate);
        counterObserver.unobserve(counter);
      });
    },
    { threshold: 0.7 }
  );
  counters.forEach((counter) => counterObserver.observe(counter));
} else {
  reveals.forEach((element) => element.classList.add('is-visible'));
  document.querySelectorAll('[data-count]').forEach((counter) => {
    counter.textContent = new Intl.NumberFormat('en-US').format(Number(counter.dataset.count));
  });
}

const form = document.querySelector('#contact-form');
const formStatus = document.querySelector('#form-status');

form?.addEventListener('submit', async (event) => {
  event.preventDefault();

  if (!form.reportValidity()) return;

  const submitButton = form.querySelector('.form-submit');
  const buttonText = submitButton?.querySelector('.button-text');
  const originalText = buttonText?.textContent;

  form.classList.remove('is-success');
  form.classList.add('is-sending');
  if (buttonText) buttonText.textContent = 'Sending…';
  formStatus.textContent = 'Sending your message securely…';

  try {
    const response = await fetch(form.dataset.formEndpoint, {
      method: 'POST',
      body: new FormData(form),
      headers: { Accept: 'application/json' },
    });

    if (!response.ok) throw new Error('Message delivery failed');

    form.reset();
    form.classList.remove('is-sending');
    form.classList.add('is-success');
    if (buttonText) buttonText.textContent = 'Message sent';
    formStatus.textContent = 'Message sent successfully. Hammad will be in touch soon.';
  } catch {
    formStatus.textContent = 'Completing secure delivery…';
    form.submit();
    return;
  }

  window.setTimeout(() => {
    form.classList.remove('is-success');
    if (buttonText && originalText) buttonText.textContent = originalText;
  }, 5000);
});

document.querySelector('#year').textContent = new Date().getFullYear();
