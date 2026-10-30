/** Original Working cadence: sixteen frames / 1.76s, ellipsis still 440ms. */
export const THINKING_MORPH_INTERVAL_MS = 110;

/**
 * Exact pre-Shaping sequence recovered from commit 7ab2a95:
 * starburst → hexagon → dissolving rings/dot → repeat.
 * These are visual motifs, not model-reasoning phases or progress estimates.
 * Every glyph occupies one terminal column; no raster or custom dot contour.
 */
export const THINKING_MORPH_FRAMES: readonly string[] = Object.freeze([
	"✶",
	"✷",
	"✸",
	"✹",
	"✺",
	"✹",
	"✸",
	"✷",
	"⬡",
	"⬢",
	"⬡",
	"⬡",
	"◎",
	"⊙",
	"∘",
	"·",
]);

/** Historical outline export retained for compatibility, not active Working. */
export const THINKING_MORPH_FALLBACK_FRAMES: readonly string[] = Object.freeze(
	["○", "△", "□"].flatMap((glyph) => Array.from({ length: 10 }, () => glyph)),
);

/** Compatibility exports now refer to the original 80ms TUI spinner. */
export const COMPACTION_GLYPH_INTERVAL_MS = 80;
export const COMPACTION_GLYPH_FRAMES: readonly string[] = Object.freeze([
	"⠋",
	"⠙",
	"⠹",
	"⠸",
	"⠼",
	"⠴",
	"⠦",
	"⠧",
	"⠇",
	"⠏",
]);
export const COMPACTION_GLYPH_FALLBACK_FRAMES = COMPACTION_GLYPH_FRAMES;
