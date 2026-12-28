(function () {
  const root = document.documentElement;

  // Theme: tiny, synchronous-friendly and persistent.
  let savedTheme = '';
  try { savedTheme = localStorage.getItem('theme') || ''; } catch (_) {}
  root.dataset.theme = ['light', 'dark'].includes(savedTheme) ? savedTheme : 'dark';

  function applyThemeUI() {
    const light = root.dataset.theme === 'light';
    document.querySelectorAll('[data-theme-toggle]').forEach(btn => {
      btn.setAttribute('aria-label', light ? 'Switch to dark theme' : 'Switch to light theme');
      const icon = btn.querySelector('span') || btn;
      icon.textContent = light ? '\u263e' : '\u263c';
    });
  }
  function toggleTheme() {
    root.dataset.theme = root.dataset.theme === 'light' ? 'dark' : 'light';
    try { localStorage.setItem('theme', root.dataset.theme); } catch (_) {}
    applyThemeUI();
  }
  document.querySelectorAll('[data-theme-toggle]').forEach(btn => btn.addEventListener('click', toggleTheme));
  applyThemeUI();

  document.querySelectorAll('[data-year]').forEach(el => { el.textContent = new Date().getFullYear(); });

  // Public links are configured in one tiny file and absent links are simply hidden.
  const contact = window.PORTFOLIO_CONTACT || {};
  document.querySelectorAll('[data-contact-links]').forEach(container => {
    const items = [
      ['Email', contact.email ? `mailto:${contact.email}` : ''],
      ['GitHub', contact.github || ''],
      ['LinkedIn', contact.linkedin || '']
    ].filter(([, href]) => href);

    items.forEach(([label, href]) => {
      const a = document.createElement('a');
      a.className = 'btn ghost';
      a.href = href;
      a.textContent = label;
      if (!href.startsWith('mailto:')) {
        a.target = '_blank';
        a.rel = 'noreferrer';
      }
      container.appendChild(a);
    });
  });

  // Active section indicator in the desktop navigation
  const sections = document.querySelectorAll('[data-section]');
  if (sections.length && 'IntersectionObserver' in window) {
    const navLinks = new Map([...document.querySelectorAll('[data-nav-section]')].map(a => [a.dataset.navSection, a]));
    const sectionObserver = new IntersectionObserver(entries => {
      const visible = entries.filter(e => e.isIntersecting).sort((a, b) => b.intersectionRatio - a.intersectionRatio)[0];
      if (!visible) return;
      navLinks.forEach(a => a.classList.remove('active'));
      const activeSectionId = visible.target.dataset.section;
      navLinks.get(activeSectionId)?.classList.add('active');
    }, { rootMargin: '-28% 0px -55% 0px', threshold: [0, .08, .2] });
    sections.forEach(section => sectionObserver.observe(section));
  }

  // Index: the same navigation on desktop and mobile, with keyboard support.
  const overlay = document.querySelector('[data-command-overlay]');
  const openers = document.querySelectorAll('[data-command-open]');
  if (overlay && openers.length) {
    const input = overlay.querySelector('[data-command-input]');
    const list = overlay.querySelector('[data-command-list]');
    const allItems = [...overlay.querySelectorAll('[data-command-item]')];
    const headings = [...list.querySelectorAll('.command-section-label')];
    const empty = overlay.querySelector('[data-command-empty]');
    let visibleItems = allItems, selected = 0, returnFocus;
    let background = [];
    const paintSelection = () => {
      allItems.forEach(item => item.classList.remove('is-selected'));
      visibleItems[selected]?.classList.add('is-selected');
      visibleItems[selected]?.scrollIntoView({ block: 'nearest' });
    };
    const searchable = text => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
    const filter = () => {
      const query = searchable(input.value.trim());
      allItems.forEach(item => { item.hidden = !searchable(item.textContent).includes(query); });
      visibleItems = allItems.filter(item => !item.hidden);
      headings.forEach(heading => {
        let item = heading.nextElementSibling, hasMatch = false;
        while (item && !item.classList.contains('command-section-label')) {
          if (item.matches('[data-command-item]') && !item.hidden) hasMatch = true;
          item = item.nextElementSibling;
        }
        heading.hidden = !hasMatch;
      });
      empty.hidden = visibleItems.length > 0;
      selected = 0;
      paintSelection();
    };
    const open = () => {
      returnFocus = document.activeElement;
      overlay.hidden = false;
      document.body.classList.add('command-open');
      input.value = '';
      filter();
      input.focus({ preventScroll: true });
      background = [...document.body.children].filter(el => el !== overlay && !['SCRIPT', 'STYLE'].includes(el.tagName)).map(el => [el, el.inert]);
      background.forEach(([el]) => { el.inert = true; });
    };
    const close = () => {
      overlay.hidden = true;
      document.body.classList.remove('command-open');
      background.forEach(([el, inert]) => { el.inert = inert; });
      background = [];
      (returnFocus?.isConnected ? returnFocus : openers[0])?.focus({ preventScroll: true });
    };
    openers.forEach(button => button.addEventListener('click', open));
    overlay.querySelectorAll('[data-command-close]').forEach(el => el.addEventListener('click', close));
    overlay.querySelector('[data-command-theme]')?.addEventListener('click', () => { toggleTheme(); close(); });
    input.addEventListener('input', filter);
    list.addEventListener('click', event => { if (event.target.closest('a')) close(); });
    list.addEventListener('focusin', event => {
      const index = visibleItems.indexOf(event.target.closest('[data-command-item]'));
      if (index >= 0) { selected = index; paintSelection(); }
    });
    overlay.addEventListener('keydown', event => {
      if (event.key === 'Escape') { event.preventDefault(); close(); return; }
      if (event.key === 'Tab') {
        const focusable = [...overlay.querySelectorAll('input,button,a[href]')].filter(el => !el.disabled && el.getClientRects().length);
        const first = focusable[0], last = focusable.at(-1);
        if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
        else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
      }
      if (['ArrowDown', 'ArrowUp'].includes(event.key) && visibleItems.length) {
        event.preventDefault();
        const down = event.key === 'ArrowDown';
        selected = document.activeElement === input ? (down ? 0 : visibleItems.length - 1) : (selected + (down ? 1 : -1) + visibleItems.length) % visibleItems.length;
        visibleItems[selected].focus();
      }
      if (event.key === 'Enter' && document.activeElement === input && visibleItems.length) { event.preventDefault(); visibleItems[0].click(); }
    });

  }

  // Clipboard copy feedback
  document.querySelectorAll('[data-copy]').forEach(el => {
    el.addEventListener('click', async (e) => {
      if (el.tagName === 'BUTTON' || el.getAttribute('href') === '#') {
        e.preventDefault();
      }
      const text = el.getAttribute('data-copy');
      if (!text) return;
      try {
        await navigator.clipboard.writeText(text);
        el.classList.add('copied');
        const badge = el.querySelector('.copy-status') || el;
        const prevText = badge.textContent;
        badge.textContent = 'COPIED \u2713';
        setTimeout(() => {
          badge.textContent = prevText;
          el.classList.remove('copied');
        }, 2200);
      } catch (_) {}
    });
  });

})();
