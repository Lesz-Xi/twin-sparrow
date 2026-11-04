// Builds tests/fixtures/*.html: one clean plate that must pass every check, and broken copies that must each
// fail for their own named reason. `node tests/run.mjs` builds and checks them.
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import * as k from "../engine/core/iso-kit.mjs";
import * as a from "../kit/arch-kit.mjs";
import { archPage } from "../kit/arch-page.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const OUT = join(HERE, "fixtures");
mkdirSync(OUT, { recursive: true });
const B = a.bridge(k);

// ── drawing 1: a room plan (2D) ──
function plan() {
  const W = 480, H = 400;
  const { origin, scale } = a.fit2d([-60, -60, 460, 400], W, H, 26);
  const V = a.view2d({ origin, scale });
  const t = 14; // wall
  const outer = a.rectPts(0, 0, 400, 340), inner = a.rectPts(t, t, 400 - 2 * t, 340 - 2 * t);
  const doorGap = [[150, 0], [240, 0], [240, t], [150, t]];
  const walls = V.poche([outer, inner.slice().reverse()]);
  const cut = `<path class="arch-solid-2d" d="${V.d(doorGap, true)}"/>`; // the opening, cleared
  const door = V.door([240, t], 90, 180, 90);
  const table = V.rect(120, 140, 160, 90, "edge", { part: "table" });
  const dims = V.dim([0, 0], [400, 0], 26, "4000", { size: 11 }) + V.dim([400, 0], [400, 340], 26, "3400", { size: 11 });
  const gx = (x, l) => a.gridLine(V.pt([x, 400]), V.pt([x, 350]), { label: l, r: 11, bubble: "start" });
  const grid = gx(0, "A") + gx(400, "B");
  const tag = a.roomTag(V.pt([200, 290]), { number: "101", name: "Studio", w: 74, h: 34 });
  const north = a.northArrow([W - 34, 46], 13);
  const bar = a.scaleBar([28, H - 24], scale * 100, [0, 1, 2], { units: "m", size: 11 });
  const lead = a.leader({ from: V.pt([200, 185]), via: [V.pt([330, 185])], key: [V.pt([330, 185])[0] + 26, V.pt([330, 185])[1]], n: 1, target: "table", r: 10 });
  return a.drawingSvg({ width: W, height: H, label: "Plan of a single room with a door, a table and its dimensions", body: [walls, cut, door, table, dims, grid, tag, north, bar, lead] });
}

// ── drawing 2: the same room as a block in axonometric (engine) ──
function axo() {
  const W = 480, H = 400;
  const room = { x: -150, y: -100, w: 300, d: 200, r: 0 };
  const P = k.fitProjection([...k.boxCorners(room, 0, 240), [-260, -200, 0], [260, 200, 0]], W, H, { pad: 30, ...a.VIEWS.iso });
  const paths = k.slabOf(room, 0, 240, P, 1);
  const edges = B.edgesPen(B.interiorEdges(room, 0, 240, P, { steps: 1 }));
  const top = B.face([[-150, -100, 240], [150, -100, 240], [150, 100, 240], [-150, 100, 240]], P, "accent");
  const solid = `<g data-part="block">${k.solidSvg(paths, { tone: "hi", crease: "mid", inner: top + edges })}</g>`;
  const ground = B.groundPlane({ x: -260, y: -200, w: 520, d: 400, r: 0 }, 0, P, { stipple: 0.0016 });
  const shadow = B.castShadow([{ shape: room, z0: 0, z1: 240 }], P);
  const person = B.person([170, 130, 0], P, { height: 170 });
  const under = B.profileUnderlay([paths.fill]);
  const anchor = k.iso([0, 100, 120], P);
  const lead = a.leader({ from: anchor, via: [[anchor[0] - 60, anchor[1] + 70]], key: [anchor[0] - 90, anchor[1] + 70], n: 2, target: "block", r: 10 });
  return a.drawingSvg({ width: W, height: H, label: "The room as a block in isometric, with ground, shadow and a person for scale", body: [ground, shadow, under, solid, person, lead] });
}

function clean() {
  const drawings = [a.drawing({ n: 1, name: "Plan", scale: "1:50", svg: plan() }), a.drawing({ n: 2, name: "Isometric", scale: "NTS", svg: axo() })];
  const notes = a.legend([{ n: 1, text: "Table", value: "1600 × 900" }, { n: 2, text: "Room volume", value: "2400 high" }]) + `<p class="arch-note">Fixture plate. It must pass every arch-lint check and the line-end check.</p>`;
  const tb = a.titleBlock({ project: "Fixture", title: "Room — plan and iso", sheet: "T-001", scale: "As shown", date: "2026-10-15" });
  return a.sheet({ id: "T-001", grid: "multi", drawings, notes, titleblock: tb });
}

const page = (body, title) => archPage({ k, title, body, width: 1180 });
const base = clean();
const svgEnd = base.lastIndexOf("</svg>");
const inject = (html, markup) => html.slice(0, html.lastIndexOf("</svg>")) + markup + html.slice(html.lastIndexOf("</svg>"));
const fixtures = {
  clean: { html: base, expect: [] },
  "single-weight": { html: base + `<style>[data-arch] .iso-svg *{stroke-width:.9px !important}</style>`, expect: ["pen tiers"] },
  "two-accents": { html: inject(base, `<path class="arch-solid-2d" style="fill:#2a9d4a" d="M20 20h30v20h-30z"/>`), expect: ["one accent"] },
  blur: { html: inject(base, `<path class="arch-solid-2d" style="filter:blur(4px)" d="M20 20h30v20h-30z"/>`), expect: ["no blur or halo"] },
  "no-titleblock": { html: base.replace(/<aside class="arch-titleblock"[\s\S]*?<\/aside>/, ""), expect: ["title block"] },
  "loose-leader": { html: base.replace('data-target="table"', 'data-target="block"'), expect: ["leaders land on their part"] },
  "crossing-leaders": { html: inject(base, `<path class="iso-line" data-pen="leader" data-role="leader" d="M100 180L220 280"/>`), expect: ["leaders do not cross"] },
  "lonely-ext": { html: inject(base, `<path class="iso-line" data-pen="dim" data-role="ext" data-free="" d="M40 380L40 360"/>`), expect: ["dimensions are whole"] },
  "free-abuse": { html: inject(base, `<path class="iso-line" data-pen="detail" data-role="sym" data-free="" d="M40 30L90 30"/>`), expect: ["free ends are conventional"] },
  "ground-on-top": { html: inject(base, `<path class="arch-ground" d="M10 10h20v20h-20z"/>`), expect: ["layer order"] },
  "inline-stroke": { html: inject(base, `<path class="iso-line" data-pen="detail" stroke-width="3" data-role="sym" d="M30 30L30 30"/>`), expect: ["no inline stroke widths"] },
  "tiny-text": { html: inject(base, `<text x="40" y="40" font-size="4">tiny</text>`), expect: ["text floor"] },
  overflow: { html: base + `<div style="width:3000px;height:4px"></div>`, expect: ["no horizontal overflow"] },
};
void svgEnd;
for (const [name, { html }] of Object.entries(fixtures)) writeFileSync(join(OUT, `${name}.html`), page(html, `fixture · ${name}`));
writeFileSync(join(OUT, "expect.json"), JSON.stringify(Object.fromEntries(Object.entries(fixtures).map(([n, v]) => [n, v.expect])), null, 2) + "\n");
console.log(`fixtures: ${Object.keys(fixtures).length} written to ${OUT}`);
