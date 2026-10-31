#!/usr/bin/env node
// arch-lint — does a built plate obey the drawing standard? Runs in headless Chrome through engine/browser/drive.mjs.
//   node arch-lint.mjs <page.html> [--select .arch-sheet] [--width 1440] [--height 1100] [--json]
// Exits 1 when any check fails. Run it at 1440 and again at --width 390 (the text floor is measured as rendered).
import { spawn } from "node:child_process";
import { mkdtempSync, writeFileSync, rmSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

// Runs in the page. Self-contained: no closures over module scope.
export function archLint({ select = ".arch-sheet", textFloor = 6.5 } = {}) {
  const root = document.querySelector(select);
  if (!root) return { pass: false, checks: [{ name: "target", pass: false, detail: `nothing matches ${select}` }] };
  const checks = [];
  const push = (name, pass, detail) => checks.push({ name, pass: Boolean(pass), detail });
  const svgs = [...root.querySelectorAll("svg.iso-svg")];
  const inDefs = (el) => Boolean(el.closest("defs, pattern, clipPath, mask, marker, symbol"));
  const visible = (el) => {
    const cs = getComputedStyle(el);
    if (cs.display === "none" || cs.visibility === "hidden") return false;
    let alpha = 1;
    for (let n = el; n && n !== document.documentElement; n = n.parentElement) alpha *= Number(getComputedStyle(n).opacity);
    return alpha > 0.05;
  };
  const graphics = svgs.flatMap((svg) => [...svg.querySelectorAll("path, circle, rect, line, polyline, polygon, ellipse, text")]).filter((el) => !inDefs(el) && visible(el));

  // 1 · pen tiers: at least three distinct weights, heaviest ≥ 3× lightest (an underlay shows half its stroke)
  const widths = new Map();
  for (const el of graphics) {
    if (el.tagName === "text") continue;
    const cs = getComputedStyle(el);
    if (cs.stroke === "none") continue;
    const w = parseFloat(cs.strokeWidth);
    if (!(w > 0)) continue;
    const key = Math.round((el.classList.contains("arch-profile") ? w / 2 : w) * 10) / 10;
    widths.set(key, (widths.get(key) || 0) + 1);
  }
  const tiers = [...widths.keys()].sort((a, b) => a - b);
  const ratio = tiers.length ? tiers[tiers.length - 1] / tiers[0] : 0;
  push("pen tiers", tiers.length >= 3 && ratio >= 3, `${tiers.length} weights (${tiers.join(" / ")} px), heavy:light ${ratio.toFixed(1)}:1`);

  // 2 · one accent: saturated hue families inside the drawings (unless a material palette is declared)
  const hsl = (value) => {
    const m = value.match(/rgba?\(([^)]+)\)/);
    if (!m) return null;
    const [r, g, b, a = 1] = m[1].split(/[ ,/]+/).filter(Boolean).map(Number);
    if (a < 0.05) return null;
    const [R, G, B] = [r / 255, g / 255, b / 255];
    const max = Math.max(R, G, B), min = Math.min(R, G, B), l = (max + min) / 2;
    if (max === min) return [0, 0, l];
    const d = max - min, s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    const h = max === R ? ((G - B) / d + (G < B ? 6 : 0)) * 60 : max === G ? ((B - R) / d + 2) * 60 : ((R - G) / d + 4) * 60;
    return [h, s, l];
  };
  const families = [];
  for (const el of graphics) {
    const cs = getComputedStyle(el);
    for (const prop of ["fill", "stroke"]) {
      const v = cs[prop];
      if (!v || v === "none" || v.startsWith("url")) continue;
      const c = hsl(v);
      if (!c || c[1] < 0.25 || c[2] < 0.08 || c[2] > 0.97) continue;
      const hit = families.find((h) => Math.min(Math.abs(h - c[0]), 360 - Math.abs(h - c[0])) < 25);
      if (hit == null) families.push(c[0]);
    }
  }
  const palette = root.dataset.palette;
  push("one accent", palette ? true : families.length <= 1, palette ? `material palette "${palette}" declared · ${families.length} hue families` : `${families.length} saturated hue famil${families.length === 1 ? "y" : "ies"} (${families.map((h) => Math.round(h) + "°").join(", ") || "monochrome"})`);

  // 3 · no blur, no halo: mass comes from poché, ground and shadow, never from soft focus
  const blurred = [...root.querySelectorAll("*")].filter((el) => {
    const cs = getComputedStyle(el);
    return (cs.filter && cs.filter.includes("blur")) || (el.classList.contains("iso-halo") && visible(el));
  });
  push("no blur or halo", blurred.length === 0, `${blurred.length} blurred or halo elements`);

  // 4 · every sheet has a title block with a sheet number; every drawing has a title
  const tb = root.querySelector(".arch-titleblock");
  const sheetNo = tb?.querySelector(".arch-tb-sheet")?.textContent.trim();
  const drawings = [...root.querySelectorAll(".arch-drawing")];
  const untitled = drawings.filter((d) => !d.querySelector(".arch-dtitle .arch-name")?.textContent.trim());
  push("title block", tb && sheetNo && drawings.length && !untitled.length, tb ? `sheet ${sheetNo || "—"} · ${drawings.length} drawings · ${untitled.length} untitled` : "no .arch-titleblock");

  // 6 · every leader's dot lands inside the fill of the part it names
  const dots = [...root.querySelectorAll(".arch-dot[data-target]")];
  const misses = [];
  for (const d of dots) {
    const box = d.getBoundingClientRect();
    const cx = box.left + box.width / 2, cy = box.top + box.height / 2;
    const svg = d.ownerSVGElement;
    const named = [...svg.querySelectorAll(`[data-part="${CSS.escape(d.dataset.target)}"]`)];
    const FILLS = ".iso-fill, .arch-solid-2d, .arch-face, .arch-poche-2d, .arch-tone-2d, .arch-hatch, .arch-swatch, .arch-zone";
    const fills = named.flatMap((t) => (t.matches(FILLS) ? [t] : [...t.querySelectorAll(FILLS)]));
    const hit = fills.some((el) => {
      const m = el.getScreenCTM();
      return m && el.isPointInFill(new DOMPoint(cx, cy).matrixTransform(m.inverse()));
    });
    if (!hit) misses.push(d.dataset.target + (named.length ? "" : " (no such part)"));
  }
  push("leaders land on their part", !misses.length, `${dots.length} leaders${misses.length ? ` · off target: ${misses.join(", ")}` : ""}`);

  // geometry helpers in client px
  const polyOf = (el) => {
    const nums = (el.getAttribute("d") || "").match(/-?\d*\.?\d+(?:e-?\d+)?/gi)?.map(Number) || [];
    const m = el.getScreenCTM();
    const pts = [];
    for (let i = 0; i + 1 < nums.length; i += 2) pts.push(new DOMPoint(nums[i], nums[i + 1]).matrixTransform(m));
    return pts.map((p) => [p.x, p.y]);
  };
  const crosses = (a, b, c, d) => {
    const o = (p, q, r) => Math.sign((q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]));
    return o(a, b, c) * o(a, b, d) < 0 && o(c, d, a) * o(c, d, b) < 0;
  };
  const segs = (pts) => pts.slice(1).map((p, i) => [pts[i], p]);

  // 7 · leaders never cross one another
  const leaders = [...root.querySelectorAll('[data-role="leader"]')].map((el) => ({ el, s: segs(polyOf(el)) }));
  let crossings = 0;
  for (let i = 0; i < leaders.length; i++) for (let j = i + 1; j < leaders.length; j++) if (leaders[i].el.ownerSVGElement === leaders[j].el.ownerSVGElement) for (const a of leaders[i].s) for (const b of leaders[j].s) if (crosses(a[0], a[1], b[0], b[1])) crossings++;
  push("leaders do not cross", crossings === 0, `${leaders.length} leaders · ${crossings} crossings`);

  // 8 · every extension line meets a dimension line (they float by convention, so prove they belong)
  const exts = [...root.querySelectorAll('[data-role="ext"]')];
  const dims = [...root.querySelectorAll('[data-role="dim"]')].map((el) => ({ svg: el.ownerSVGElement, s: segs(polyOf(el)) }));
  const toSeg = (p, a, b) => {
    const dx = b[0] - a[0], dy = b[1] - a[1], L = dx * dx + dy * dy || 1;
    const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / L));
    return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy);
  };
  // a dimension line ends on its extension lines (or crosses them)
  const lonely = exts.filter((el) => {
    const [a, b] = polyOf(el);
    return !dims.some((d) => d.svg === el.ownerSVGElement && d.s.some(([c, e]) => toSeg(c, a, b) < 1.5 || toSeg(e, a, b) < 1.5 || crosses(a, b, c, e)));
  });
  push("dimensions are whole", !lonely.length, `${exts.length} extension lines · ${dims.length} dimension lines${lonely.length ? ` · ${lonely.length} meet no dimension` : ""}`);

  // 9 · free ends only where drafting allows them (extension, break, grid, section-cut tails, ground lines, sun rays); engine solids carry their own rules
  const freeBad = [...root.querySelectorAll("[data-free]")].filter((el) => !el.closest(".iso-solid") && !["ext", "break", "grid", "cutline", "ground", "ray"].includes(el.dataset.role));
  push("free ends are conventional", !freeBad.length, `${freeBad.length} unjustified free ends`);

  // 10 · layers: ground, shadow and stipple under every solid; people above the ground
  let disorder = 0;
  for (const svg of svgs) {
    const firstSolid = svg.querySelector(".iso-solid, .arch-underlay");
    const grounds = [...svg.querySelectorAll(".arch-ground, .arch-shadow, .arch-stipples")];
    if (firstSolid) disorder += grounds.filter((g) => g.compareDocumentPosition(firstSolid) & Node.DOCUMENT_POSITION_PRECEDING).length;
    const lastGround = grounds.at(-1);
    if (lastGround) disorder += [...svg.querySelectorAll(".arch-person")].filter((p) => p.compareDocumentPosition(lastGround) & Node.DOCUMENT_POSITION_FOLLOWING).length;
  }
  push("layer order", disorder === 0, `${disorder} ground/person layers out of order`);

  // 11 · weights come from pens, never from inline stroke widths
  const inline = [...root.querySelectorAll("[stroke-width], [style*='stroke-width']")].filter((el) => !inDefs(el));
  push("no inline stroke widths", !inline.length, `${inline.length} inline widths`);

  // 12 · text floor, as rendered at this viewport
  let minText = Infinity, minWhat = "";
  for (const el of graphics.filter((g) => g.tagName === "text")) {
    const m = el.getScreenCTM();
    const px = parseFloat(getComputedStyle(el).fontSize) * (m ? Math.hypot(m.a, m.b) : 1);
    if (px < minText) { minText = px; minWhat = el.textContent; }
  }
  for (const el of [...root.querySelectorAll(".arch-legend, .arch-titleblock, .arch-dtitle, .arch-note")].flatMap((n) => [...n.querySelectorAll("*")])) {
    if (!el.childNodes.length || ![...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())) continue;
    const px = parseFloat(getComputedStyle(el).fontSize);
    if (px < minText) { minText = px; minWhat = el.textContent.trim().slice(0, 24); }
  }
  push("text floor", minText >= textFloor, Number.isFinite(minText) ? `smallest ${minText.toFixed(1)} px ("${minWhat}") · floor ${textFloor} px at ${innerWidth}px wide` : "no text");

  // 13 · no horizontal page overflow
  const over = document.documentElement.scrollWidth - innerWidth;
  push("no horizontal overflow", over <= 1, `${Math.max(0, over)} px overflow at ${innerWidth}px`);

  return { pass: checks.every((c) => c.pass), width: innerWidth, checks };
}

const isMain = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const argv = process.argv.slice(2);
  if (!argv.length || argv.includes("--help")) {
    console.log("node arch-lint.mjs <page.html> [--select .arch-sheet] [--width 1440] [--height 1100] [--json]");
    process.exit(argv.length ? 0 : 1);
  }
  const take = (flag, fallback) => {
    const at = argv.indexOf(flag);
    if (at < 0) return fallback;
    const value = argv[at + 1];
    argv.splice(at, 2);
    return value;
  };
  const select = take("--select", ".arch-sheet");
  const width = take("--width", "1440");
  const height = take("--height", "1100");
  const floor = Number(take("--text-floor", "6.5"));
  const json = argv.includes("--json");
  const engine = join(dirname(fileURLToPath(import.meta.url)), "..", "engine");
  const page = argv.find((a) => !a.startsWith("--"));
  const drive = join(engine, "browser", "drive.mjs");
  if (!existsSync(drive)) {
    console.error(`arch-lint: drive.mjs not found at ${drive}`);
    process.exit(2);
  }
  const dir = mkdtempSync(join(tmpdir(), "arch-lint-"));
  const actions = join(dir, "actions.json");
  writeFileSync(actions, JSON.stringify([["wait", 500], ["eval", `(${archLint.toString()})(${JSON.stringify({ select, textFloor: floor })})`]]));
  const child = spawn(process.execPath, [drive, resolve(page), "--actions", actions, "--width", width, "--height", height], { stdio: ["ignore", "pipe", "inherit"] });
  let out = "";
  child.stdout.on("data", (chunk) => (out += chunk));
  child.on("exit", (code) => {
    rmSync(dir, { recursive: true, force: true });
    const line = out.split("\n").find((l) => l.startsWith("eval: "));
    if (!line) {
      console.error(`arch-lint: no result from drive.mjs (exit ${code})\n${out}`);
      process.exit(2);
    }
    const result = JSON.parse(line.slice(6));
    if (json) console.log(JSON.stringify(result, null, 2));
    else {
      for (const c of result.checks) console.log(`${c.pass ? "pass" : "FAIL"}  ${c.name.padEnd(28)} ${c.detail}`);
      console.log(`arch-lint ${result.pass ? "passed" : "failed"} · ${result.width}px`);
    }
    process.exit(result.pass ? 0 : 1);
  });
}
