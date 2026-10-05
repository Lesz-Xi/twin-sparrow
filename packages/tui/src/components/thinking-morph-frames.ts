import { visibleWidth } from "../utils.js";

/**
 * Keep the existing tick: Loader also derives the trailing-dot cadence from it.
 * Changing only the left-hand frames must not retime the right-hand ellipsis.
 */
export const THINKING_MORPH_INTERVAL_MS = 110;

/**
 * One-cell adaptation of Thinking Orbs' Shaping (circle → triangle → square):
 * xi_pro_lab/xi-demos-gated.js, stateToMode.shaping and drawMorph.
 *
 * Six outline ticks hold each shape; four braille ticks suggest its dot transition.
 * The 3.3s loop approximates the lab's compact 20px preset (speed 2.08).
 * A terminal cell cannot reproduce the canvas's smoothly moving dot perimeter;
 * outlines keep the three shapes legible without widening the Working row.
 * This is indeterminate activity, not a claim about a model's reasoning phase.
 */
const THINKING_MORPH_RAW: readonly string[] = [
	// Circle holds, then its points narrow toward the triangle.
	"○",
	"○",
	"○",
	"○",
	"○",
	"○",
	"⠊",
	"⠑",
	"⠔",
	"⠤",
	// Triangle holds, then its points broaden toward the square.
	"△",
	"△",
	"△",
	"△",
	"△",
	"△",
	"⠤",
	"⠦",
	"⠶",
	"⠿",
	// Square holds, then its points round back toward the circle.
	"□",
	"□",
	"□",
	"□",
	"□",
	"□",
	"⠿",
	"⠶",
	"⠲",
	"⠒",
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
