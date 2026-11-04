// xi-architect-dsgn · arch-kit — the office drawing standard as code.
// Pure ESM, no I/O, no DOM. Layers:
//   1. pens + 2D drawing: plans, RCPs, sections, elevations, details, authored in drawing units (view2d)
//   2. sheet symbols: bubbles, grid lines, section/elevation markers, room tags, north, scale bar,
//      dimensions, keyed leaders, break lines, doors, hatch patterns
//   3. bridge(k): helpers on the paraline engine (engine/core): axo, exploded, plan oblique
//   4. HTML builders for the sheet: drawing title, legend, title block, sheet
// Every drawn open line is `path.iso-line[data-pen]`, so the engine's line-end check reads it. Symbol marks
// that are glyphs by convention (ticks, pointers, needles) are filled `path.arch-glyph`, never lines.
// Only roles "ext", "break", "grid", "cutline", "ground" and "ray" (light arriving from the sun) may carry
// data-free; arch-lint fails any other free end.

export const PENS = ["cut", "profile", "edge", "detail", "surface", "hidden", "center", "ghost", "dim", "leader", "travel", "ray"];
export const FREE_ROLES = ["ext", "break", "grid", "cutline", "ground", "ray"];

export const f = (value) => {
  const text = (Math.round(value * 100) / 100).toFixed(2).replace(/\.?0+$/, "");
  return text === "-0" ? "0" : text;
};
export const esc = (text) => String(text).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const attrs = (object) =>
  Object.entries(object)
    .filter(([, value]) => value !== undefined && value !== false && value !== null)
    .map(([key, value]) => (value === true ? ` ${key}=""` : ` ${key}="${esc(value)}"`))
    .join("");
export const pathD = (points, closed = false) => (points.length ? `M${points.map(([x, y]) => `${f(x)} ${f(y)}`).join("L")}${closed ? "Z" : ""}` : "");

const add = (a, b) => [a[0] + b[0], a[1] + b[1]];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1]];
const mul = (a, s) => [a[0] * s, a[1] * s];
const len = (a) => Math.hypot(a[0], a[1]);
const unit = (a) => mul(a, 1 / (len(a) || 1));
const perp = ([x, y]) => [-y, x];
const rot = ([x, y], degrees) => {
  const r = (degrees * Math.PI) / 180;
  return [x * Math.cos(r) - y * Math.sin(r), x * Math.sin(r) + y * Math.cos(r)];
};

// ── 1. pens ──────────────────────────────────────────────────────────────────

export function pen(d, tier = "detail", { free, role, className, part } = {}) {
  if (!d) return "";
  if (!PENS.includes(tier)) throw new Error(`unknown pen "${tier}"`);
  if (free && !FREE_ROLES.includes(role)) throw new Error(`a free end needs role ${FREE_ROLES.join("|")}, got "${role}"`);
  return `<path${attrs({ class: className ? `iso-line ${className}` : "iso-line", "data-pen": tier, "data-free": free === true ? true : free || undefined, "data-role": role, "data-part": part, d })}/>`;
}
// A legend sample of a pen (pen tables, keys): a specimen, not a drawn line, so it is not line-checked.
export const swatch = (d, tier) => `<path class="arch-sample-line" data-pen="${tier}" d="${d}"/>`;
// A closed outline has no ends to check; it still carries its pen.
export const outline = (d, tier = "detail", { part, className } = {}) => (d ? `<path${attrs({ class: className ? `arch-outline ${className}` : "arch-outline", "data-pen": tier, "data-part": part, d })}/>` : "");
export const glyph = (d, { tone } = {}) => (d ? `<path${attrs({ class: "arch-glyph", "data-tone": tone, d })}/>` : "");
export function text(x, y, value, { size = 9, anchor = "middle", role, weight, rotate } = {}) {
  return `<text${attrs({ x: f(x), y: f(y), "font-size": f(size), "text-anchor": anchor, "dominant-baseline": "central", "data-role": role, "font-weight": weight, transform: rotate ? `rotate(${f(rotate)} ${f(x)} ${f(y)})` : undefined })}>${esc(value)}</text>`;
}
export const ring = ([cx, cy], r, { tone } = {}) => `<circle${attrs({ class: "arch-ring", "data-tone": tone, cx: f(cx), cy: f(cy), r: f(r) })}/>`;
export const dot = ([cx, cy], r = 1.6, { target } = {}) => `<circle${attrs({ class: "arch-dot", "data-target": target, cx: f(cx), cy: f(cy), r: f(r) })}/>`;

export function drawingSvg({ width, height, label, body, defs = "", className }) {
  return `<svg${attrs({ xmlns: "http://www.w3.org/2000/svg", class: className ? `iso-svg ${className}` : "iso-svg", viewBox: `0 0 ${width} ${height}`, role: "img", "aria-label": label })}>${defs}${Array.isArray(body) ? body.join("") : body}</svg>`;
}

// ── 2D drawing in drawing units (y up), mapped to SVG user units ─────────────

// flipY true: drawing y is up (sections, elevations). false: y is down, like a world plan seen from above.
export function fit2d([minX, minY, maxX, maxY], width, height, pad = 24, { flipY = true } = {}) {
  const scale = Math.min((width - pad * 2) / (maxX - minX || 1), (height - pad * 2) / (maxY - minY || 1));
  const ox = pad + (width - pad * 2 - (maxX - minX) * scale) / 2 - minX * scale;
  const free = (height - pad * 2 - (maxY - minY) * scale) / 2;
  const oy = flipY ? pad + free + maxY * scale : pad + free - minY * scale;
  return { origin: [ox, oy], scale, flipY };
}

export const rectPts = (x, y, w, h) => [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];

export function view2d({ origin = [0, 0], scale = 1, flipY = true } = {}) {
  const pt = ([x, y]) => [origin[0] + x * scale, origin[1] + (flipY ? -y : y) * scale];
  const map = (points) => points.map(pt);
  const arcD = (c, r, a0, a1) => {
    const p0 = pt([c[0] + r * Math.cos((a0 * Math.PI) / 180), c[1] + r * Math.sin((a0 * Math.PI) / 180)]);
    const p1 = pt([c[0] + r * Math.cos((a1 * Math.PI) / 180), c[1] + r * Math.sin((a1 * Math.PI) / 180)]);
    const large = Math.abs(a1 - a0) > 180 ? 1 : 0;
    const sweep = (a1 > a0) === flipY ? 0 : 1;
    return `M${f(p0[0])} ${f(p0[1])}A${f(r * scale)} ${f(r * scale)} 0 ${large} ${sweep} ${f(p1[0])} ${f(p1[1])}`;
  };
  const V = {
    origin, scale, flipY, pt, map,
    d: (points, closed = false) => pathD(map(points), closed),
    line: (points, tier = "detail", options) => pen(pathD(map(points)), tier, options),
    // closed shape: a filled face (solid | tone | none) under its outline
    shape: (points, tier = "detail", { fill = "solid", part } = {}) => {
      const d = pathD(map(points), true);
      const face = fill === "none" ? "" : `<path class="${fill === "tone" ? "arch-tone-2d" : "arch-solid-2d"}" d="${d}"/>`;
      const body = face + outline(d, tier);
      return part ? `<g data-part="${esc(part)}">${body}</g>` : body;
    },
    rect: (x, y, w, h, tier = "detail", options) => V.shape(rectPts(x, y, w, h), tier, options),
    circle: (c, r, tier = "detail", { fill = "solid" } = {}) => {
      const [cx, cy] = pt(c);
      return `<circle class="${fill === "none" ? "arch-outline" : "arch-solid-2d arch-outline"}" data-pen="${tier}" cx="${f(cx)}" cy="${f(cy)}" r="${f(r * scale)}"/>`;
    },
    // cut mass: walls, slabs, columns, earth in section. Always stroked so lines can end on its edge.
    poche: (polygons) => `<path class="arch-poche-2d" fill-rule="evenodd" d="${polygons.map((points) => pathD(map(points), true)).join("")}"/>`,
    hatch: (points, patternId, tier = "detail") => {
      const d = pathD(map(points), true);
      return `<path class="arch-hatch" fill="url(#${patternId})" d="${d}"/>` + outline(d, tier);
    },
    arc: (c, r, a0, a1, tier = "surface", options) => pen(arcD(c, r, a0, a1), tier, options),
    // plan door: leaf drawn open, swing arc back to the closed position (both ends land on strokes)
    door: (hinge, width, closedAngle, openAngle, { leaf = "edge", swing = "surface" } = {}) => {
      const tip = [hinge[0] + width * Math.cos((openAngle * Math.PI) / 180), hinge[1] + width * Math.sin((openAngle * Math.PI) / 180)];
      return pen(pathD(map([hinge, tip])), leaf, { role: "door" }) + pen(arcD(hinge, width, openAngle, closedAngle), swing, { role: "swing" });
    },
    // dimension string in screen px offset from the measured points; slash ticks; text along the line
    dim: (a, b, offset, label, { gap = 3, ext = 3, size = 10 } = {}) => {
      const A = pt(a), B = pt(b);
      const u = unit(sub(B, A));
      const n = mul(unit(perp(u)), Math.sign(offset) || 1);
      const off = Math.abs(offset);
      const P1 = add(A, mul(n, off)), P2 = add(B, mul(n, off));
      const tick = (p) => {
        const s = unit(add(u, n)), w = mul(unit(perp(s)), 0.45), h = mul(s, 3.6);
        return glyph(pathD([add(add(p, h), w), add(sub(p, h), w), sub(sub(p, h), w), sub(add(p, h), w)], true));
      };
      const extLine = (from) => pen(pathD([add(from, mul(n, gap)), add(from, mul(n, off + ext))]), "dim", { role: "ext", free: true });
      const mid = mul(add(P1, P2), 0.5);
      const angle = (Math.atan2(u[1], u[0]) * 180) / Math.PI;
      const upright = angle > 90 || angle < -90 ? angle + 180 : angle;
      const at = add(mid, mul(n, size * 0.8));
      return extLine(A) + extLine(B) + pen(pathD([P1, P2]), "dim", { role: "dim" }) + tick(P1) + tick(P2) + text(at[0], at[1], label, { size, rotate: Math.abs(upright) > 0.01 ? upright : undefined });
    },
  };
  return V;
}

// ── 2. symbols (screen / SVG user units) ─────────────────────────────────────

export function gridLine(from, to, { label, r = 8, bubble = "start", size } = {}) {
  const dir = unit(sub(to, from));
  const start = bubble === "start" || bubble === "both" ? add(from, mul(dir, r)) : from;
  const end = bubble === "end" || bubble === "both" ? sub(to, mul(dir, r)) : to;
  const free = bubble === "both" ? undefined : bubble === "start" ? "end" : "start";
  let out = pen(pathD([start, end]), "center", { role: "grid", free });
  if (bubble === "start" || bubble === "both") out += bubbleMark(from, r, label, { size });
  if (bubble === "end" || bubble === "both") out += bubbleMark(to, r, label, { size });
  return out;
}
export const bubbleMark = (c, r, label, { size, tone } = {}) => ring(c, r, { tone }) + (label != null ? text(c[0], c[1] + 0.3, label, { size: size ?? r * 1.05, role: "bubble" }) : "");

// section marker: split bubble (NUM over SHEET) with a solid pointer toward the view direction
export function sectionMarker(c, r, { num = "1", sheet = "A-301", angle = 0 } = {}) {
  const dir = rot([1, 0], angle);
  const tip = add(c, mul(dir, r * 1.65));
  const pointer = glyph(pathD([tip, add(c, mul(rot(dir, 72), r)), add(c, mul(rot(dir, -72), r))], true));
  return pointer + ring(c, r) + pen(pathD([[c[0] - r, c[1]], [c[0] + r, c[1]]]), "detail", { role: "sym" }) + text(c[0], c[1] - r * 0.44, num, { size: r * 0.62, role: "bubble" }) + text(c[0], c[1] + r * 0.46, sheet, { size: r * 0.56 });
}
export function elevationTag(c, r, { num = "1", dirs = [0] } = {}) {
  const pointers = dirs.map((angle) => {
    const dir = rot([1, 0], angle);
    return glyph(pathD([add(c, mul(dir, r * 1.6)), add(c, mul(rot(dir, 70), r)), add(c, mul(rot(dir, -70), r))], true));
  });
  return pointers.join("") + ring(c, r) + text(c[0], c[1], num, { size: r * 0.8, role: "bubble" });
}
export function roomTag([cx, cy], { number = "101", name = "STUDIO", w = 54, h = 24 } = {}) {
  const x = cx - w / 2, y = cy - h / 2;
  return `<path class="arch-solid-2d" d="${pathD(rectPts(x, y, w, h), true)}"/>` + outline(pathD(rectPts(x, y, w, h), true), "detail") + pen(pathD([[x, cy], [x + w, cy]]), "surface", { role: "sym" }) + text(cx, cy - h / 4, number, { size: h * 0.36, role: "bubble" }) + text(cx, cy + h / 4, name, { size: h * 0.32, role: "caps" });
}
export function northArrow(c, r, angle = -90) {
  const dir = rot([1, 0], angle);
  const tip = add(c, mul(dir, r * 0.86)), tail = sub(c, mul(dir, r * 0.86));
  const side = mul(perp(dir), r * 0.32);
  const label = add(c, mul(dir, r * 1.45));
  return ring(c, r) + glyph(pathD([tip, add(c, side), tail], true)) + glyph(pathD([tip, sub(c, side), tail, c], true), { tone: "soft" }) + text(label[0], label[1], "N", { size: r * 0.85, role: "bubble" });
}
// scale bar: alternate solid and open bays; unitPx = SVG units per drawing unit; marks like [0, 1, 2, 5]
export function scaleBar([x, y], unitPx, marks = [0, 1, 2, 5], { units = "m", height = 4, size = 10 } = {}) {
  let out = "";
  for (let i = 0; i < marks.length - 1; i++) {
    const x0 = x + marks[i] * unitPx, x1 = x + marks[i + 1] * unitPx;
    const d = pathD(rectPts(x0, y - height, x1 - x0, height), true);
    out += i % 2 === 0 ? glyph(d) + outline(d, "detail") : `<path class="arch-solid-2d" d="${d}"/>` + outline(d, "detail");
  }
  out += marks.map((m, i) => text(x + m * unitPx, y + size * 0.95, i === marks.length - 1 ? `${m} ${units}` : String(m), { size, anchor: i === marks.length - 1 ? "start" : "middle" })).join("");
  return out;
}
export function breakLine(a, b, { amp = 5 } = {}) {
  const u = unit(sub(b, a)), n = perp(u), L = len(sub(b, a)), m = add(a, mul(u, L / 2));
  const pts = [a, sub(m, mul(u, amp * 0.6)), add(sub(m, mul(u, amp * 0.2)), mul(n, amp)), sub(add(m, mul(u, amp * 0.2)), mul(n, amp)), add(m, mul(u, amp * 0.6)), b];
  return pen(pathD(pts), "detail", { role: "break", free: true });
}
// keyed leader: dot on the part, straight run (optional elbow), ends on the key bubble's rim
export function leader({ from, via = [], key, n, target, r = 6.5 }) {
  const last = via.length ? via[via.length - 1] : from;
  const dir = unit(sub(key, last));
  const rim = sub(key, mul(dir, r));
  return pen(pathD([from, ...via, rim]), "leader", { role: "leader" }) + dot(from, 1.7, { target }) + ring(key, r, { tone: "accent" }) + text(key[0], key[1] + 0.2, String(n), { size: r * 1.15, role: "key" });
}

// Keys in aligned side columns. items: [{ text, at: [x, y], part, side?: "left" | "right", n?, value?, readout? }].
// Each key sits level with its dot (a horizontal leader) unless keys would crowd, then the smallest shift.
// Numbering runs in reading order (left column top to bottom, then right) unless items carry n: give n when
// several drawings on a sheet share one keynote list. cols: { left, right } x of the key centres — keep them
// close to the drawn object, not at the drawing's edge. Returns { svg, legend } (legend sorted by n).
// arch-lint still proves the result: dots on parts, no crossings.
export function keyedLeaders(items, { width, r = 10, inset = 18, elbow = 26, space = 26, top = 16, bottom, cols: at } = {}) {
  const cols = { left: Math.max(inset + r, at?.left ?? -Infinity), right: Math.min(width - inset - r, at?.right ?? Infinity) };
  const placed = [];
  for (const side of ["left", "right"]) {
    const col = items.filter((it) => (it.side ?? (it.at[0] < width / 2 ? "left" : "right")) === side).sort((p, q) => p.at[1] - q.at[1]);
    let last = -Infinity;
    for (const it of col) {
      let y = Math.max(it.at[1], last + space, top + r);
      if (bottom != null) y = Math.min(y, bottom - r);
      last = y;
      placed.push({ ...it, side, key: [cols[side], y] });
    }
  }
  const svg = placed
    .map((p, i) => {
      const ex = p.key[0] + (p.side === "left" ? elbow : -elbow);
      const via = Math.abs(p.key[1] - p.at[1]) < 0.5 ? [] : [[ex, p.key[1]]];
      return leader({ from: p.at, via, key: p.key, n: p.n ?? i + 1, target: p.part, r });
    })
    .join("");
  return { svg, placed, legend: placed.map((p, i) => ({ n: p.n ?? i + 1, text: p.text, value: p.value ?? "", readout: p.readout })).sort((p, q) => p.n - q.n) };
}

// hatch and flooring patterns; ids are prefixed per page. Strokes scale with the drawing (arch.css).
export function hatchDefs(prefix = "ah", { s = 6 } = {}) {
  const P = (id, w, h, body) => `<pattern id="${prefix}-${id}" patternUnits="userSpaceOnUse" width="${f(w)}" height="${f(h)}">${body}</pattern>`;
  const h = (d) => `<path class="arch-h" d="${d}"/>`;
  const ink = (d) => `<path class="arch-h-ink" d="${d}"/>`;
  const dots = (list, r = 0.45) => list.map(([x, y]) => `<circle class="arch-h-dot" cx="${f(x)}" cy="${f(y)}" r="${f(r)}"/>`).join("");
  const diag = (w) => `M0 ${f(w)}L${f(w)} 0M${f(-w / 4)} ${f(w / 4)}L${f(w / 4)} ${f(-w / 4)}M${f((w * 3) / 4)} ${f((w * 5) / 4)}L${f((w * 5) / 4)} ${f((w * 3) / 4)}`;
  const brick = (w, hh) => `<rect class="arch-h-ground" width="${f(w * 2)}" height="${f(hh * 2)}"/>` + h(`M0 0H${f(w * 2)}M0 ${f(hh)}H${f(w * 2)}M0 ${f(hh * 2)}H${f(w * 2)}M0 0V${f(hh)}M${f(w)} 0V${f(hh)}M${f(w / 2)} ${f(hh)}V${f(hh * 2)}M${f(w * 1.5)} ${f(hh)}V${f(hh * 2)}`);
  const defs = [
    P("diag", s, s, h(diag(s))),
    P("steel", s / 2, s / 2, h(diag(s / 2))),
    P("earth", s * 2, s * 2, h(diag(s * 2)) + h(`M${f(s * 0.5)} ${f(s * 2)}L${f(s * 2)} ${f(s * 0.5)}`) + h(`M${f(s)} ${f(s * 2)}L${f(s * 2)} ${f(s)}`)),
    P("concrete", s * 4, s * 4, dots([[1.5, 2.2], [7.4, 5.1], [13.1, 1.4], [19.6, 8.2], [4.2, 14.3], [10.8, 18.9], [17.2, 15.5], [22.3, 21.4], [2.6, 22.8], [15.1, 9.6]].map(([x, y]) => [(x * s) / 6, (y * s) / 6])) + h(`M${f(s * 0.9)} ${f(s * 1.6)}l${f(s * 0.5)} ${f(-s * 0.35)}l${f(-s * 0.1)} ${f(s * 0.6)}z M${f(s * 2.6)} ${f(s * 3.1)}l${f(s * 0.45)} ${f(s * 0.3)}l${f(-s * 0.55)} ${f(s * 0.15)}z`)),
    P("insulation", s * 1.6, s * 1.6, h(`M${f(s * 0.8)} 0C${f(s * 1.75)} ${f(s * 0.1)} ${f(s * 1.75)} ${f(s * 0.7)} ${f(s * 0.8)} ${f(s * 0.8)}C${f(-s * 0.15)} ${f(s * 0.9)} ${f(-s * 0.15)} ${f(s * 1.5)} ${f(s * 0.8)} ${f(s * 1.6)}`)),
    P("wood", s * 4, s, h(`M0 ${f(s * 0.35)}C${f(s)} ${f(s * 0.05)} ${f(s * 2)} ${f(s * 0.65)} ${f(s * 4)} ${f(s * 0.35)}`) + h(`M0 ${f(s * 0.85)}C${f(s * 1.4)} ${f(s * 0.65)} ${f(s * 2.6)} ${f(s * 1.05)} ${f(s * 4)} ${f(s * 0.85)}`)),
    P("stone", s * 1.5, s * 1.5, h(diag(s * 1.5)) + h(`M0 0L${f(s * 1.5)} ${f(s * 1.5)}`)),
    P("glass", s * 3, s * 3, h(`M${f(s * 0.6)} ${f(s * 1.2)}l${f(s * 0.6)} ${f(-s * 0.6)}M${f(s * 0.9)} ${f(s * 1.5)}l${f(s * 0.9)} ${f(-s * 0.9)}M${f(s * 1.5)} ${f(s * 1.5)}l${f(s * 0.6)} ${f(-s * 0.6)}`)),
    P("gwb", s, s, dots([[s * 0.25, s * 0.3], [s * 0.75, s * 0.8]], 0.3)),
    P("running", s * 2, s, brick(s * 2 / 2, s / 2)),
    P("stacked", s * 2, s, `<rect class="arch-h-ground" width="${f(s * 2)}" height="${f(s)}"/>` + h(`M0 0H${f(s * 2)}M0 ${f(s / 2)}H${f(s * 2)}M0 0V${f(s)}M${f(s)} 0V${f(s)}`)),
    P("basket", s * 2, s * 2, `<rect class="arch-h-ground" width="${f(s * 2)}" height="${f(s * 2)}"/>` + h(`M0 0H${f(s * 2)}M0 ${f(s * 2)}H${f(s * 2)}M0 0V${f(s * 2)}M${f(s * 2)} 0V${f(s * 2)}M${f(s)} 0V${f(s * 2)}M0 ${f(s)}H${f(s * 2)}M0 ${f(s / 2)}H${f(s)}M${f(s * 1.5)} ${f(s)}V${f(s * 2)}`)),
    P("herringbone", s * 2, s * 2, `<rect class="arch-h-ground" width="${f(s * 2)}" height="${f(s * 2)}"/>` + h(`M0 ${f(s)}L${f(s)} 0M0 ${f(s * 2)}L${f(s * 2)} 0M${f(s)} ${f(s * 2)}L${f(s * 2)} ${f(s)}M${f(s)} 0L${f(s * 2)} ${f(s)}M${f(s * 0.5)} ${f(s * 0.5)}L${f(s * 1.5)} ${f(s * 1.5)}`)),
  ];
  return `<defs>${defs.join("")}</defs>`;
}
export const HATCHES = ["diag", "steel", "earth", "concrete", "insulation", "wood", "stone", "glass", "gwb", "running", "stacked", "basket", "herringbone"];

// ── 3. bridge to the paraline engine ─────────────────────────────────────────

// Camera presets. The engine's default (45°, 30°) is a 2:1 dimetric, not an isometric.
export const VIEWS = Object.freeze({
  iso: { azimuth: 45, elevation: 35.264 },
  dimetric: { azimuth: 45, elevation: 30 },
  trimetric: { azimuth: 30, elevation: 30 },
  trimetricLong: { azimuth: 60, elevation: 30 },
  planOblique45: { azimuth: 45, s: 1 },
  planOblique30: { azimuth: 30, s: 1 },
});

function hull(points) {
  const p = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  if (p.length < 3) return p;
  const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lower = [], upper = [];
  for (const q of p) {
    while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], q) <= 0) lower.pop();
    lower.push(q);
  }
  for (const q of p.reverse()) {
    while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], q) <= 0) upper.pop();
    upper.push(q);
  }
  return [...lower.slice(0, -1), ...upper.slice(0, -1)];
}
const signedArea = (ring) => ring.reduce((sum, [x, y], i) => {
  const [nx, ny] = ring[(i + 1) % ring.length];
  return sum + x * ny - nx * y;
}, 0) / 2;
function mulberry(seed) {
  return () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function bridge(k) {
  if (!k?.iso) throw new Error("bridge(k) needs the engine core module (engine/core/iso-kit.mjs)");
  const at = (p, P) => k.iso(p, P);
  const ringOfShape = (shape, steps = 8) => (Array.isArray(shape) ? shape : "cx" in shape ? k.circleRing(shape.cx, shape.cy, shape.r, steps * 4) : k.ringOf(shape, steps));
  const B = {
    VIEWS,
    // screen length of `units` along a world axis (scale bars, people)
    unitPx: (P, axis = [1, 0, 0]) => len(k.axisVector(P, axis)),
    // the subject's silhouette: its parts' fill paths stroked heavy, painted before the parts
    profileUnderlay: (fills) => `<g class="arch-underlay" aria-hidden="true">${fills.filter(Boolean).map((d) => `<path class="arch-profile" d="${d}"/>`).join("")}</g>`,
    // vertical box edges between two visible faces (extrude draws only silhouette verticals);
    // tangent edges of rounded corners are skipped, as drafting does
    interiorEdges: (shape, z, height, P, { steps = 8, minAngle = 25 } = {}) => {
      const ring = ringOfShape(shape, steps);
      const count = ring.length;
      const counter = signedArea(ring) > 0;
      const [vx, vy] = k.towardViewer(P);
      const normals = ring.map(([ax, ay], i) => {
        const [bx, by] = ring[(i + 1) % count];
        const n = counter ? [by - ay, -(bx - ax)] : [-(by - ay), bx - ax];
        return unit(n);
      });
      const facing = normals.map(([nx, ny]) => nx * vx + ny * vy > 1e-9);
      const out = [];
      for (let i = 0; i < count; i++) {
        const prev = (i + count - 1) % count;
        if (!facing[prev] || !facing[i]) continue;
        const cos = normals[prev][0] * normals[i][0] + normals[prev][1] * normals[i][1];
        if ((Math.acos(Math.max(-1, Math.min(1, cos))) * 180) / Math.PI < minAngle) continue;
        const [x, y] = ring[i];
        out.push(pathD([at([x, y, z], P), at([x, y, z + height], P)]));
      }
      return out.join("");
    },
    edgesPen: (d, tier = "edge") => pen(d, tier, { role: "edge" }),
    // one face's own polygon (the meaningful face); kind: accent | shade | wash
    face: (points3, P, kind = "accent", { part } = {}) => `<path${attrs({ class: "arch-face", "data-face": kind, "data-part": part, d: pathD(points3.map((p) => at(p, P)), true) })}/>`,
    // ground plane with seeded stipple
    groundPlane: (shape, z, P, { stipple = 0, seed = 7, r = 0.42, steps = 8 } = {}) => {
      const ring = ringOfShape(shape, steps);
      let out = `<path class="arch-ground" d="${pathD(ring.map(([x, y]) => at([x, y, z], P)), true)}"/>`;
      if (stipple > 0) {
        const xs = ring.map((p) => p[0]), ys = ring.map((p) => p[1]);
        const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
        const rand = mulberry(seed);
        const n = Math.round((x1 - x0) * (y1 - y0) * stipple);
        const inside = ([px, py]) => {
          let hit = false;
          for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
            const [xi, yi] = ring[i], [xj, yj] = ring[j];
            if (yi > py !== yj > py && px < ((xj - xi) * (py - yi)) / (yj - yi) + xi) hit = !hit;
          }
          return hit;
        };
        const dots = [];
        for (let i = 0; i < n; i++) {
          const p = [x0 + rand() * (x1 - x0), y0 + rand() * (y1 - y0)];
          if (!inside(p)) continue;
          const [sx, sy] = at([p[0], p[1], z], P);
          dots.push(`<circle class="arch-stipple" cx="${f(sx)}" cy="${f(sy)}" r="${f(r * (0.7 + rand() * 0.6))}"/>`);
        }
        out += `<g class="arch-stipples">${dots.join("")}</g>`;
      }
      return out;
    },
    // flat 45°-sun cast shadows on the ground: hull of each volume's base and top, displaced along the sun
    castShadow: (volumes, P, { z = 0, length = 0.8, sun } = {}) => {
      const a = (P.azimuth * Math.PI) / 180;
      const [sx, sy] = sun ?? [Math.sin(a) * length, -Math.cos(a) * length];
      const paths = volumes.map(({ shape, z0, z1, steps }) => {
        const ring = ringOfShape(shape, steps ?? 8);
        const pts = [];
        for (const [x, y] of ring) for (const h of [z0, z1]) pts.push([x + sx * (h - z), y + sy * (h - z)]);
        return pathD(hull(pts).map(([x, y]) => at([x, y, z], P)), true);
      });
      return `<path class="arch-shadow" d="${paths.join("")}"/>`;
    },
    // exploded axonometric: dashed accent lines from where a part bears at rest to the same point apart.
    // Draw them UNDER the parts (scene ground layer) so the moved part covers their upper ends.
    travel: (from3, to3, P) => pen(pathD([at(from3, P), at(to3, P)]), "travel", { role: "travel" }),
    // entourage: a standing figure facing the viewer, height in world units, feet on the ground point
    person: (feet3, P, { height = 170 } = {}) => personAt(at(feet3, P), len(k.axisVector(P, [0, 0, height]))),
    // plan oblique = the orthographic camera at atan(1/s), stretched by √(1+s²) in y (depth order is unchanged)
    planOblique: ({ azimuth = 45, s = 1 } = {}) => ({ azimuth, elevation: (Math.atan(1 / s) * 180) / Math.PI, yScale: Math.sqrt(1 + s * s) }),
    obliqueGroup: (body, yScale) => `<g class="arch-oblique" transform="matrix(1 0 0 ${f(yScale)} 0 0)">${body}</g>`,
    // A paraline scene on the engine's recorder: every part records its true shape, depth order is measured
    // (parts at z = 0 stand on the ground; everything else must be held by contact, as the audit's support check demands)
    // (A.settle), the audit runs on --audit, and subject parts get the profile underlay. Pass the audit module
    // as A. A part with `move` is recorded at rest and drawn apart (exploded axo); list its piece in `order`.
    scene: (A, P, { order = [], spring } = {}) => {
      const R = A.recorder(P, { order, spring });
      const subject = [];
      const put = (name, centre, paths, shape, { className, inner = "", tone = "hi", crease = "mid", isSubject = true, move = [0, 0, 0], piece } = {}) => {
        const svg = `<g data-part="${esc(name)}">${k.solidSvg(paths, { tone, crease, className, inner })}</g>`;
        R.put({ name, piece: piece ?? name.split(".")[0], at: centre, svg, move, shapes: [R.solid(shape)] });
        if (isSubject) subject.push({ d: paths.fill, move });
      };
      const S = {
        R, P,
        slab: (name, plan, z, height, options = {}) => {
          const steps = options.steps ?? (plan.r ? 8 : 1);
          const paths = k.slabOf(plan, z, height, P, steps, options.bevel ?? 0);
          const edges = B.interiorEdges(plan, z, height, P, { steps });
          const inner = (options.faces ?? []).map(([points, kind]) => B.face(points, P, kind)).join("") + (options.inner ?? "") + (edges ? pen(edges, options.edgePen ?? "edge", { role: "edge" }) : "");
          put(name, [plan.x + plan.w / 2, plan.y + plan.d / 2, z + height / 2], paths, A.slab(plan, z, height, { name, owner: options.piece ?? name.split(".")[0], ground: options.ground ?? z <= 1e-6 }, steps), { ...options, inner });
        },
        cylinder: (name, cx, cy, r, z, height, options = {}) => {
          const paths = k.cylinder(cx, cy, r, z, height, P, options.steps ?? 36, options.bevel ?? 0);
          put(name, [cx, cy, z + height / 2], paths, A.cylinder(cx, cy, r, z, height, { name, owner: options.piece ?? name.split(".")[0], ground: options.ground ?? z <= 1e-6 }), options);
        },
        // lines that belong between the ground and the parts, or over everything (leaders, travel lines)
        // any other kit part (lathe bodies, prisms): its paths and its recorded audit shape
        part: (name, centre, paths, shape, options = {}) => put(name, centre, paths, shape, options),
        render: ({ underlay = true, ground = "", over = "" } = {}) => {
          A.settle(R, P);
          R.items.sort((a, b) => a.key - b.key);
          A.auditOrExit(R, P);
          const apart = (move, svg) => (move.some(Boolean) ? `<g transform="${k.translateAlong(P, move)}">${svg}</g>` : svg);
          const under = underlay && subject.length ? B.profileUnderlay([]) .replace("</g>", subject.map(({ d, move }) => apart(move, `<path class="arch-profile" d="${d}"/>`)).join("") + "</g>") : "";
          return ground + under + R.items.map((item) => apart(item.move, item.svg)).join("") + over;
        },
      };
      return S;
    },
  };
  return B;
}

// a standing figure facing the viewer: feet at [fx, fy], H = screen height (bridge.person, 2D sections and elevations)
export function personAt([fx, fy], H) {
  const body = [[-0.035, -0.86], [-0.13, -0.83], [-0.16, -0.55], [-0.13, -0.54], [-0.11, -0.74], [-0.1, -0.5], [-0.075, 0], [-0.025, 0], [0, -0.42], [0.025, 0], [0.075, 0], [0.1, -0.5], [0.11, -0.74], [0.13, -0.54], [0.16, -0.55], [0.13, -0.83], [0.035, -0.86]];
  const pts = body.map(([x, y]) => [fx + x * H, fy + y * H]);
  const hr = 0.066 * H, hy = fy - 0.93 * H;
  return `<path class="arch-person" d="${pathD(pts, true)}M${f(fx - hr)} ${f(hy)}a${f(hr)} ${f(hr)} 0 1 0 ${f(hr * 2)} 0a${f(hr)} ${f(hr)} 0 1 0 ${f(-hr * 2)} 0Z"/>`;
}

// ── 4. the sheet (HTML) ──────────────────────────────────────────────────────

export const drawingTitle = ({ n, name, scale = "NTS" }) =>
  `<figcaption class="arch-dtitle"><span class="arch-n">${esc(n)}</span><span class="arch-name">${esc(name)}</span><span class="arch-scale">${esc(scale)}</span></figcaption>`;

export const drawing = ({ n, name, scale, svg, span, rows, cell }) =>
  `<figure${attrs({ class: "arch-drawing", "data-cell": cell, "data-span": span, "data-rows": rows })}>${svg}${drawingTitle({ n, name, scale })}</figure>`;

export const legend = (items, { label = "Key" } = {}) =>
  `<ol class="arch-legend" aria-label="${esc(label)}">${items
    .map(({ n, text: t, value = "", readout }) => `<li><span class="arch-k">${esc(n)}</span><span>${esc(t)}</span><span class="arch-v"${readout ? ` data-readout="${esc(readout)}"` : ""}>${esc(value)}</span></li>`)
    .join("")}</ol>`;

export function titleBlock({ project, title, sheet, scale = "NTS", date, drawn = "XI", status, extra = [] }) {
  const cell = (label, value, className = "") => `<div><span class="arch-tb-label">${esc(label)}</span><span class="${className}">${value}</span></div>`;
  return `<aside class="arch-titleblock" aria-label="Title block">${cell("Project", esc(project), "arch-tb-project")}${cell("Drawing", esc(title), "arch-tb-title")}${extra.map(([l, v]) => cell(l, v)).join("")}${cell("Scale", esc(scale))}${date ? cell("Date", esc(date)) : ""}${status ? cell("Status", esc(status)) : ""}${cell("Drawn", esc(drawn))}<div class="arch-tb-spacer"></div>${cell("Sheet", esc(sheet), "arch-tb-sheet")}</aside>`;
}

export function sheet({ id, grid = "anchored", drawings = [], notes = "", titleblock, label, palette }) {
  return `<section${attrs({ class: "arch-sheet", "data-grid": grid, "data-sheet": id, "data-palette": palette, "aria-label": label ?? `Sheet ${id}` })}><div class="arch-field-area"><div class="arch-cells">${drawings.join("")}</div>${notes ? `<div class="arch-notes">${notes}</div>` : ""}</div>${titleblock}</section>`;
}
