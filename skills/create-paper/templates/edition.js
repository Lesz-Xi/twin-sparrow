/* create-paper edition behaviour (references/motion.md). Progressive enhancement only:
   without this script every exhibit is complete and static. Each motion says one thing:
   linked highlight = "same datum"; view change = "this changed, the frame held";
   table sort/filter = "same rows, new order"; arrival (opt-in) = "measured from zero".
   Reduced motion: the same end states, at once. Labels are untrusted text: textContent only. */
(() => {
  const root = document.documentElement;
  root.classList.add('js');
  const RM = matchMedia('(prefers-reduced-motion: reduce)');
  const still = () => RM.matches;
  const css = (name, fallback) => parseFloat(getComputedStyle(root).getPropertyValue(name)) || fallback;
  const EASE = 'cubic-bezier(0,0,0,1)';

  /* ---- theme: one switch, light or dark. Until the viewer presses it the page follows the system and the switch
     shows whichever theme is on; a press is remembered per viewer where storage allows. The thumb slides only
     after the first frame, so a dark system never animates the switch on load. */
  const themeSwitch = document.querySelector('.theme[role="switch"]');
  const SYS = matchMedia('(prefers-color-scheme: dark)');
  const isDark = () => root.dataset.theme ? root.dataset.theme === 'dark' : SYS.matches;
  const showTheme = () => { if (themeSwitch) themeSwitch.setAttribute('aria-checked', String(isDark())); };
  let saved = null;
  try { saved = localStorage.getItem('cp-theme'); } catch (e) { saved = null; }
  if (saved === 'light' || saved === 'dark') root.dataset.theme = saved;
  showTheme();
  SYS.addEventListener('change', showTheme);
  if (themeSwitch) {
    requestAnimationFrame(() => requestAnimationFrame(() => { themeSwitch.dataset.ready = ''; }));
    themeSwitch.addEventListener('click', () => {
      const t = isDark() ? 'light' : 'dark';
      root.dataset.theme = t;
      showTheme();
      try { localStorage.setItem('cp-theme', t); } catch (e) { /* storage unavailable */ }
    });
  }

  for (const ex of document.querySelectorAll('.exhibit')) {
    const out = ex.querySelector('.ex-readout');

    /* ---- linked highlight + readout (hover and keyboard focus behave the same) */
    // The readout shows what the build wrote: data-val (the value) then data-read (the sentence).
    const on = (el, announce) => {
      const key = el.dataset.key;
      if (!key) return;
      // a year column (data-mode="x") marks that year in every panel and in the table, without dimming the lines
      ex.classList.toggle('is-linked', el.dataset.mode !== 'x');
      ex.querySelectorAll('[data-key]').forEach(m => m.classList.toggle('is-on', m.dataset.key === key));
      if (!out) return;
      const parts = [];
      const val = el.dataset.val || '', read = el.dataset.read || el.dataset.lab || '';
      if (val) { const v = document.createElement('b'); v.textContent = val; parts.push(v); }
      if (read && read !== val) { const r = document.createElement('span'); r.textContent = read; parts.push(document.createTextNode(' '), r); }
      out.setAttribute('aria-live', announce ? 'polite' : 'off');   // speak on keyboard focus, not on every pointer move
      out.replaceChildren(...parts);
    };
    const off = () => {
      ex.classList.remove('is-linked');
      ex.querySelectorAll('.is-on').forEach(m => m.classList.remove('is-on'));
      if (out) out.replaceChildren();
    };
    ex.addEventListener('pointerover', e => { const el = e.target.closest('[data-key]'); el && ex.contains(el) ? on(el, false) : off(); });
    ex.addEventListener('pointerleave', off);
    ex.addEventListener('focusin', e => { const el = e.target.closest('[data-key]'); el ? on(el, true) : off(); });
    ex.addEventListener('focusout', e => { if (!ex.contains(e.relatedTarget)) off(); });

    /* ---- view change: keyed marks move from where they were; everything else cross-fades */
    const buttons = ex.querySelectorAll('.ex-controls [data-view]');
    buttons.forEach(btn => btn.addEventListener('click', () => {
      const id = btn.dataset.view;
      buttons.forEach(b => b.setAttribute('aria-pressed', String(b === btn)));
      ex.querySelectorAll('[data-units]').forEach(u => u.classList.toggle('is-active', u.dataset.units === id));
      for (const stack of ex.querySelectorAll('.ex-views')) {
        const from = stack.querySelector(':scope > .view.is-active');
        const to = stack.querySelector(`:scope > .view[data-view="${CSS.escape(id)}"]`);
        if (!to || from === to) continue;
        const visible = v => [...v.querySelectorAll('svg.chart')].find(s => s.getBoundingClientRect().width > 0);
        const before = new Map();
        const fromSvg = from && visible(from);
        if (fromSvg) fromSvg.querySelectorAll('.mk[data-key]').forEach(m => before.set(m.dataset.key + '|' + m.getAttribute('class'), m.getBoundingClientRect()));
        from && from.classList.remove('is-active');
        to.classList.add('is-active');
        if (still()) continue;
        const dur = css('--t-state', 320);
        const toSvg = visible(to);
        if (from) from.animate([{ opacity: 1, visibility: 'visible' }, { opacity: 0, visibility: 'visible' }], { duration: dur * 0.6, easing: EASE });
        to.animate([{ opacity: 0 }, { opacity: 1 }], { duration: dur * 0.6, easing: EASE });
        if (!toSvg) continue;
        const k = toSvg.getBoundingClientRect().width / (toSvg.viewBox.baseVal.width || 1);
        toSvg.querySelectorAll('.mk[data-key]').forEach(m => {
          const a = before.get(m.dataset.key + '|' + m.getAttribute('class'));
          if (!a || m.tagName === 'path') return;
          const b = m.getBoundingClientRect();
          if (!b.width || !b.height) return;
          const sx = a.width / b.width, sy = a.height / b.height;
          m.style.transformBox = 'fill-box';
          m.style.transformOrigin = '0 0';
          m.animate([
            { transform: `translate(${(a.left - b.left) / k}px, ${(a.top - b.top) / k}px) scale(${sx}, ${sy})` },
            { transform: 'none' }
          ], { duration: dur, easing: EASE });
        });
      }
    }));

    /* ---- arrival (opt-in per exhibit): bars grow once from the baseline, lines draw once */
    if (ex.hasAttribute('data-arrive') && !still() && 'IntersectionObserver' in window) {
      const r = ex.getBoundingClientRect();
      if (r.top > innerHeight) {
        const marks = () => [...ex.querySelectorAll('.view.is-active svg.chart')].filter(s => s.getBoundingClientRect().width > 0)
          .flatMap(s => [...s.querySelectorAll('.mk.bar, .mk.seg, .mk.line')]);
        const io = new IntersectionObserver(entries => {
          if (!entries.some(e => e.isIntersecting)) return;
          io.disconnect();
          const dur = css('--t-arrive', 560);
          marks().forEach((m, i) => {
            const delay = Math.min(i * 28, 280);
            if (m.tagName === 'path') {
              m.animate([{ strokeDasharray: '1 1', strokeDashoffset: 1 }, { strokeDasharray: '1 1', strokeDashoffset: 0 }], { duration: dur * 1.4, delay, easing: EASE, fill: 'backwards' });
            } else {
              m.style.transformBox = 'fill-box';
              m.style.transformOrigin = '0 50%';
              m.animate([{ transform: 'scaleX(0)' }, { transform: 'scaleX(1)' }], { duration: dur, delay, easing: EASE, fill: 'backwards' });
            }
          });
        }, { threshold: 0.35 });
        io.observe(ex);
      }
    }
  }

  /* ---- outline: marks the section and exhibit in view (state, not motion) */
  const outline = document.querySelector('.outline');
  if (outline && 'IntersectionObserver' in window) {
    const mark = (attr, id) => outline.querySelectorAll(`[data-${attr}]`).forEach(a =>
      a.dataset[attr] === id ? a.setAttribute('aria-current', 'location') : a.removeAttribute('aria-current'));
    const spy = new IntersectionObserver(entries => {
      for (const e of entries) {
        if (!e.isIntersecting) continue;
        if (e.target.matches('.cover, .kf')) { mark('sec', ''); mark('ex', ''); }
        else e.target.classList.contains('sec') ? mark('sec', e.target.id) : mark('ex', e.target.id);
      }
    }, {rootMargin: '-15% 0px -70% 0px'});
    document.querySelectorAll('.cover, .kf, .sec, .text .exhibit').forEach(el => spy.observe(el));
  }

  /* ---- tables: sort and filter; rows travel to their new places (FLIP) */
  for (const table of document.querySelectorAll('table.sortable')) {
    const tbody = table.tBodies[0];
    const ex = table.closest('.exhibit');
    const flip = mutate => {
      const rows = [...tbody.rows];
      const first = new Map(rows.map(r => [r, r.getBoundingClientRect().top]));
      mutate();
      if (still()) return;
      const dur = css('--t-sort', 240);
      rows.forEach(r => {
        if (r.hidden) return;
        const dy = first.get(r) - r.getBoundingClientRect().top;
        if (r.dataset.wasHidden === '1') {
          r.animate([{ opacity: 0 }, { opacity: 1 }], { duration: dur, easing: EASE });
        } else if (Math.abs(dy) > 0.5) {
          r.animate([{ transform: `translateY(${dy}px)` }, { transform: 'none' }], { duration: dur, easing: EASE });
        }
        delete r.dataset.wasHidden;
      });
    };
    table.querySelectorAll('th [data-sort]').forEach(btn => btn.addEventListener('click', () => {
      const th = btn.closest('th');
      const idx = [...th.parentElement.children].indexOf(th);
      const dir = th.getAttribute('aria-sort') === 'descending' ? 'ascending' : 'descending';
      table.querySelectorAll('th[aria-sort]').forEach(h => h.removeAttribute('aria-sort'));
      th.setAttribute('aria-sort', dir);
      const val = r => r.cells[idx].dataset.sv ?? r.cells[idx].textContent;
      const isNum = [...tbody.rows].every(r => val(r) === '' || !isNaN(parseFloat(val(r))));
      flip(() => {
        const sorted = [...tbody.rows].sort((a, b) => {
          const x = val(a), y = val(b);
          const c = isNum ? (parseFloat(x) || 0) - (parseFloat(y) || 0) : String(x).localeCompare(String(y));
          return dir === 'descending' ? -c : c;
        });
        tbody.append(...sorted);
      });
    }));
    const filters = ex ? ex.querySelectorAll('.t-filter [data-filter]') : [];
    filters.forEach(btn => btn.addEventListener('click', () => {
      const field = btn.dataset.filter;
      ex.querySelectorAll(`.t-filter [data-filter="${CSS.escape(field)}"]`).forEach(b => b.setAttribute('aria-pressed', String(b === btn)));
      const active = new Map();
      ex.querySelectorAll('.t-filter [aria-pressed="true"]').forEach(b => { if (b.dataset.value) active.set(b.dataset.filter, b.dataset.value); });
      const attr = f => 'f' + f.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '').replace(/-([a-z])/g, (_, c) => c.toUpperCase()).replace(/^./, c => c.toUpperCase());
      flip(() => {
        for (const r of tbody.rows) {
          const show = [...active].every(([f, v]) => r.dataset[attr(f)] === v);
          if (show && r.hidden) r.dataset.wasHidden = '1';
          r.hidden = !show;
        }
      });
    }));
  }
})();
