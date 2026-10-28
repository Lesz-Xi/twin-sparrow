// Behaviour checks for an edition page in headless Chrome (references/motion.md, §8 of the plan).
// Usage: node qa_motion.mjs <page.html> [--out receipt.json]
// Checks what can be checked mechanically: linking, readout, view change, table sort/filter, arrival,
// reduced motion (same end state, no running animations), print media, overflow and console errors.
// It does not judge taste.
import {writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {launch, sleep} from './cdp.mjs';

const args = process.argv.slice(2);
const file = resolve(args[0] || '');
const outIdx = args.indexOf('--out');
const checks = [], skipped = [];
const check = (name, ok, detail = '') => { checks.push({name, ok: Boolean(ok), detail}); };
// a page without a feature (no bar chart, no data table) skips its check, and the receipt says so
const skip = (name, why) => { if (!skipped.some(s => s.name === name)) skipped.push({name, why}); };
const b = await launch();
const center = sel => b.evaluate(`(() => { const el = document.querySelector(${JSON.stringify(sel)}); if (!el) return null;
  el.scrollIntoView({block: 'center'}); const r = el.getBoundingClientRect(); return {x: r.left + r.width / 2, y: r.top + r.height / 2}; })()`);
const hover = async sel => { const p = await center(sel); if (!p) return false; await b.send('Input.dispatchMouseEvent', {type: 'mouseMoved', ...p}); await sleep(220); return true; };
const click = async sel => { const p = await center(sel); if (!p) return false;
  for (const type of ['mousePressed', 'mouseReleased']) await b.send('Input.dispatchMouseEvent', {type, ...p, button: 'left', clickCount: 1});
  return true; };
const running = () => b.evaluate(`document.getAnimations().filter(a => a.playState === 'running').length`);

async function session(reduced) {
  const tag = reduced ? 'reduced' : 'motion';
  await b.viewport(390, 844);
  await b.media([{name: 'prefers-reduced-motion', value: reduced ? 'reduce' : 'no-preference'}, {name: 'prefers-color-scheme', value: 'light'}]);
  await b.open(file);
  // innerWidth grows to fit overflowing content on a phone, so compare with the 390px the page was given
  check(`${tag}: no horizontal overflow at 390px`, !(await b.evaluate('document.documentElement.scrollWidth > document.documentElement.clientWidth')));

  // the theme switch: a press turns the page dark, the thumb ends at the moon and the switch says so; a second press
  // turns it back. The page is then returned to the system theme for the checks that follow.
  const SW = `document.querySelector('.theme[role="switch"]')`;
  const state = `(() => { const s = ${SW}; return {checked: s.getAttribute('aria-checked'), bg: getComputedStyle(document.body).backgroundColor,
    x: new DOMMatrix(getComputedStyle(s.querySelector('.theme-thumb')).transform).m41}; })()`;
  if (await b.evaluate(`Boolean(${SW})`)) {
    const before = await b.evaluate(state);
    await b.evaluate(`${SW}.click()`); await sleep(450);
    const dark = await b.evaluate(state);
    await b.evaluate(`${SW}.click()`); await sleep(450);
    const back = await b.evaluate(state);
    await b.evaluate(`(() => { try { localStorage.removeItem('cp-theme'); } catch (e) {} delete document.documentElement.dataset.theme; ${SW}.setAttribute('aria-checked', 'false'); })()`);
    check(`${tag}: the theme switch turns the page dark and back, and reports it`,
      before.checked === 'false' && dark.checked === 'true' && back.checked === 'false' && dark.bg !== before.bg && back.bg === before.bg
        && before.x === 0 && dark.x === 16 && back.x === 0, JSON.stringify({before, dark, back}));
  } else skip('the theme switch turns the page dark and back, and reports it', 'no theme switch on the page');

  // arrival: an opt-in exhibit below the fold animates once when it scrolls in (never under reduced motion)
  const arrive = await b.evaluate(`(() => { const ex = document.querySelector('.exhibit[data-arrive]'); if (!ex) return null;
    return {below: ex.getBoundingClientRect().top > innerHeight}; })()`);
  if (arrive) {
    await b.evaluate(`document.querySelector('.exhibit[data-arrive]').scrollIntoView({block: 'center'})`);
    await sleep(120);
    const n = await running();
    if (reduced) check(`${tag}: arrival does not animate`, n === 0, `${n} running`);
    else if (arrive.below) check(`${tag}: arrival animates once in view`, n > 0, `${n} running`);
    await sleep(1400);
  }

  // linked highlight + readout on a chart mark: a bar if the page has one, else a dot or a segment
  const ex = await b.evaluate(`['.mk.bar', '.mk.dot', '.mk.seg'].map(m => '.exhibit .chart.v-narrow ' + m).find(s => document.querySelector(s)) || ''`);
  if (ex) {
    await hover(ex);
    const linked = await b.evaluate(`(() => { const ex = document.querySelector('.exhibit.is-linked'); if (!ex) return null;
      const on = [...ex.querySelectorAll('.is-on')]; const keys = new Set(on.map(e => e.dataset.key));
      return {on: on.length, keys: keys.size, readout: ex.querySelector('.ex-readout')?.textContent || ''}; })()`);
    check(`${tag}: hover links one datum across chart and table`, linked && linked.keys === 1 && linked.on >= 2, JSON.stringify(linked));
    check(`${tag}: readout shows the hovered value`, linked && /\d/.test(linked.readout), linked?.readout);
    await b.send('Input.dispatchMouseEvent', {type: 'mouseMoved', x: 2, y: 2});
    await sleep(200);
  } else skip('hover links one datum; readout shows the value', 'no bar, dot or segment mark on the page');

  // keyboard: focusing a data row does what hover does
  const focused = await b.evaluate(`(() => { const ex = document.querySelector('.exhibit[data-arrive] .ex-data tr[data-key]') ?
      document.querySelector('.exhibit[data-arrive]') : document.querySelector('.ex-data tr[data-key]')?.closest('.exhibit');
    if (!ex) return null; ex.querySelector('.ex-data').open = true; const row = ex.querySelector('.ex-data tr[data-key]');
    row.focus(); return {linked: ex.classList.contains('is-linked'), on: ex.querySelectorAll('.is-on').length}; })()`);
  if (focused) check(`${tag}: keyboard focus on a data row links like hover`, focused.linked && focused.on >= 2, JSON.stringify(focused));
  else skip('keyboard focus on a data row links like hover', 'no chart with a data table on the page');

  // view change: the frame holds, keyed marks move (or switch at once under reduced motion)
  const viewEx = await b.evaluate(`document.querySelector('.ex-controls [data-view][aria-pressed="false"]')?.closest('.exhibit').id || ''`);
  if (viewEx) {
    const before = await b.evaluate(`document.querySelector('#${viewEx} .ex-views').getBoundingClientRect().height`);
    await click(`#${viewEx} .ex-controls [data-view][aria-pressed="false"]`);
    await sleep(40);
    const n = await running();
    const state = await b.evaluate(`(() => { const ex = document.getElementById('${viewEx}');
      const pressed = ex.querySelector('.ex-controls [aria-pressed="true"]').dataset.view;
      return {pressed, active: [...ex.querySelectorAll('.view.is-active')].every(v => v.dataset.view === pressed),
        height: ex.querySelector('.ex-views').getBoundingClientRect().height}; })()`);
    check(`${tag}: view button switches every panel to that view`, state.active, JSON.stringify(state));
    check(`${tag}: the frame holds (no height jump)`, Math.abs(state.height - before) < 1, `${before} -> ${state.height}`);
    check(reduced ? `${tag}: view change has no animation` : `${tag}: view change animates`, reduced ? n === 0 : n > 0, `${n} running`);
    await sleep(500);
  }

  // table: sort keeps the same rows (on a table with an initial sort); filter shows only matching rows (on a table with filters)
  const tableEx = await b.evaluate(`document.querySelector('table.sortable th[aria-sort]')?.closest('.exhibit').id || ''`);
  if (!tableEx) skip('sorting keeps the same rows and reverses them', 'no table exhibit with an initial sort');
  if (tableEx) {
    const ids = () => b.evaluate(`[...document.querySelectorAll('#${tableEx} tbody tr')].filter(r => !r.hidden).map(r => r.dataset.key)`);
    const before = await ids();
    await b.evaluate(`document.querySelector('#${tableEx} th [data-sort]').scrollIntoView({block: 'center'})`);
    await b.evaluate(`document.querySelector('#${tableEx} th[aria-sort] [data-sort]').click()`);
    await sleep(30);
    const n = await running();
    const after = await ids();
    check(`${tag}: sorting keeps the same rows`, before.length === after.length && [...before].sort().join() === [...after].sort().join());
    check(`${tag}: sorting reverses the order`, before.join() !== after.join() && before[0] === after[after.length - 1], `${before[0]} -> ${after[after.length - 1]}`);
    check(reduced ? `${tag}: sort has no animation` : `${tag}: rows travel when sorted`, reduced ? n === 0 : n > 0, `${n} running`);
    await sleep(400);
  }
  const filterEx = await b.evaluate(`document.querySelector('.exhibit .t-filter')?.closest('.exhibit').id || ''`);
  if (!filterEx) skip('a filter shows only matching rows; All restores them', 'no table exhibit with filters');
  if (filterEx) {
    const ids = () => b.evaluate(`[...document.querySelectorAll('#${filterEx} tbody tr')].filter(r => !r.hidden).map(r => r.dataset.key)`);
    const before = await ids();
    const flt = await b.evaluate(`(() => { const btn = document.querySelector('#${filterEx} .t-filter [data-value]:not([data-value=""])');
      btn.click(); const f = btn.dataset.filter, v = btn.dataset.value;
      const shown = [...document.querySelectorAll('#${filterEx} tbody tr')].filter(r => !r.hidden);
      return {value: v, shown: shown.length, ok: shown.every(r => Object.entries(r.dataset).some(([k, x]) => k.startsWith('f') && x === v))}; })()`);
    check(`${tag}: a filter shows only matching rows`, flt.ok && flt.shown > 0, JSON.stringify(flt));
    await b.evaluate(`document.querySelector('#${filterEx} .t-filter [data-value=""]').click()`);
    await sleep(400);
    check(`${tag}: "All" restores every row`, (await ids()).length === before.length);
  }
  // margin notes on a phone: closed until tapped, then open below their line
  const sn = await b.evaluate(`(() => { const ref = document.querySelector('.sn-ref'); if (!ref) return null;
    const note = document.getElementById(ref.htmlFor).nextElementSibling;
    const before = getComputedStyle(note).display; ref.click();
    return {before, after: getComputedStyle(note).display}; })()`);
  if (sn) check(`${tag}: a margin note opens when its number is tapped`, sn.before === 'none' && sn.after !== 'none', JSON.stringify(sn));
  check(`${tag}: no console errors`, b.consoleErrors.length === 0, b.consoleErrors.join(' | ').slice(0, 300));
}

async function desktop() {
  await b.viewport(1440, 900);
  await b.media([{name: 'prefers-reduced-motion', value: 'no-preference'}, {name: 'prefers-color-scheme', value: 'light'}]);
  await b.open(file);
  // readouts: every exhibit with a readout answers hover with a value and a sentence, inside its own box
  const exIds = await b.evaluate(`[...document.querySelectorAll('.exhibit')].filter(ex => ex.querySelector('.ex-readout')).map(ex => ex.id)`);
  const weak = [];
  for (const id of exIds) {
    const p = await b.evaluate(`(() => { const ex = document.getElementById('${id}'); ex.scrollIntoView({block: 'center'});
      const svg = [...ex.querySelectorAll('.view.is-active svg.chart')].find(s => s.getBoundingClientRect().width > 0);
      const el = (svg && (svg.querySelector('.xcol .hit') || svg.querySelector('.hit') || svg.querySelector('.node'))) || ex.querySelector('td[data-read]');
      if (!el) return null; const r = el.getBoundingClientRect(); return {x: r.left + r.width / 2, y: r.top + r.height / 2}; })()`);
    if (!p) { weak.push(id + ': no hover target'); continue; }
    await b.send('Input.dispatchMouseEvent', {type: 'mouseMoved', ...p}); await sleep(160);
    const r = await b.evaluate(`(() => { const ex = document.getElementById('${id}'), o = ex.querySelector('.ex-readout');
      const v = o.querySelector('b')?.textContent || '', s = o.querySelector('span')?.textContent || '';
      const er = ex.getBoundingClientRect(), orr = o.getBoundingClientRect();
      return {v, s, inside: orr.right <= er.right + 1 && orr.left >= er.left - 1, lines: Math.round(orr.height / 18)}; })()`);
    if (!r.v || r.s.split(' ').length < 4 || !r.inside || r.lines !== 1) weak.push(`${id}: ${JSON.stringify(r)}`);
    await b.send('Input.dispatchMouseEvent', {type: 'mouseMoved', x: 2, y: 2}); await sleep(80);
  }
  check('desktop: every readout gives a value and a sentence, on one line, inside its exhibit', weak.length === 0, weak.join(' | ').slice(0, 300));
  // pointing at a category label still answers (labels never take the pointer)
  const lab = await b.evaluate(`(() => { const svg = [...document.querySelectorAll('.view.is-active svg.chart')].find(s => s.getBoundingClientRect().width > 0 && s.querySelector('.lab'));
    if (!svg) return null; const t = svg.querySelector('.lab'); t.scrollIntoView({block: 'center'}); const r = t.getBoundingClientRect();
    return {x: r.left + r.width / 2, y: r.top + r.height / 2, id: svg.closest('.exhibit').id}; })()`);
  if (lab) {
    await b.send('Input.dispatchMouseEvent', {type: 'mouseMoved', x: lab.x, y: lab.y}); await sleep(160);
    const labOut = await b.evaluate(`document.getElementById('${lab.id}').querySelector('.ex-readout').textContent`);
    check('desktop: pointing at a category label still reads the row', labOut.length > 0, labOut);
    await b.send('Input.dispatchMouseEvent', {type: 'mouseMoved', x: 2, y: 2}); await sleep(80);
  } else skip('pointing at a category label still reads the row', 'no labelled chart on the page');
  // small multiples: one year marks every panel
  const multi = await b.evaluate(`(() => { const ex = [...document.querySelectorAll('.exhibit')].find(e => e.querySelectorAll('.ex-panel').length > 1 && e.querySelector('.xcol'));
    if (!ex) return null; ex.scrollIntoView({block: 'center'});
    const svg = [...ex.querySelectorAll('.ex-panel')[1].querySelectorAll('svg.chart')].find(s => s.getBoundingClientRect().width > 0);
    const r = svg.querySelectorAll('.xcol .hit')[3].getBoundingClientRect(); return {id: ex.id, x: r.left + r.width / 2, y: r.top + r.height / 2, panels: ex.querySelectorAll('.ex-panel').length}; })()`);
  if (multi) {
    await b.send('Input.dispatchMouseEvent', {type: 'mouseMoved', x: multi.x, y: multi.y}); await sleep(200);
    const shown = await b.evaluate(`[...document.getElementById('${multi.id}').querySelectorAll('.xcol.is-on')].filter(g => g.getBoundingClientRect().width > 0).length`);
    check('desktop: a year in one panel is marked in every panel', shown === multi.panels, `${shown} of ${multi.panels}`);
    await b.send('Input.dispatchMouseEvent', {type: 'mouseMoved', x: 2, y: 2}); await sleep(80);
  }
  const side = await b.evaluate(`(() => { const note = document.querySelector('.sn'); if (!note) return null;
    const p = note.closest('p').getBoundingClientRect(), n = note.getBoundingClientRect();
    return {beside: n.left >= p.right - 1, float: getComputedStyle(note).float}; })()`);
  if (side) check('desktop: margin notes sit beside the text, not in it', side.beside && side.float === 'right', JSON.stringify(side));
  const secs = await b.evaluate(`[...document.querySelectorAll('.sec')].map(s => s.id)`);
  if (secs.length > 1 && await b.evaluate(`!!document.querySelector('.outline')`)) {
    await b.evaluate(`window.scrollTo(0, document.getElementById(${JSON.stringify(secs[1])}).getBoundingClientRect().top + scrollY - innerHeight * 0.2)`);
    await sleep(400);
    const cur = await b.evaluate(`[...document.querySelectorAll('.outline [data-sec][aria-current]')].map(a => a.dataset.sec)`);
    check('desktop: the outline marks the section in view', cur.length === 1 && cur[0] === secs[1], JSON.stringify(cur));
    await b.evaluate('window.scrollTo(0, 0)');
    await sleep(400);
    const top = await b.evaluate(`document.querySelectorAll('.outline [aria-current]').length`);
    check('desktop: at the title, the outline marks nothing', top === 0, `${top} marked`);
    // the section in view changes colour only: its numeral takes the accent, and no heading rewraps the rail
    const steady = await b.evaluate(`(() => { const links = [...document.querySelectorAll('.o-sec>a')];
      const moved = links.filter(a => { const h = a.getBoundingClientRect().height; a.setAttribute('aria-current', 'true');
        const h2 = a.getBoundingClientRect().height; a.removeAttribute('aria-current'); return h2 !== h; }).map(a => a.dataset.sec);
      const n = a => getComputedStyle(a.querySelector('.o-n')).color, off = n(links[0]);
      links[1].setAttribute('aria-current', 'true'); const on = n(links[1]); links[1].removeAttribute('aria-current');
      const probe = document.body.appendChild(document.createElement('span')); probe.style.color = 'var(--m-a)';
      const accent = getComputedStyle(probe).color; probe.remove();
      return {moved, numeral: on === accent && on !== off ? true : {on, off, accent}}; })()`);
    check('desktop: the section in view lights its numeral and moves nothing in the rail', steady.moved.length === 0 && steady.numeral === true, JSON.stringify(steady));
  }
}

try {
  await session(false);
  await session(true);
  await desktop();
  // print media: controls hidden, wide charts shown, all-states exhibits show every view
  await b.viewport(1280, 900);
  await b.media([], 'print');
  await b.open(file);
  const pr = await b.evaluate(`(() => {
    const vis = el => el && el.getClientRects().length > 0;   // rendered at all, whatever hides it
    const ctrl = [...document.querySelectorAll('.ex-controls, .ex-data, .t-filter, .ex-readout, .theme, .outline, .ex-back, .kf-hint')].some(vis);
    // single-panel exhibits print their wide charts; panel grids print their narrow charts so type stays legible
    const shown = s => getComputedStyle(s).display !== 'none';
    const single = [...document.querySelectorAll('.ex-grid:not(.ex-grid-2) svg.chart, .ex-views svg.chart')].filter(s => !s.closest('.ex-grid-2'));
    const grid = [...document.querySelectorAll('.ex-grid-2 svg.chart')];
    const wide = single.filter(s => s.classList.contains('v-wide')).every(shown) && grid.filter(s => s.classList.contains('v-narrow')).every(shown);
    const narrow = single.filter(s => s.classList.contains('v-narrow')).some(shown) || grid.filter(s => s.classList.contains('v-wide')).some(shown);
    const all = [...document.querySelectorAll('.exhibit[data-print="all-states"]')].every(ex =>
      [...ex.querySelectorAll('.view')].every(v => getComputedStyle(v).display !== 'none' && getComputedStyle(v).visibility !== 'hidden'));
    return {controls_visible: ctrl, wide_shown: wide, narrow_shown: narrow, all_states_shown: all}; })()`);
  check('print: controls, data toggles, filters, readouts, the rail and key-finding links are hidden', !pr.controls_visible);
  check('print: single charts print wide; panel grids print their narrow layout', pr.wide_shown && !pr.narrow_shown);
  check('print: "all-states" exhibits print every view', pr.all_states_shown);
} finally {
  await b.close();
}
const failed = checks.filter(c => !c.ok);
const receipt = {tool: 'create-paper qa_motion.mjs', page: file, scope: 'mechanical behaviour checks in headless Chrome; not a judgement of taste', checks, passed: checks.length - failed.length, failed: failed.length, skipped};
if (outIdx >= 0) writeFileSync(args[outIdx + 1], JSON.stringify(receipt, null, 2) + '\n');
for (const c of checks) console.log(`${c.ok ? 'PASS' : 'FAIL'}  ${c.name}${c.ok || !c.detail ? '' : '  — ' + c.detail}`);
for (const s of skipped) console.log(`SKIP  ${s.name}  — ${s.why}`);
console.log(`${receipt.passed}/${checks.length} passed${skipped.length ? `, ${skipped.length} skipped` : ''}`);
process.exit(failed.length ? 1 : 0);
