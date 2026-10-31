// Daylight through a west window: where the sun falls on the floor for a given sun altitude.
// Plain geometry, in centimetres. Sun altitude is set directly: no date, latitude or orientation is modelled,
// and the sun is taken square to the window (in its plane of section).
export const ROOM = Object.freeze({ depth: 500, width: 400, height: 300, wall: 20, sill: 90, head: 240, opening: 160 });
export const MIN_ALT = 30, MAX_ALT = 70, DEFAULT_ALT = 40; // within this range both rays land on the floor

export function sample(value) {
  const n = Number(value);
  const alt = Math.min(MAX_ALT, Math.max(MIN_ALT, Number.isFinite(n) ? n : DEFAULT_ALT));
  const t = Math.tan((alt * Math.PI) / 180);
  // distances from the inside face of the window wall. The wall is ROOM.wall thick, so the nearest ray grazes the
  // inner edge of the sill and the deepest ray grazes the outer edge of the head.
  const near = ROOM.sill / t;
  const far = ROOM.head / t - ROOM.wall;
  const area = ((far - near) * ROOM.opening) / 1e4; // m²
  return { alt, t, near, far, area, reach: far / ROOM.depth };
}

export const metres = (cm) => (cm / 100).toFixed(2);
