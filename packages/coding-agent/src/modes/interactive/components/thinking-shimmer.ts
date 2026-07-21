import { Text } from "@twin-sparrow/tui";
import { theme } from "../theme/theme.js";

/**
 * Sweep cadence. "Thinking" = 8 letters → 14 ping-pong steps → ~2s round trip.
 * Sits in the doctrine band next to the 110ms morph cadence; the sweep animates
 * on existing render ticks (Working loader) — no timer of its own.
 */
const STEP_MS = 140;

/**
 * Pure frame builder — a brightness band sweeping across the LETTERS of the
 * label (T→g→T for "Thinking..."), trailing dots stay static. Center char is
 * bright text, its neighbors carry the sage icon accent, the rest stays the
 * thinkingText base. Exported for tests.
 */
export function computeShimmerFrame(label: string, phase: number): string {
	const chars = [...label];
	const letterIndexes = chars.flatMap((ch, i) =>
		/[\p{L}\p{N}]/u.test(ch) ? [i] : [],
	);
	if (letterIndexes.length === 0) {
		return theme.italic(theme.fg("thinkingText", label));
	}
	const n = letterIndexes.length;
	// Ping-pong over letter positions: 0..n-1..1 (period 2n-2).
	const period = Math.max(1, 2 * n - 2);
	const p = ((phase % period) + period) % period;
	const pos = p < n ? p : period - p;
	const center = letterIndexes[pos] ?? letterIndexes[0] ?? 0;

	let out = "";
	for (let i = 0; i < chars.length; i++) {
		const ch = chars[i] ?? "";
		const letterSlot = letterIndexes.indexOf(i);
		if (letterSlot === -1) {
			// Dots / punctuation: static base, never part of the sweep.
			out += theme.fg("thinkingText", ch);
			continue;
		}
		if (i === center) {
			out += theme.fg("text", ch);
		} else if (Math.abs(letterSlot - pos) === 1) {
			out += theme.fg("iconAccent", ch);
		} else {
			out += theme.fg("thinkingText", ch);
		}
	}
	return theme.italic(out);
}

/**
 * "Thinking..." status line with a restrained shimmer sweep while thinking is
 * live. Phase derives from wall time at render — the Working loader's ticks
 * (and stream deltas) repaint the frame, so no interval or dispose lifecycle
 * exists to leak. Inactive: byte-identical to the old static italic label.
 */
export class ThinkingShimmerText extends Text {
	private label: string;
	private active = false;

	constructor(label: string, paddingX = 0, paddingY = 0) {
		super("", paddingX, paddingY);
		this.label = label;
		this.applyStatic();
	}

	setLabel(label: string): void {
		if (label === this.label) {
			return;
		}
		this.label = label;
		if (!this.active) {
			this.applyStatic();
		}
	}

	setActive(active: boolean): void {
		if (active === this.active) {
			return;
		}
		this.active = active;
		if (!active) {
			this.applyStatic();
		}
	}

	isActive(): boolean {
		return this.active;
	}

	override render(width: number): string[] {
		if (this.active) {
			const phase = Math.floor(Date.now() / STEP_MS);
			this.setText(computeShimmerFrame(this.label, phase));
		}
		return super.render(width);
	}

	private applyStatic(): void {
		this.setText(theme.italic(theme.fg("thinkingText", this.label)));
	}
}
