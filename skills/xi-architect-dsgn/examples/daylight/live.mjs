// The parts of the plate that move with the sun, as path data. One function for the build (the rest state) and
// the page (every input), so the drawing at rest and the drawing in use cannot disagree.
//   g.axo: { o, ex, ey, ez, key, r } — the axonometric's linear projection and the fixed key of leader 2
//   g.sec: { o, s }                  — the section's origin and scale (u to the right, z up)
export function liveGeometry(m, g) {
  const f = (v) => Math.round(v * 100) / 100;
  const d = (pts, close) => "M" + pts.map(([x, y]) => f(x) + " " + f(y)).join("L") + (close ? "Z" : "");
  const A = ([x, y, z]) => [g.axo.o[0] + x * g.axo.ex[0] + y * g.axo.ey[0] + z * g.axo.ez[0], g.axo.o[1] + x * g.axo.ex[1] + y * g.axo.ey[1] + z * g.axo.ez[1]];
  const S = ([u, z]) => [g.sec.o[0] + u * g.sec.s, g.sec.o[1] - z * g.sec.s];
  const INNER = -250, OUTER = -270, SILL = 90, HEAD = 240, HALF = 80, FROM = -340;
  const x1 = INNER + m.near, x2 = INNER + m.far;
  // axonometric: the sunlit patch, and the four edge rays as they enter the room
  const patch = d([[x1, -HALF, 0], [x2, -HALF, 0], [x2, HALF, 0], [x1, HALF, 0]].map(A), true);
  const headIn = HEAD - (INNER - OUTER) * m.t; // the head ray where it crosses the inside face
  const rays = [[-HALF, SILL, x1], [HALF, SILL, x1], [-HALF, headIn, x2], [HALF, headIn, x2]].map(([y, z, x]) => d([A([INNER, y, z]), A([x, y, 0])]));
  const dot = A([(x1 + x2) / 2, 0, 0]);
  const [kx, ky] = g.axo.key;
  const len = Math.hypot(kx - dot[0], ky - dot[1]) || 1;
  const leader = d([dot, [kx - ((kx - dot[0]) / len) * g.axo.r, ky - ((ky - dot[1]) / len) * g.axo.r]]);
  // section: the two limiting rays from outside, the lit strip, the altitude angle at the near edge
  const secSill = d([S([FROM, SILL + (INNER - FROM) * m.t]), S([x1, 0])]);
  const secHead = d([S([FROM, HEAD + (OUTER - FROM) * m.t]), S([x2, 0])]);
  const strip = d([S([x1, 0]), S([x2, 0]), S([x2, 5]), S([x1, 5])], true);
  const L = S([x1, 0]), r = 40 * g.sec.s, a = Math.PI - (m.alt * Math.PI) / 180;
  const arc = `M${f(L[0] + r * Math.cos(a))} ${f(L[1] - r * Math.sin(a))}A${f(r)} ${f(r)} 0 0 0 ${f(L[0] - r)} ${f(L[1])}`;
  const t = Math.PI - (m.alt * Math.PI) / 360, R = 58 * g.sec.s;
  return { patch, rays, dot, leader, secSill, secHead, strip, arc, label: [f(L[0] + R * Math.cos(t)), f(L[1] - R * Math.sin(t))], text: Math.round(m.alt) + "°" };
}
