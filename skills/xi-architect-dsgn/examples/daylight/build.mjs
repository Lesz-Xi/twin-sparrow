// Plate A-201 · Daylight study, west room.  node examples/daylight/build.mjs [--audit]  →  examples/daylight/a-201.html
// Section A (2D, dimensioned, to a real scale) beside a cutaway isometric (engine). One input, the sun's altitude,
// moves the light in both drawings through one geometry function (live.mjs) and one model (daylight-model.mjs).
import { writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import * as k from "../../engine/core/iso-kit.mjs";
import * as A from "../../engine/core/audit.mjs";
import * as a from "../../kit/arch-kit.mjs";
import { archPage } from "../../kit/arch-page.mjs";
import { sample, metres, ROOM, MIN_ALT, MAX_ALT, DEFAULT_ALT } from "./daylight-model.mjs";
import { liveGeometry } from "./live.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const B = a.bridge(k);
const m0 = sample(DEFAULT_ALT);
const live = (key, extra = "") => ` data-live="${key}"${extra}`;

// ── the room (cm). Inside: x −250…250 (the window wall is west, at x = −250), y −200…200, floor 0, ceiling 300 ──
const T = ROOM.wall;
const SLAB = { x: -270, y: -220, w: 540, d: 440, r: 0 };
const SITE = { x: -380, y: -330, w: 760, d: 660, r: 0 };
const TABLE = { x: 60, y: -190, w: 160, d: 80, r: 0 };
const LOW = 40; // the cutaway takes the near walls down to 400

// ── drawing 2: cutaway isometric ──
function cutaway() {
  const W = 520, H = 400;
  const room = k.boxCorners(SLAB, -20, 300);
  const P = k.fitProjection([...k.boxCorners(SITE, -20, -20), ...room], W, H, { pad: 44, ...a.VIEWS.iso });
  const at = (p) => k.iso(p, P);
  const o = at([0, 0, 0]), ax = (v) => { const q = at(v); return [q[0] - o[0], q[1] - o[1]]; };
  const S = B.scene(A, P);
  const top = (plan, z) => [[plan.x, plan.y, z], [plan.x + plan.w, plan.y, z], [plan.x + plan.w, plan.y + plan.d, z], [plan.x, plan.y + plan.d, z]];
  // the light on the floor: a face of the slab, so walls and furniture cover it in true depth order
  const g0 = { axo: { o, ex: ax([1, 0, 0]), ey: ax([0, 1, 0]), ez: ax([0, 0, 1]), key: [0, 0], r: 10 }, sec: { o: [0, 0], s: 1 } };
  const first = liveGeometry(m0, g0);
  const patch = `<path class="arch-face" data-face="accent" data-part="patch"${live("patch")} d="${first.patch}"/><path class="arch-outline" data-pen="ray"${live("patch-line")} d="${first.patch}"/>`;
  S.slab("slab", SLAB, -20, 20, { inner: patch });
  S.slab("wall.north", { x: -270, y: -220, w: 540, d: T, r: 0 }, 0, 300);
  S.slab("wall.west.sill", { x: -270, y: -200, w: T, d: 400, r: 0 }, 0, ROOM.sill);
  S.slab("wall.west.jambN", { x: -270, y: -200, w: T, d: 120, r: 0 }, ROOM.sill, ROOM.head - ROOM.sill);
  S.slab("wall.west.jambS", { x: -270, y: 80, w: T, d: 120, r: 0 }, ROOM.sill, ROOM.head - ROOM.sill);
  S.slab("wall.west.head", { x: -270, y: -200, w: T, d: 400, r: 0 }, ROOM.head, 300 - ROOM.head);
  const east = { x: 250, y: -200, w: T, d: 400, r: 0 }, south = { x: -270, y: 200, w: 540, d: T, r: 0 };
  S.slab("wall.east", east, 0, LOW, { faces: [[top(east, LOW), "poche"]] });
  S.slab("wall.south", south, 0, LOW, { faces: [[top(south, LOW), "poche"]] });
  for (const [i, [x, y]] of k.corners(TABLE, 6).entries()) S.cylinder(`table.leg${i}`, x, y, 2.5, 0, 72, { className: "arch-minor", steps: 20, bevel: 0 });
  S.slab("table.top", TABLE, 72, 4, { bevel: 0 });

  const rays = first.rays.map((d, i) => `<path class="iso-line" data-pen="ray" data-role="ray"${i > 1 ? ' data-free="start"' : ""}${live(`ray-${i}`)} d="${d}"/>`).join("");
  const rig = room.map(at);
  const cols = { left: Math.min(...rig.map((p) => p[0])) - 30, right: Math.max(...rig.map((p) => p[0])) + 30 };
  const fixed = a.keyedLeaders([
    { n: 1, text: "Window 1600 × 1500, sill at 900, in a 200 wall", at: at([-250, 0, 45]), part: "wall.west.sill", side: "left" },
    { n: 3, text: "Table 1600 × 800", at: at([140, -150, 76]), part: "table.top", side: "right" },
    { n: 4, text: "Near walls cut at 400, in poché", at: at([260, 0, LOW]), part: "wall.east", side: "right" },
  ], { width: W, r: 10, top: 18, cols });
  // the sunlit-patch key follows the light: its dot and leader are live, the key itself stays in the column
  const key2 = [cols.left, Math.max(...fixed.placed.filter((p) => p.side === "left").map((p) => p.key[1])) + 64];
  const g = { axo: { ...g0.axo, key: key2 }, sec: g0.sec };
  const lit = liveGeometry(m0, g);
  const lead2 = a.leader({ from: lit.dot, key: key2, n: 2, target: "patch", r: 10 }).replace('data-role="leader"', `data-role="leader"${live("leader")}`).replace('<circle class="arch-dot"', `<circle class="arch-dot"${live("dot")}`);
  const ground = B.groundPlane(SITE, -20, P, { stipple: 0.0012, seed: 5 });
  const body = S.render({ ground, over: rays + B.person([-60, 140, 0], P, { height: 170 }) + fixed.svg + lead2 });
  return { svg: a.drawingSvg({ width: W, height: H, label: "Cutaway isometric of the west room: near walls taken down to 400 and cut in poché, a window in the west wall, the sunlit patch on the floor as the accent, a table and a person for scale", body }), axo: g.axo, legend: [...fixed.legend, { n: 2, text: "Sunlit floor — moves with the sun" }].sort((p, q) => p.n - q.n) };
}

// ── drawing 1: section A through the window, looking north ──
function section() {
  const W = 420, H = 300;
  const fit = a.fit2d([-350, -120, 340, 360], W, H, 10);
  const V = a.view2d(fit);
  const box = (u0, u1, z0, z1) => [[u0, z0], [u1, z0], [u1, z1], [u0, z1]];
  const earth = V.hatch([[-350, -70], [340, -70], [340, 0], [270, 0], [270, -20], [-270, -20], [-270, 0], [-350, 0]], "ah-earth", "detail");
  const cut = V.poche([box(-270, 270, -20, 0), box(-270, -250, 0, ROOM.sill), box(-270, -250, ROOM.head, 300), box(250, 270, 0, 300), box(-270, 270, 300, 320)]);
  const glass = a.outline(V.d(box(-262, -258, ROOM.sill, ROOM.head), true), "detail");
  const beyond = a.outline(V.d(box(-250, 250, 0, 300), true), "detail") + V.shape(box(60, 220, 72, 76), "edge") + V.shape(box(66, 71, 0, 72), "detail") + V.shape(box(209, 214, 0, 72), "detail");
  const ground = a.pen(V.d([[-350, 0], [-270, 0]]), "cut", { role: "ground", free: "start" }) + a.pen(V.d([[270, 0], [340, 0]]), "cut", { role: "ground", free: "end" });
  const man = a.personAt(V.pt([232, 0]), 170 * fit.scale); // at the back: no ray reaches here between 30° and 70°
  const dims = V.dim([-250, 320], [250, 320], -16, "5000", { size: 11 }) + V.dim([-270, 0], [-270, ROOM.sill], -18, "900", { size: 11 }) + V.dim([-270, ROOM.sill], [-270, ROOM.head], -18, "1500", { size: 11 });
  const bar = a.scaleBar(V.pt([-340, -100]), fit.scale * 100, [0, 1, 2], { units: "m", size: 11 });
  const g = { o: fit.origin, s: fit.scale };
  const lit = liveGeometry(m0, { axo: { o: [0, 0], ex: [0, 0], ey: [0, 0], ez: [0, 0], key: [0, 0], r: 10 }, sec: g });
  const light = `<path class="arch-zone"${live("strip")} d="${lit.strip}"/>` + `<path class="iso-line" data-pen="ray" data-role="ray" data-free="start"${live("sec-sill")} d="${lit.secSill}"/>` + `<path class="iso-line" data-pen="ray" data-role="ray" data-free="start"${live("sec-head")} d="${lit.secHead}"/>` + `<path class="iso-line" data-pen="dim" data-role="angle"${live("arc")} d="${lit.arc}"/>` + `<text x="${lit.label[0]}" y="${lit.label[1]}" font-size="11" text-anchor="middle" dominant-baseline="central" data-role="key"${live("angle")}>${lit.text}</text>`;
  return { svg: a.drawingSvg({ width: W, height: H, label: "Section A through the window looking north: slab, sill, head, east wall and ceiling cut in poché; earth hatched; the far wall and a table beyond; the two limiting sun rays, the lit strip on the floor and the altitude angle", body: [earth, beyond, cut, glass, ground, man, light, dims, bar] }), sec: g };
}

const sec = section();
const axo = cutaway();
const G = { axo: axo.axo, sec: sec.sec };
const readout = (m) => `Sun at <b class="arch-readout" data-readout="alt">${Math.round(m.alt)}°</b> · light on the floor from <b class="arch-readout" data-readout="near">${metres(m.near)}</b> to <b class="arch-readout" data-readout="far">${metres(m.far)} m</b> from the window wall · <b class="arch-readout" data-readout="area">${m.area.toFixed(2)} m²</b>, reaching <b class="arch-readout" data-readout="reach">${Math.round(m.reach * 100)}%</b> of the room's depth`;
const control = `<div class="arch-control"><label for="sun">Sun</label><input id="sun" type="range" min="${MIN_ALT}" max="${MAX_ALT}" step="1" value="${DEFAULT_ALT}" aria-describedby="sun-readout"><button type="button" data-reset>Reset</button></div><p class="arch-note" id="sun-readout" aria-live="polite">${readout(m0)}</p>`;
const notes = a.legend(axo.legend, { label: "Isometric key" }) + `<div class="arch-typespec">${control}<p class="arch-note">Geometry, not simulation: the nearest light grazes the sill's inner edge, the deepest the head's outer edge (a 200 wall). Sun altitude is set directly, square to the window; no date, latitude, orientation or sky is modelled. Between 30° and 70° both rays land on the floor.</p></div>`;
const sheetHtml = a.sheet({
  id: "A-201", grid: "multi", label: "Sheet A-201, daylight study of the west room",
  drawings: [a.drawing({ n: 1, name: "Section A", scale: "Scale bar · cm", svg: sec.svg }), a.drawing({ n: 2, name: "Cutaway isometric", scale: "NTS · 45° / 35.3°", svg: axo.svg })],
  notes, titleblock: a.titleBlock({ project: "XI Studio — daylight", title: "West room · daylight study", sheet: "A-201", scale: "As shown", date: "2026-10-15", status: "Example", extra: [["Model", "daylight-model.mjs"]] }),
});
const defs = a.hatchDefs("ah").replace("<defs>", '<svg class="iso-svg" width="0" height="0" style="position:absolute" aria-hidden="true"><defs>').replace("</defs>", "</defs></svg>");
const script = `${sample.toString()}
${liveGeometry.toString()}
const ROOM = ${JSON.stringify(ROOM)}, MIN_ALT = ${MIN_ALT}, MAX_ALT = ${MAX_ALT}, DEFAULT_ALT = ${DEFAULT_ALT}, G = ${JSON.stringify(G)};
const metres = (cm) => (cm / 100).toFixed(2);
const root = document.querySelector('[data-sheet="A-201"]');
const input = root.querySelector("#sun");
const set = (key, attr, value) => root.querySelectorAll('[data-live="' + key + '"]').forEach((el) => el.setAttribute(attr, value));
const show = () => {
  const m = sample(input.value), g = liveGeometry(m, G);
  set("patch", "d", g.patch); set("patch-line", "d", g.patch);
  g.rays.forEach((d, i) => set("ray-" + i, "d", d));
  set("leader", "d", g.leader); set("dot", "cx", g.dot[0].toFixed(2)); set("dot", "cy", g.dot[1].toFixed(2));
  set("sec-sill", "d", g.secSill); set("sec-head", "d", g.secHead); set("strip", "d", g.strip); set("arc", "d", g.arc);
  set("angle", "x", g.label[0]); set("angle", "y", g.label[1]);
  root.querySelectorAll('[data-live="angle"]').forEach((el) => (el.textContent = g.text));
  const out = { alt: Math.round(m.alt) + "°", near: metres(m.near), far: metres(m.far) + " m", area: m.area.toFixed(2) + " m²", reach: Math.round(m.reach * 100) + "%" };
  for (const [key, value] of Object.entries(out)) root.querySelector('[data-readout="' + key + '"]').textContent = value;
};
input.addEventListener("input", show);
root.querySelector("[data-reset]").addEventListener("click", () => { input.value = DEFAULT_ALT; show(); input.focus(); });
window.__daylight = (alt) => { input.value = alt; show(); return sample(alt); };`;
writeFileSync(join(HERE, "a-201.html"), archPage({ k, title: "A-201 · Daylight study", body: defs + sheetHtml, width: 1240, script }));
console.log(`A-201 → ${join(HERE, "a-201.html")} · rest state: sun ${m0.alt}°, light ${metres(m0.near)}–${metres(m0.far)} m, ${m0.area.toFixed(2)} m²`);
