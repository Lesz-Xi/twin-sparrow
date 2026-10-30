// Print an edition page to PDF with its own print stylesheet (A4, running head, page numbers).
// Usage: node print_pdf.mjs <page.html> <out.pdf>
import {writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {launch} from './cdp.mjs';

const [src, dest] = process.argv.slice(2);
if (!src || !dest) { console.error('usage: node print_pdf.mjs <page.html> <out.pdf>'); process.exit(1); }
const b = await launch();
try {
  await b.media([{name: 'prefers-reduced-motion', value: 'reduce'}]);
  await b.open(resolve(src));
  const r = await b.send('Page.printToPDF', {preferCSSPageSize: true, printBackground: true, displayHeaderFooter: false});
  writeFileSync(dest, Buffer.from(r.data, 'base64'));
  console.log(JSON.stringify({wrote: resolve(dest), bytes: Buffer.from(r.data, 'base64').length, console_errors: b.consoleErrors}));
} finally {
  await b.close();
}
