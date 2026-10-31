// Specimen plates S-01 … S-04: pens, value and mass, projections, symbols.
import { a, B, k, paraline, tb } from "./common.mjs";
import { BOUNDS, FLOOR, WALL_H, ROOF, TOP, pavilion, site, roofTravel, person, plan2d, section2d, elevation2d } from "./pavilion.mjs";

const sample = (tier) => `<svg class="iso-svg arch-sample" viewBox="0 0 120 14" aria-hidden="true">${a.swatch("M2 7L118 7", tier)}</svg>`;

// ── S-01 · pen table ──
export function s01() {
  const rows = [
    ["cut", "2.6", "0.05″ · 1.27 mm", "Section cuts, poché outlines, the ground line in elevation"],
    ["profile", "2.0", "0.03″ · 0.76 mm", "The subject's silhouette; elevation silhouettes; a board's edge"],
    ["edge", "0.9", "0.014″ · 0.36 mm", "Edges of parts and objects; interior box corners"],
    ["detail", "0.6", "0.007″ · 0.18 mm", "Furniture, hardware, seams, symbols"],
    ["surface", "0.4", "0.003″ · 0.08 mm", "Hatch, texture, dimension and extension lines"],
    ["hidden", "0.6", "dashed 4 · 3", "Objects above the cut or hidden from view"],
    ["center", "0.4", "chain 12 · 3 · 2 · 3", "Grids and centre lines"],
    ["ghost", "0.5", "ghost grey", "Context drawn but not discussed"],
    ["leader", "0.6", "accent", "Keyed leaders: dot on the part, rim of the key"],
    ["travel", "0.6", "accent, dashed 3 · 3", "Exploded axonometric: direction and length of the move"],
  ];
  const table = `<table class="arch-table"><thead><tr><th>Pen</th><th>Line</th><th>px</th><th class="arch-hide-sm">Drafting</th><th class="arch-hide-sm">Use</th></tr></thead><tbody>${rows.map(([tier, px, mm, use]) => `<tr><td>${tier}</td><td>${sample(tier)}</td><td class="arch-num">${px}</td><td class="arch-num arch-hide-sm">${mm}</td><td class="arch-hide-sm">${use}</td></tr>`).join("")}</tbody></table>`;

  // a kitchen plan in the reference's own logic: walls cut heaviest, counters lighter, cabinets above dashed
  const fit = a.fit2d([-20, -20, 420, 330], 380, 300, 12, { flipY: false });
  const V = a.view2d(fit);
  const walls = V.poche([[[0, 0], [400, 0], [400, 300], [250, 300], [250, 285], [385, 285], [385, 15], [15, 15], [15, 285], [150, 285], [150, 300], [0, 300]]]);
  const counter = V.rect(15, 15, 60, 230, "edge", { part: "counter" });
  const hob = [70, 150].map((y) => V.circle([45, y], 11, "detail", { fill: "none" }) + V.circle([45, y + 30], 11, "detail", { fill: "none" })).join("");
  const sink = V.rect(25, 205, 40, 30, "detail");
  const table2 = V.rect(170, 90, 110, 150, "edge", { part: "table" });
  const chairs = [[150, 115], [150, 185], [285, 115], [285, 185]].map(([x, y]) => V.rect(x, y, 16, 30, "detail")).join("");
  const above = a.outline(V.d([[15, 15], [95, 15], [95, 245], [15, 245]], true), "hidden");
  const axis = a.pen(V.d([[225, 25], [225, 275]]), "center", { role: "grid", free: true });
  const door = V.door([250, 285], 100, 180, 270);
  const lead = (n, from, key, target) => a.leader({ from: V.pt(from), key: V.pt(key), n, target, r: 9 });
  const keys = lead(1, [45, 30], [140, 50], "counter") + lead(2, [225, 165], [330, 60], "table");
  const plan = a.drawingSvg({ width: 380, height: 300, label: "Kitchen plan showing the pen hierarchy: walls cut, counter and table edges, cabinets above dashed, a centre line, a door swing", body: [counter, above, hob, sink, table2, chairs, walls, axis, door, keys] });

  const notes = a.legend([{ n: 1, text: "Counter (edge) · cabinets above (hidden)" }, { n: 2, text: "Table (edge) on its centre line (center)" }], { label: "Plan key" }) + `<p class="arch-note">Screen tiers keep the drafting <em>order</em> and a heavy:light span of at least 3:1 (cut is 6.5× surface), not the absolute widths: lines under 0.4 px vanish on screens. Strokes are non-scaling, so a tier is the same width at every size; below 640 px every tier scales by 0.8.</p>`;
  return a.sheet({ id: "S-01", grid: "anchored", drawings: [a.drawing({ n: 1, name: "Hierarchy in plan", scale: "1:50", svg: plan }), a.drawing({ n: 2, name: "Pen table", scale: "Screen px", svg: table })], notes, titleblock: tb("Pens and line types", "S-01") });
}

// ── S-02 · value and mass: the cube family ──
export function s02() {
  const cube = { x: -60, y: -60, w: 120, d: 120, r: 0 };
  const top = [[-60, -60, 120], [60, -60, 120], [60, 60, 120], [-60, 60, 120]];
  const bounds = [...k.boxCorners({ x: -150, y: -150, w: 300, d: 300 }, 0, 0), ...k.boxCorners(cube, 0, 190)];
  const cell = (n, name, build, className) => a.drawing({ n, name, scale: "Isometric", svg: paraline({ W: 240, H: 200, view: "iso", bounds, pad: 16, label: `Cube study ${n}: ${name}`, build }).replace('class="iso-svg"', `class="iso-svg${className ? ` ${className}` : ""}"`) });
  const drawings = [
    cell(1, "One weight — flat", (S) => void S.slab("cube", cube, 0, 120, { isSubject: false }), "arch-oneweight"),
    cell(2, "Profile and edges", (S) => void S.slab("cube", cube, 0, 120, { className: "arch-flat" })),
    cell(3, "Shade side", (S) => void S.slab("cube", cube, 0, 120)),
    cell(4, "One meaningful face", (S) => void S.slab("cube", cube, 0, 120, { faces: [[top, "accent"]] })),
    cell(5, "Cut in poché", (S) => void S.slab("cube", cube, 0, 120, { faces: [[top, "poche"]] })),
    cell(6, "In context", (S, P) => {
      for (const [i, [x, y]] of [[-170, -170], [-40, -170], [-170, -40]].entries()) S.slab(`ghost.${i}`, { x, y, w: 90, d: 90, r: 0 }, 0, 70 + i * 30, { className: "arch-ghost", isSubject: false });
      S.slab("cube", cube, 0, 120, { faces: [[top, "accent"]] });
      return { ground: B.groundPlane({ x: -170, y: -170, w: 340, d: 340, r: 0 }, 0, P, { stipple: 0.004 }) + B.castShadow([{ shape: cube, z0: 0, z1: 120 }], P), over: B.person([95, 80, 0], P, { height: 90 }) };
    }),
  ];
  const notes = `<p class="arch-note">Depth is carried by the pen, not by soft shading: a heavy silhouette, light interior edges, one shade side, and one face that means something. Mass is poché. Context is ghosted. The ground and a flat 45° shadow seat the object; a figure gives scale.</p><p class="arch-note">Study 1 is the counterexample: one weight everywhere, so nothing is nearer, cut or important.</p>`;
  return a.sheet({ id: "S-02", grid: "modular", drawings, notes, titleblock: tb("Value and mass", "S-02") });
}

// ── S-03 · projections: one pavilion, every view ──
export function s03() {
  const LIFT = 150;
  const axo = (view, name, n, extra = {}) =>
    a.drawing({
      n, name, scale: extra.scale ?? "NTS",
      svg: paraline({
        W: 360, H: 300, view, bounds: extra.lift ? [...BOUNDS, ...k.boxCorners(ROOF, TOP, TOP + extra.lift)] : BOUNDS, pad: 14, order: extra.lift ? ["roof"] : [],
        label: `Pavilion, ${name.toLowerCase()}`,
        build: (S, P) => {
          pavilion(S, { roofMove: extra.lift ? [0, 0, extra.lift] : [0, 0, 0], roofClass: extra.lift ? "arch-accent" : undefined, floorWash: Boolean(extra.lift) });
          return { ground: site(P, { lift: extra.lift ?? 0 }) + (extra.lift ? roofTravel(P, extra.lift) : ""), over: person(P) };
        },
      }),
    });
  const drawings = [
    a.drawing({ n: 1, name: "Plan", scale: "1:100", svg: plan2d().svg }),
    a.drawing({ n: 2, name: "Section A", scale: "1:100", svg: section2d().svg }),
    a.drawing({ n: 3, name: "South elevation", scale: "1:100", svg: elevation2d().svg }),
    axo("iso", "Isometric", 4),
    axo("dimetric", "Dimetric", 5),
    axo("trimetric", "Trimetric", 6),
    axo("planOblique45", "Plan oblique", 7),
    axo("iso", "Exploded axonometric", 8, { lift: LIFT }),
  ];
  const notes = `<p class="arch-note"><b>Choose the view by what must be revealed.</b> Plan: adjacency and layout. Section: heights and what is cut. Elevation: the composition of a face. Isometric: three equal axes, measurable. Dimetric (45° / 30°): two equal axes, a calmer top. Trimetric: a long side favoured. Plan oblique: a true plan lifted, verticals full length. Exploded: assembly and order — dashed travel lines give direction and length, and the eye must be able to reassemble the object.</p>`;
  return a.sheet({ id: "S-03", grid: "modular", drawings, notes, titleblock: tb("Projections", "S-03") });
}

// ── S-04 · symbols ──
export function s04() {
  const W = 220, H = 150;
  const cell = (n, name, label, body) => a.drawing({ n, name, scale: "Symbol", svg: a.drawingSvg({ width: W, height: H, label, body }) });
  const V = a.view2d({ origin: [0, 0], scale: 1, flipY: false });
  const drawings = [
    cell(1, "Grid lines", "Grid bubbles A, B and 1 on chain lines", [a.gridLine([50, 22], [50, 128], { label: "A", r: 11 }), a.gridLine([120, 22], [120, 128], { label: "B", r: 11 }), a.gridLine([22, 75], [200, 75], { label: "1", r: 11 })]),
    cell(2, "Section marker", "Section marker: number over sheet, pointer toward the view", [a.sectionMarker([70, 75], 20, { num: "A", sheet: "S-03", angle: 0 }), a.sectionMarker([160, 75], 20, { num: "2", sheet: "A-301", angle: 90 })]),
    cell(3, "Elevation tag", "Elevation tag with four view directions", [a.elevationTag([110, 75], 18, { num: "1", dirs: [0, 90, 180, 270] })]),
    cell(4, "Room tag", "Room tag: number over name", [a.roomTag([110, 75], { number: "101", name: "Studio", w: 92, h: 40 })]),
    cell(5, "North and scale", "North arrow and a scale bar", [a.northArrow([50, 66], 18), a.scaleBar([95, 92], 28, [0, 1, 2, 4], { units: "m", size: 10 })]),
    cell(6, "Dimension string", "Dimension string with slash ticks and extension lines", [V.rect(30, 60, 160, 40, "edge"), V.dim([30, 60], [190, 60], -24, "1600", { size: 11 })]),
    cell(7, "Door swing", "Plan door: leaf open, swing arc to the closed position", [V.poche([[[20, 100], [70, 100], [70, 112], [20, 112]], [[150, 100], [200, 100], [200, 112], [150, 112]]]), V.door([150, 100], 80, 180, 270)]),
    cell(8, "Break line", "Break line across a wall that continues", [V.poche([[[30, 60], [190, 60], [190, 80], [30, 80]]]), a.breakLine([110, 40], [110, 100], { amp: 7 })]),
    cell(9, "Keyed leader", "Leader: a dot on the part, a key on its rim", [V.rect(30, 50, 80, 60, "edge", { part: "part" }), a.leader({ from: [70, 80], via: [[140, 80]], key: [170, 80], n: 3, target: "part", r: 11 })]),
  ];
  const notes = `<p class="arch-note">Symbols are keyed across the set, so a reader moves from plan to section to detail without being told. A bubble names, a marker points, a tag labels a room. Pointers, ticks and needles are glyphs — filled shapes, never lines. Grid, extension, break and section-cut lines are the only lines allowed to end in air.</p>`;
  return a.sheet({ id: "S-04", grid: "modular", drawings, notes, titleblock: tb("Symbols", "S-04") });
}
