// Node-only page shell for development plates and the specimen. Delivery is integrated source, never this page.
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
export const ARCH_CSS = readFileSync(join(HERE, "arch.css"), "utf8");

const escape = (text) => String(text).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

const PAGE_CSS = `
*{box-sizing:border-box}
body{margin:0;background:var(--arch-field);color:var(--arch-ink-2);font:14px/1.6 var(--arch-label-font);-webkit-font-smoothing:antialiased}
.arch-page{width:min(__WIDTH__px,100% - 32px);margin:48px auto 80px;display:grid;gap:40px}
.arch-page>h1{margin:0;font:600 13px/1.2 var(--arch-title-font);letter-spacing:.14em;text-transform:uppercase;color:var(--arch-ink-3)}
@media (max-width:640px){.arch-page{margin:16px auto 48px;gap:24px}}
`;

// k: the engine core module (engine/core/iso-kit.mjs); a host project passes its own vendored copy.
export function archPage({ k, title, body, theme = "paper", accent = "signal", width = 1180, script = "", heading = "" }) {
  if (!k?.ISO_CSS) throw new Error("archPage needs the engine core module as k");
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${escape(title)}</title><style>${k.ISO_CSS}${ARCH_CSS}${PAGE_CSS.replace("__WIDTH__", String(width))}</style></head><body class="iso" data-arch="${theme}" data-accent="${accent}"><main class="arch-page">${heading ? `<h1>${escape(heading)}</h1>` : ""}${body}</main>${script ? `<script type="module">${script.replace(/<\/(script)/gi, "<\\/$1")}</script>` : ""}</body></html>`;
}
