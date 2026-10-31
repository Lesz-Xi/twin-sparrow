// Specimen plates S-00 and S-05 … S-08: index, annotation, hatch and material, palettes, sheets and boards.
import { a, B, k, paraline, tb } from "./common.mjs";
import { BOUNDS, FLOOR, WALL_H, OPEN_H, TOP, pavilion, site, person } from "./pavilion.mjs";

// ── S-05 · annotation and type ──
export function s05() {
  const W = 420, H = 330;
  const iso = paraline({
    W, H, view: "iso", bounds: BOUNDS, pad: 18, label: "Pavilion in isometric with five keyed leaders aligned in a column",
    build: (S, P) => {
      pavilion(S);
      const targets = [
        ["roof", [0, -40, TOP]],
        ["wall.lintel", [0, 135, FLOOR + OPEN_H + 20]],
        ["wall.east", [165, -40, FLOOR + 150]],
        ["wall.southEast", [105, 135, FLOOR + 110]],
        ["plinth", [135, 135, FLOOR / 2]],
      ];
      const dots = targets.map(([part, p]) => ({ part, at: k.iso(p, P) })).sort((m, n) => m.at[1] - n.at[1]);
      const keyX = W - 22;
      const leaders = dots.map((d, i) => {
        const keyY = 40 + i * 52;
        return a.leader({ from: d.at, via: [[keyX - 34, keyY]], key: [keyX, keyY], n: i + 1, target: d.part, r: 10 });
      });
      return { ground: site(P), over: person(P) + leaders.join("") };
    },
  });
  const order = ["Roof slab", "Lintel over the opening", "East wall", "South wall", "Plinth"];
  const types = `<div class="arch-typespec">
    <div><span class="arch-tb-label">Title · Avenir Next Condensed 600, caps, +0.06em</span><p class="arch-typespec-title">Pavilion — isometric</p></div>
    <div><span class="arch-tb-label">Label · Helvetica Neue 400, 12.5 / 18</span><p class="arch-typespec-label">Roof slab, 150 overhang on all sides</p></div>
    <div><span class="arch-tb-label">Caption · Helvetica Neue 400, 12, ink 3</span><p class="arch-note">An illustrative pavilion. Dimensions are nominal centimetres; nothing here is a construction document.</p></div>
    <div><span class="arch-tb-label">Key and number · accent, tabular figures</span><p class="arch-typespec-label"><span class="arch-k">3</span> East wall · 150 thick</p></div>
  </div>`;
  const notes = a.legend(order.map((t, i) => ({ n: i + 1, text: t }))) + `<p class="arch-note"><b>Annotation rules.</b> At most six keys per drawing. A leader starts as a dot inside the part it names and ends on the rim of its key. Keys stand in an aligned column close to the object, numbered in reading order — or by one sheet-wide keynote list when several drawings share parts; leaders never cross. Words live in the key list, not in the drawing — the drawing keeps only bubbles, tags and numbers.</p>`;
  return a.sheet({ id: "S-05", grid: "anchored", drawings: [a.drawing({ n: 1, name: "Keyed leaders", scale: "NTS", svg: iso }), a.drawing({ n: 2, name: "Type roles", scale: "Screen px", svg: types })], notes, titleblock: tb("Annotation and type", "S-05") });
}

// ── S-06 · hatch and material ──
const HATCH_NAMES = { diag: "General section", steel: "Steel", earth: "Earth", concrete: "Concrete", insulation: "Batt insulation", wood: "Wood grain", stone: "Stone", glass: "Glass", gwb: "Gypsum board", running: "Running bond", stacked: "Stacked", basket: "Basketweave", herringbone: "Herringbone" };
export function s06() {
  const chip = (id) => `<div class="arch-hatchchip"><svg class="iso-svg" viewBox="0 0 120 72" role="img" aria-label="${HATCH_NAMES[id]} hatch"><path class="arch-hatch" fill="url(#ah-${id})" d="M6 6H114V66H6Z"/>${a.outline("M6 6H114V66H6Z", "detail")}</svg><span>${HATCH_NAMES[id]}</span></div>`;
  const grid = `<div class="arch-hatchgrid">${a.HATCHES.map(chip).join("")}</div>`;

  // vertical section through a 1-hour stud wall at its base (mm), drawn large
  const fit = a.fit2d([-420, -260, 420, 760], 360, 420, 12);
  const V = a.view2d(fit);
  const cavity = 89 * fit.scale;
  const local = a.hatchDefs("wd", { s: cavity / 1.6 }).replace("<defs>", "<defs>").replace(/<pattern id="wd-(?!insulation)[\s\S]*?<\/pattern>/g, "");
  const slab = V.hatch([[-400, -150], [400, -150], [400, 0], [-400, 0]], "ah-concrete", "cut");
  const earth = V.hatch([[-400, -250], [400, -250], [400, -150], [-400, -150]], "ah-earth", "detail");
  const layers = [[-76.5, -60.5], [-60.5, -44.5], [44.5, 60.5], [60.5, 76.5]].map(([x0, x1]) => V.hatch([[x0, 0], [x1, 0], [x1, 700], [x0, 700]], "ah-gwb", "detail")).join("");
  const plate = V.rect(-44.5, 0, 89, 38, "edge", { part: "track" }) + a.pen(V.d([[-44.5, 0], [44.5, 38]]), "detail", { role: "x" }) + a.pen(V.d([[-44.5, 38], [44.5, 0]]), "detail", { role: "x" });
  const batt = `<path class="arch-hatch" fill="url(#wd-insulation)" d="${V.d([[-44.5, 38], [44.5, 38], [44.5, 700], [-44.5, 700]], true)}"/>` + a.outline(V.d([[-44.5, 38], [44.5, 38], [44.5, 700], [-44.5, 700]], true), "surface");
  const seal = [-76.5, 76.5].map((x) => V.circle([x + Math.sign(x) * 8, 8], 8, "detail")).join("");
  const brk = a.breakLine(V.pt([-130, 700]), V.pt([130, 700]), { amp: 6 });
  const raw = [["GWB, 2 × 16", [68, 420], "gwb", "right"], ["Stud cavity, batt", [0, 300], "batt", "right"], ["Bottom track", [20, 19], "track", "right"], ["Concrete slab", [-250, -75], "slab", "left"], ["Earth", [-250, -200], "earth", "left"]];
  const tagged = (svg, part) => `<g data-part="${part}">${svg}</g>`;
  // keys stand in two aligned columns; within a column they follow the dots top to bottom, so leaders never cross
  const cols = { left: { x: 26, from: 60 }, right: { x: 334, from: 40 } };
  const parts = ["left", "right"].flatMap((side) => raw.filter((p) => p[3] === side).sort((m, n) => V.pt(m[1])[1] - V.pt(n[1])[1]).map((p, i) => ({ text: p[0], at: V.pt(p[1]), part: p[2], key: [cols[side].x, side === "left" ? V.pt(p[1])[1] : cols[side].from + i * 52], side })));
  const leaders = parts.map((p, i) => a.leader({ from: p.at, via: [[p.key[0] + (p.side === "left" ? 28 : -28), p.key[1]]], key: p.key, n: i + 1, target: p.part, r: 10 })).join("");
  const detail = a.drawingSvg({
    width: 360, height: 420, label: "Vertical section at the base of a 1-hour stud wall: two layers of gypsum board each side, studs with batt insulation, bottom track, concrete slab on earth",
    defs: local,
    body: [tagged(earth, "earth"), tagged(slab, "slab"), tagged(batt, "batt"), tagged(layers, "gwb"), plate, seal, brk, leaders],
  });
  const notes = a.legend(parts.map((p, i) => ({ n: i + 1, text: p.text }))) + `<p class="arch-note"><b>Hatch is texture: surface pen, never louder than the cut.</b> Hatch where a material is cut or where a finish plan names it; elsewhere a material is a key, not a pattern. Patterns scale with the drawing (user units), lines do not. Flooring bonds read at plan scale only.</p>`;
  return a.sheet({ id: "S-06", grid: "anchored", drawings: [a.drawing({ n: 1, name: "Wall base detail", scale: "1:10", svg: detail }), a.drawing({ n: 2, name: "Hatch library", scale: "Pattern", svg: grid })], notes, titleblock: tb("Hatch and material", "S-06") });
}

// ── S-07 · palettes: material sample boards (Paper › Texture Design System) ──
export const PALETTES = {
  paper: { name: "Paper and vinyl", hex: ["#7C4532", "#5F565C", "#E0A585", "#D1D7E3", "#FDF9F5"] },
  wood: { name: "Wood and cork", hex: ["#432418", "#66331E", "#864A2E", "#C98E6A", "#E1E8EC", "#FEFDFD"] },
  glass: { name: "Glass", hex: ["#121316", "#94B3B7", "#CED7D5", "#FEFEFE"] },
  clay: { name: "Clay and tile", hex: ["#161C1F", "#342B22", "#A84527", "#C2AD98", "#D9DEE1", "#F5F2F0"] },
  stone: { name: "Stone", hex: ["#756B50", "#9A8856", "#ADA07E", "#D6DBDA", "#F9F8F6"] },
  metal: { name: "Metal", hex: ["#372217", "#765F47", "#535F6D", "#B39D81", "#D5DBD5", "#FBFBF9"] },
  composite: { name: "Composite", hex: ["#7E7456", "#8B8F56", "#A49D86", "#FD572F", "#E3E7EA", "#FCFBFB"] },
  neutral: { name: "Neutral board", hex: ["#4B2C1E", "#845A3E", "#BBA07B", "#DEEAE8", "#FEFEFE"] },
  dark: { name: "Dark board", hex: ["#17181A", "#342B24", "#685643", "#B69775", "#FDFDFD"] },
};
export function s07() {
  // a sample board: proportional overlapped samples, numbered, on the sheet with a flat shadow
  const board = (id, n) => {
    const { name, hex } = PALETTES[id];
    const W = 240, H = 170;
    const slots = [[18, 22, 120, 78], [96, 52, 96, 92], [40, 92, 70, 62], [150, 26, 72, 58], [168, 96, 56, 52], [118, 118, 46, 38]];
    const samples = hex.slice(0, -1).reverse(); // drop the sheet white; darkest on top
    const mount = `<path class="arch-solid-2d" d="M8 10H232V160H8Z"/>` + a.outline("M8 10H232V160H8Z", "profile") + a.outline("M13 15H227V155H13Z", "detail");
    const body = mount + samples.map((c, i) => {
      const [x, y, w, h] = slots[i];
      return `<path class="arch-shadow" d="M${x + 3} ${y + 3}h${w}v${h}h${-w}z"/><path class="arch-swatch" fill="${c}" d="M${x} ${y}h${w}v${h}h${-w}z"/>`;
    }).join("") + samples.map((c, i) => { const [x, y] = slots[i]; return a.text(x + 7, y + 9, String(i + 1), { size: 9, anchor: "start", role: "bubble" }).replace("<text", `<text style="fill:${luma(c) > 0.55 ? "#111" : "#fff"}"`); }).join("");
    return a.drawing({ n, name, scale: `${samples.length} samples · ${hex.at(-1)} sheet`, svg: a.drawingSvg({ width: W, height: H, label: `${name} sample board: ${hex.join(", ")}`, body }) });
  };
  const drawings = Object.keys(PALETTES).map((id, i) => board(id, i + 1));
  const chips = (title, list) => `<div><span class="arch-tb-label">${title}</span><div class="arch-swatch-row">${list.map(([c, label]) => `<span class="arch-chip"><i style="background:${c}"></i>${label}</span>`).join("")}</div></div>`;
  const notes = `<div class="arch-typespec">${chips("Accent families · one per plate", [["#E5481C", "signal"], ["#F8B898", "signal fill"], ["#093A72", "navy"], ["#BEC9DB", "navy tint"], ["#A4540F", "terracotta"], ["#E1B187", "tan"]])}${chips("Paper theme", [["#FFFFFF", "sheet"], ["#F1F1F1", "field"], ["#111111", "ink"], ["#707070", "ink 3"], ["#B9B9B9", "ghost"], ["#DADADA", "shade"]])}</div><p class="arch-note"><b>White, neutral, dark.</b> Value decides how a material's texture reads: on a white palette texture carries the room; in a dark one it becomes sheen. Pair contrasts — rough with smooth, opaque with translucent, matte with reflective. When material <em>is</em> the subject, a plate declares its palette and gives up the single accent.</p>`;
  return a.sheet({ id: "S-07", grid: "modular", palette: "materials", drawings, notes, titleblock: tb("Palettes", "S-07", { rows: [["Source", "Paper › Texture Design System"]] }) });
}
const luma = (hex) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};

// ── S-08 · sheets and boards ──
export function s08() {
  const W = 200, H = 150;
  const gridLines = (x0, y0, w, h, cols, rows) => {
    let out = "";
    for (let i = 0; i <= cols; i++) out += a.pen(a.pathD([[x0 + (w * i) / cols, y0 - 8], [x0 + (w * i) / cols, y0 + h + 8]]), "center", { role: "grid", free: true });
    for (let j = 0; j <= rows; j++) out += a.pen(a.pathD([[x0 - 8, y0 + (h * j) / rows], [x0 + w + 8, y0 + (h * j) / rows]]), "center", { role: "grid", free: true });
    return out;
  };
  const board = (modules) => {
    const x0 = 62, y0 = 22, w = 76, h = 106;
    const frame = `<path class="arch-solid-2d" d="M${x0} ${y0}h${w}v${h}h${-w}z"/>` + a.outline(`M${x0} ${y0}h${w}v${h}h${-w}z`, "profile");
    const mods = modules.map(([c, r, cw, rh]) => {
      const mx = x0 + 6 + (c * (w - 12)) / 4, my = y0 + 6 + (r * (h - 12)) / 6, mw = (cw * (w - 12)) / 4 - 3, mh = (rh * (h - 12)) / 6 - 3;
      return `<path class="arch-face" data-face="accent" d="M${mx} ${my}h${mw}v${mh}h${-mw}z"/>`;
    }).join("");
    return frame + gridLines(x0 + 6, y0 + 6, w - 12, h - 12, 4, 6) + mods;
  };
  const kinds = [
    ["Single column", [[0, 0, 4, 6]]],
    ["Multi-column", [[0, 0, 2, 6], [2, 0, 2, 6]]],
    ["Anchored", [[0, 0, 3, 4], [3, 0, 1, 2], [3, 2, 1, 2], [0, 4, 4, 2]]],
    ["Modular", [[0, 0, 2, 2], [2, 0, 2, 2], [0, 2, 1, 2], [1, 2, 3, 2], [0, 4, 4, 2]]],
  ];
  const grids = [a.drawing({
    n: 1, name: "Board grids", scale: "Board", span: 2,
    svg: a.drawingSvg({
      width: W * 4, height: H + 30, label: "Four board grids: single column, multi-column, anchored, modular",
      body: kinds.map(([name, mods], i) => `<g transform="translate(${i * W} 0)">${board(mods)}${a.text(100, H + 13, name.toUpperCase(), { size: 17, role: "caps" })}</g>`).join(""),
    }),
  })];
  // sheet navigation: cells numbered across, lettered up, from the bottom left; title block strip at right
  const nav = (() => {
    const x0 = 14, y0 = 14, w = 300, h = 190, strip = 46;
    let out = `<path class="arch-solid-2d" d="M${x0} ${y0}h${w}v${h}h${-w}z"/>` + a.outline(`M${x0} ${y0}h${w}v${h}h${-w}z`, "profile") + a.outline(`M${x0 + w - strip} ${y0}V${y0 + h}`, "edge");
    const cw = (w - strip) / 3, ch = h / 3;
    for (let i = 1; i < 3; i++) out += a.outline(`M${x0 + cw * i} ${y0}V${y0 + h}`, "hidden") + a.outline(`M${x0} ${y0 + ch * i}H${x0 + w - strip}`, "hidden");
    for (let c = 0; c < 3; c++) for (let r = 0; r < 3; r++) out += a.text(x0 + cw * c + 14, y0 + ch * (2 - r) + 16, `${"ABC"[r]}${c + 1}`, { size: 11, anchor: "start", role: "bubble" });
    out += `<path class="arch-face" data-face="wash" d="M${x0 + w - strip + 6} ${y0 + 6}h${strip - 12}v${h * 0.55}h${-(strip - 12)}z"/>` + a.text(x0 + w - strip / 2, y0 + h - 16, "A-201", { size: 9.5, role: "bubble" });
    return a.drawingSvg({ width: 330, height: 220, label: "Sheet navigation: drawing cells A1 to C3 numbered from the bottom left, title block strip on the right", body: out });
  })();
  // ISO 216: each size is the last one halved across its long side (√2)
  const iso = (() => {
    const x0 = 16, y0 = 12, w = 168, h = w * Math.SQRT2 * 0 + 238;
    const scale = Math.min(168 / 841, 238 / 1189);
    const W0 = 841 * scale, H0 = 1189 * scale;
    let out = `<path class="arch-solid-2d" d="M${x0} ${y0}h${W0}v${H0}h${-W0}z"/>` + a.outline(`M${x0} ${y0}h${W0}v${H0}h${-W0}z`, "profile");
    let [cx, cy, cw, chh] = [x0, y0, W0, H0];
    for (let i = 0; i < 5; i++) {
      if (chh >= cw) { out += a.outline(`M${cx} ${cy + chh / 2}h${cw}`, "detail"); out += a.text(cx + cw / 2, cy + chh * 0.75, `A${i + 1}`, { size: Math.max(9, 14 - i), role: "bubble" }); chh /= 2; }
      else { out += a.outline(`M${cx + cw / 2} ${cy}v${chh}`, "detail"); out += a.text(cx + cw * 0.75, cy + chh / 2, `A${i + 1}`, { size: Math.max(9, 14 - i), role: "bubble" }); cw /= 2; }
    }
    void w; void h;
    return a.drawingSvg({ width: 200, height: 262, label: "ISO 216 halving from A0: each smaller size is the previous halved across its long side", body: out });
  })();
  const sizes = `<table class="arch-table"><thead><tr><th>ISO</th><th>mm</th><th>ARCH</th><th>in</th></tr></thead><tbody>${[["A0", "841 × 1189", "E", "36 × 48"], ["A1", "594 × 841", "D", "24 × 36"], ["A2", "420 × 594", "C", "18 × 24"], ["A3", "297 × 420", "B", "12 × 18"], ["A4", "210 × 297", "A", "9 × 12"]].map((r) => `<tr><td>${r[0]}</td><td class="arch-num">${r[1]}</td><td>${r[2]}</td><td class="arch-num">${r[3]}</td></tr>`).join("")}</tbody></table>`;
  const drawings = [...grids, a.drawing({ n: 2, name: "ISO 216 · ARCH", scale: "Proportion", svg: iso + sizes, rows: 2 }), a.drawing({ n: 3, name: "Sheet navigation", scale: "Sheet", svg: nav, span: 2 })];
  const notes = `<p class="arch-note"><b>Boards are storyboards.</b> Hierarchy inside a board, sequence across the set, paced so the longer one looks the more one finds. White space raises importance; if a board crowds, add a board. Three type roles only: title, label, caption.</p><p class="arch-note"><b>On the web</b> a sheet keeps its title block and drawing titles. Below 900 px the title block drops under the drawings; below 640 px every grid becomes one column and the pens scale by 0.8. Text in a drawing must still render at 6.5 px or more at 390 px wide.</p>`;
  return a.sheet({ id: "S-08", grid: "modular", drawings, notes, titleblock: tb("Sheets and boards", "S-08", { rows: [["Source", "Paper › Boards Design, Fundamentals"]] }) });
}

// ── S-00 · index ──
export function s00(list) {
  const rows = list.map(([id, title, what]) => `<tr><td>${id}</td><td>${title}</td><td class="arch-hide-sm">${what}</td></tr>`).join("");
  const index = `<table class="arch-table"><thead><tr><th>Sheet</th><th>Drawing</th><th class="arch-hide-sm">What it fixes</th></tr></thead><tbody>${rows}</tbody></table>`;
  const cover = paraline({
    W: 360, H: 300, view: "iso", bounds: BOUNDS, pad: 16, order: ["roof"], label: "The specimen pavilion, its roof lifted in accent",
    build: (S, P) => {
      pavilion(S, { roofMove: [0, 0, 110], roofClass: "arch-accent", floorWash: true });
      const z = FLOOR + WALL_H;
      const travel = [[-165, -135], [165, -135], [165, 135], [-165, 135]].map(([x, y]) => B.travel([x, y, z], [x, y, z + 110], P)).join("");
      return { ground: site(P, { lift: 110 }) + travel, over: person(P) };
    },
  });
  const notes = `<p class="arch-note"><b>The standard.</b> A figure is a plate in a drawing set. Choose the view by what must be revealed; let the pen carry depth (cut › profile › edge › detail › surface); give mass to poché and a seat to the ground; ghost the context; spend one colour on the one thing that matters; key every label; frame the drawing with a title and the sheet with a title block.</p><p class="arch-note">Distilled from the Paper file <i>Interior Design</i> (Fundamentals, Three-Dimension, Boards Design, Texture Design System, Inspirations). Conventions are redrawn here; no source plate is reproduced.</p>`;
  return a.sheet({ id: "S-00", grid: "anchored", drawings: [a.drawing({ n: 1, name: "The specimen pavilion", scale: "NTS", svg: cover }), a.drawing({ n: 2, name: "Sheet index", scale: "—", svg: index })], notes, titleblock: tb("Index", "S-00") });
}
