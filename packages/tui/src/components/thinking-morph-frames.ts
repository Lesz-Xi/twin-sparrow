import { visibleWidth } from "../utils.js";

/**
 * Thinking morph cadence (ms). Slightly slower than the default braille loader (80ms)
 * so the glyph has mass and seijaku rather than thrash.
 */
export const THINKING_MORPH_INTERVAL_MS = 110;

/**
 * Raw morph phases approximating the authored reference:
 * 1. Radial dashes — six-fold ring spin (active consideration)
 * 2. Hexagon — structure coheres
 * 3. Vertex dots — structure thins to points
 *
 * Prefer widely available geometric codepoints; avoid rare symbols that tofu.
 */
const THINKING_MORPH_RAW: readonly string[] = [
	// Phase 1: radial dash spin (six-fold)
	"✶",
	"✷",
	"✸",
	"✹",
	"✺",
	"✹",
	"✸",
	"✷",
	// Phase 2: hexagon coalesce + brief hold
	"⬡",
	"⬢",
	"⬡",
	"⬡",
	// Phase 3: dissolve to vertex dots / points
	"◎",
	"⊙",
	"∘",
	"·",
];

function padFrameToWidth(frame: string, width: number): string {
	const w = visibleWidth(frame);
	if (w >= width) {
		return frame;
	}
	return frame + " ".repeat(width - w);
}

function normalizeFrames(frames: readonly string[]): readonly string[] {
	const maxWidth = frames.reduce(
		(max, frame) => Math.max(max, visibleWidth(frame)),
		0,
	);
	return frames.map((frame) => padFrameToWidth(frame, maxWidth));
}

/**
 * Fixed visual-width thinking morph frames for the agent Working loader.
 * Width is normalized so the status label does not jitter horizontally.
 */
export const THINKING_MORPH_FRAMES: readonly string[] =
	normalizeFrames(THINKING_MORPH_RAW);
