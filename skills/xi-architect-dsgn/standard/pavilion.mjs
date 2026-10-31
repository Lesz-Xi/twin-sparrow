// The specimen's one object: a small pavilion (cm). Plinth, four walls with a door opening, a lintel, an
// overhanging roof. Drawn in every projection so the plates compare views, not objects.
import { a, B, k } from "./common.mjs";

export const T = 15, WALL_H = 240, FLOOR = 15, ROOF_T = 15, OPEN_H = 200;
export const PLINTH = { x: -165, y: -135, w: 330, d: 270, r: 0 };
export const WALLS = {
  north: { x: -165, y: -135, w: 330, d: T, r: 0 },
  west: { x: -165, y: -120, w: T, d: 240, r: 0 },
  east: { x: 150, y: -120, w: T, d: 240, r: 0 },
  southWest: { x: -165, y: 120, w: 125, d: T, r: 0 },
  southEast: { x: 40, y: 120, w: 125, d: T, r: 0 },
};
export const LINTEL = { x: -40, y: 120, w: 80, d: T, r: 0 };
export const ROOF = { x: -185, y: -155, w: 370, d: 310, r: 0 };
export const TOP = FLOOR + WALL_H + ROOF_T;
export const SITE = { x: -330, y: -290, w: 660, d: 580, r: 0 };
export const BOUNDS = [...k.boxCorners(SITE, 0, 0), ...k.boxCorners(ROOF, 0, TOP)];

// record the pavilion on a scene; roofMove lifts the roof (exploded), roofClass styles it
export function pavilion(S, { roofMove = [0, 0, 0], roofClass, floorWash = false } = {}) {
  const inside = [[-150, -120, FLOOR], [150, -120, FLOOR], [150, 120, FLOOR], [-150, 120, FLOOR]];
  S.slab("plinth", PLINTH, 0, FLOOR, { faces: floorWash ? [[inside, "wash"]] : [] });
  for (const [name, plan] of Object.entries(WALLS)) S.slab(`wall.${name}`, plan, FLOOR, WALL_H);
  S.slab("wall.lintel", LINTEL, FLOOR + OPEN_H, WALL_H - OPEN_H);
  S.slab("roof", ROOF, FLOOR + WALL_H, ROOF_T, { move: roofMove, className: roofClass, piece: "roof" });
}

// site: ground with stipple and the flat 45° shadow of the whole volume (plus a lifted roof's own shadow)
export function site(P, { lift = 0, stipple = 0.0011 } = {}) {
  const volumes = lift ? [{ shape: PLINTH, z0: 0, z1: FLOOR + WALL_H }, { shape: ROOF, z0: FLOOR + WALL_H + lift, z1: TOP + lift }] : [{ shape: ROOF, z0: 0, z1: TOP }];
  return B.groundPlane(SITE, 0, P, { stipple }) + B.castShadow(volumes, P);
}

// travel lines from the wall-top corners the roof bears on, up to the same points on the lifted roof's underside
export function roofTravel(P, lift) {
  const z = FLOOR + WALL_H;
  const c = [[PLINTH.x, PLINTH.y], [PLINTH.x + PLINTH.w, PLINTH.y], [PLINTH.x + PLINTH.w, PLINTH.y + PLINTH.d], [PLINTH.x, PLINTH.y + PLINTH.d]];
  return c.map(([x, y]) => B.travel([x, y, z], [x, y, z + lift], P)).join("");
}

export const person = (P, at = [70, 215, 0]) => B.person(at, P, { height: 170 });

// ── the same pavilion as orthographic drawings (2D) ──
// plan cut at 1200 above the floor; roof above shown dashed
export function plan2d({ W = 360, H = 300 } = {}) {
  // world plan coordinates directly (y down = south): north is up on the sheet
  const fit = a.fit2d([-245, -225, 245, 205], W, H, 10, { flipY: false });
  const V = a.view2d(fit);
  const walls = V.poche([[[40, 135], [165, 135], [165, -135], [-165, -135], [-165, 135], [-40, 135], [-40, 120], [-150, 120], [-150, -120], [150, -120], [150, 120], [40, 120]]]);
  const plinth = V.rect(PLINTH.x, PLINTH.y, PLINTH.w, PLINTH.d, "detail", { part: "plinth" });
  const roof = a.outline(V.d([[ROOF.x, ROOF.y], [ROOF.x + ROOF.w, ROOF.y], [ROOF.x + ROOF.w, ROOF.y + ROOF.d], [ROOF.x, ROOF.y + ROOF.d]], true), "hidden");
  const gridX = [-157.5, 157.5].map((x, i) => a.gridLine(V.pt([x, -212]), V.pt([x, -165]), { label: "AB"[i], r: 10, bubble: "start" })).join("");
  const gridY = [-127.5, 127.5].map((y, i) => a.gridLine(V.pt([-235, y]), V.pt([-190, y]), { label: String(i + 1), r: 10, bubble: "start" })).join("");
  const top = V.pt([0, -178]), bottom = V.pt([0, 178]);
  const R = 14;
  const cut = a.sectionMarker(top, R, { num: "A", sheet: "S-03", angle: 180 }) + a.pen(a.pathD([[top[0], top[1] + R], V.pt([0, -142])]), "cut", { role: "cutline", free: "end" }) + a.sectionMarker(bottom, R, { num: "A", sheet: "S-03", angle: 180 }) + a.pen(a.pathD([[bottom[0], bottom[1] - R], V.pt([0, 142])]), "cut", { role: "cutline", free: "end" });
  const dims = V.dim([165, -135], [165, 135], -24, "2700", { size: 10 });
  const north = a.northArrow([W - 24, H - 28], 11);
  return { svg: a.drawingSvg({ width: W, height: H, label: "Pavilion plan: walls cut in poché, roof above dashed, grid, section cut A, depth dimension", body: [plinth, roof, walls, gridX, gridY, cut, dims, north] }), V, scale: fit.scale };
}

// section A–A through the door, looking west: cut mass in poché, the jamb and the far wall beyond, earth below
export function section2d({ W = 360, H = 300 } = {}) {
  const { origin, scale } = a.fit2d([-235, -55, 235, 300], W, H, 10);
  const V = a.view2d({ origin, scale });
  const u = (y) => -y; // looking west, north is on the right
  const box = (y0, y1, z0, z1) => [[u(y0), z0], [u(y1), z0], [u(y1), z1], [u(y0), z1]];
  const cut = V.poche([box(-235, 235, -45, 0), box(-135, 135, 0, FLOOR), box(-135, -120, FLOOR, FLOOR + WALL_H), box(120, 135, FLOOR + OPEN_H, FLOOR + WALL_H), box(-155, 155, FLOOR + WALL_H, TOP)]);
  const beyond = V.rect(u(120), FLOOR, 240, WALL_H, "detail", { fill: "none" }) + V.rect(u(135), FLOOR, 15, OPEN_H, "detail", { fill: "tone" });
  const [px, py] = V.pt([40, FLOOR]);
  const man = a.personAt([px, py], 170 * scale);
  const dim = V.dim([-155, 0], [-155, TOP], -22, "2700", { size: 10 });
  return { svg: a.drawingSvg({ width: W, height: H, label: "Section A through the door looking west: poché earth, plinth, wall, lintel and roof; the jamb and far wall beyond; a person for scale", body: [beyond, cut, man, dim] }), V, scale };
}

// south elevation: the silhouette in profile weight, faces in edge weight, the opening's depth in tone
export function elevation2d({ W = 360, H = 300 } = {}) {
  const { origin, scale } = a.fit2d([-235, -20, 235, 300], W, H, 10);
  const V = a.view2d({ origin, scale });
  const wall = V.shape([[-165, FLOOR], [-40, FLOOR], [-40, FLOOR + OPEN_H], [40, FLOOR + OPEN_H], [40, FLOOR], [165, FLOOR], [165, FLOOR + WALL_H], [-165, FLOOR + WALL_H]], "edge");
  const inside = V.rect(-40, FLOOR, 80, OPEN_H, "detail", { fill: "tone" });
  const plinth = V.rect(PLINTH.x, 0, PLINTH.w, FLOOR, "edge");
  const roof = V.rect(ROOF.x, FLOOR + WALL_H, ROOF.w, ROOF_T, "edge");
  const silhouette = a.outline(V.d([[-165, 0], [165, 0], [165, FLOOR + WALL_H], [185, FLOOR + WALL_H], [185, TOP], [-185, TOP], [-185, FLOOR + WALL_H], [-165, FLOOR + WALL_H]], true), "profile");
  const ground = a.pen(V.d([[-235, 0], [-165, 0]]), "cut", { role: "ground", free: "start" }) + a.pen(V.d([[165, 0], [235, 0]]), "cut", { role: "ground", free: "end" });
  const [px, py] = V.pt([105, 0]);
  const man = a.personAt([px, py], 170 * scale);
  return { svg: a.drawingSvg({ width: W, height: H, label: "South elevation: the pavilion's silhouette heavy, faces light, the opening in tone, ground line heavy, a person for scale", body: [inside, wall, plinth, roof, silhouette, ground, man] }), V, scale };
}
