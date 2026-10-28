// Screenshot every exhibit (and the front matter) of an edition page, for review by eye.
// Usage: node shoot.mjs <page.html> <out-dir> [--width 1280] [--scheme light|dark] [--reduced] [--tag name]
import {mkdirSync, writeFileSync} from 'node:fs';
import {join, resolve} from 'node:path';
import {launch, sleep} from './cdp.mjs';

const args = process.argv.slice(2);
const opt = (name, fallback) => { const i = args.indexOf('--' + name); return i >= 0 ? args[i + 1] : fallback; };
const [file, outDir] = args;
if (!file || !outDir) { console.error('usage: node shoot.mjs <page.html> <out-dir> [--width 1280] [--scheme light|dark] [--reduced] [--tag name]'); process.exit(1); }
const width = Number(opt('width', 1280));
const scheme = opt('scheme', 'light');
const tag = opt('tag', `${width}-${scheme}${args.includes('--reduced') ? '-rm' : ''}`);
mkdirSync(outDir, {recursive: true});

const b = await launch();
try {
  await b.viewport(width, 900);
  await b.media([{name: 'prefers-color-scheme', value: scheme}, {name: 'prefers-reduced-motion', value: args.includes('--reduced') ? 'reduce' : 'no-preference'}]);
  await b.open(resolve(file));
  // scroll through once so opt-in arrival motion completes, then return to the top
  const h = await b.evaluate('document.documentElement.scrollHeight');
  for (let y = 0; y < h; y += 700) { await b.evaluate(`scrollTo(0, ${y})`); await sleep(60); }
  await sleep(1200);
  await b.evaluate('scrollTo(0, 0)');
  if (args.includes('--strips')) {
    // the whole page, top to bottom, in strips of 1000px at full width
    const total = await b.evaluate('document.documentElement.scrollHeight');
    const width = await b.evaluate('innerWidth');
    const shots = [];
    for (let y = 0, i = 1; y < total; y += 1000, i++) {
      const r = await b.send('Page.captureScreenshot', {format: 'png', captureBeyondViewport: true,
        clip: {x: 0, y, width, height: Math.min(1000, total - y), scale: 1}});
      const name = `${tag}-strip${String(i).padStart(2, '0')}.png`;
      writeFileSync(join(outDir, name), Buffer.from(r.data, 'base64'));
      shots.push(name);
    }
    const overflow = await b.evaluate('document.documentElement.scrollWidth > innerWidth');
    console.log(JSON.stringify({tag, strips: shots.length, height: total, horizontal_overflow: overflow, console_errors: b.consoleErrors}));
    await b.close();
    process.exit(0);
  }
  const boxes = await b.evaluate(`[...document.querySelectorAll('.cover, .kf, .exhibit')].map(el => {
    const r = el.getBoundingClientRect();
    return {id: el.id || el.className.split(' ')[0], x: Math.max(0, r.left - 12), y: r.top + scrollY - 12, w: Math.min(innerWidth, r.width + 24), h: r.height + 24};
  })`);
  const out = [];
  for (const box of boxes) {
    const r = await b.send('Page.captureScreenshot', {format: 'png', captureBeyondViewport: true,
      clip: {x: box.x, y: box.y, width: box.w, height: box.h, scale: 1}});
    const name = `${tag}-${box.id}.png`;
    writeFileSync(join(outDir, name), Buffer.from(r.data, 'base64'));
    out.push(name);
  }
  const overflow = await b.evaluate('document.documentElement.scrollWidth > innerWidth');
  console.log(JSON.stringify({tag, shots: out.length, horizontal_overflow: overflow, console_errors: b.consoleErrors}, null, 0));
} finally {
  await b.close();
}
