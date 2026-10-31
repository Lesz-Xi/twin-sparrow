// Shared context for the specimen plates: the engine, the standard, the sheet furniture.
import * as k from "../engine/core/iso-kit.mjs";
import * as A from "../engine/core/audit.mjs";
import * as a from "../kit/arch-kit.mjs";

export { k, A, a };
export const B = a.bridge(k);
export const PROJECT = "XI Drawing Standard";
export const DATE = "2026-10-15";

// A paraline drawing on the engine. view: a VIEWS key or { azimuth, elevation } or { azimuth, s } (plan oblique).
// build(S, P, yScale) records parts on the scene and may return { ground, over, overScreen } markup.
// overScreen is drawn after the oblique stretch, in final coordinates (use it for text and keys).
export function paraline({ W = 360, H = 300, view = "iso", bounds, pad = 22, order = [], build, label }) {
  const v = typeof view === "string" ? a.VIEWS[view] : view;
  const ob = v.s != null ? B.planOblique(v) : null;
  const cam = ob ? { azimuth: ob.azimuth, elevation: ob.elevation } : { azimuth: v.azimuth, elevation: v.elevation };
  const ys = ob?.yScale ?? 1;
  const P = k.fitProjection(bounds, W, H / ys, { pad: pad / ys, ...cam });
  const S = B.scene(A, P, { order });
  const { ground = "", over = "", overScreen = "" } = build(S, P, ys) ?? {};
  const body = S.render({ ground, over });
  return a.drawingSvg({ width: W, height: H, label, body: (ob ? B.obliqueGroup(body, ys) : body) + overScreen });
}

export const tb = (title, sheet, extra = {}) => a.titleBlock({ project: PROJECT, title, sheet, scale: extra.scale ?? "As shown", date: DATE, status: extra.status ?? "Standard", extra: extra.rows ?? [] });
