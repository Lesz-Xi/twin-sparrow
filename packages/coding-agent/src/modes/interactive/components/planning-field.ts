import {
	type ActivityDot,
	type ActivityRGB,
	renderActivityPng,
} from "@twin-sparrow/tui";

/** Own horizontal adaptation of XI Lab matrix/till/weave gestures.
 * Geometry is shared with the approved offline study; no upstream engine code.
 * 24×6 grid + latent weft + tool/tail, with stable identities across the loop.
 */
export const PLANNING_SPEED = 1.2;
export const PLANNING_CYCLE_SECONDS = 15;
export const PLANNING_HANDOFF_MS = 250;
export const PLANNING_TICK_MS = 50; // bounded terminal redraw, not the browser's 30 Hz
const COLS = 24,
	ROWS = 6,
	TRANSITION = 0.9;
type Kind = "index" | "till" | "index-horizontal" | "weave";
const PHASES: readonly Readonly<{ kind: Kind; hold: number }>[] = [
	{ kind: "index", hold: 2.7 },
	{ kind: "till", hold: 4.5 },
	{ kind: "index-horizontal", hold: 2.7 },
	{ kind: "weave", hold: 4.5 },
];
export interface PlanningDot {
	readonly id: string;
	readonly x: number;
	readonly y: number;
	readonly a: number;
	readonly r: number;
}
export interface PlanningField {
	readonly index: number;
	readonly dots: readonly PlanningDot[];
}
const clamp = (x: number): number => Math.max(0, Math.min(1, x));
const ease = (value: number): number => {
	const x = clamp(value);
	return x * x * x * (x * (x * 6 - 15) + 10);
};
const mix = (a: number, b: number, t: number): number => a + (b - a) * t;
function toolAt(p: number): { x: number; y: number; dir: number } {
	const path = p * ROWS,
		row = Math.min(ROWS - 1, Math.floor(path)),
		fraction = Math.min(1, path - row),
		direction = row % 2 === 0 ? 1 : -1;
	if (fraction <= 0.79 || row === ROWS - 1) {
		const u = ease(Math.min(1, fraction / (row === ROWS - 1 ? 1 : 0.79)));
		return {
			x: direction === 1 ? u : 1 - u,
			y: row / (ROWS - 1),
			dir: direction,
		};
	}
	const u = ease((fraction - 0.79) / 0.21);
	return {
		x: direction === 1 ? 1 : 0,
		y: (row + u) / (ROWS - 1),
		dir: mix(direction, -direction, u),
	};
}
function pose(kind: Kind, p: number): PlanningDot[] {
	const dots: PlanningDot[] = [],
		tool = toolAt(p),
		end = Math.sin(Math.PI * clamp(p));
	const toolEnvelope = ease(p * 6) * ease((1 - p) * 6);
	const laidAt = (row: number, u: number): number =>
		ease((p * ROWS - row - (row % 2 === 0 ? u : 1 - u) * 0.79) / 0.12);
	for (let row = 0; row < ROWS; row++)
		for (let col = 0; col < COLS; col++) {
			const u = col / (COLS - 1),
				v = row / (ROWS - 1);
			let x = u,
				y = v,
				a = 0.24,
				r = 0.85;
			if (kind === "index" || kind === "index-horizontal") {
				const axis = kind === "index-horizontal" ? u : v,
					d = axis - mix(-0.24, 1.24, p),
					sweep = Math.exp((-d * d) / 0.022);
				a = 0.23 + 0.66 * sweep;
				r = 0.82 + 0.65 * sweep;
			} else if (kind === "till") {
				const distance = u - tool.x,
					lane = Math.exp(-(((v - tool.y) * 7) ** 2)),
					lift = Math.exp((-distance * distance) / 0.0055) * lane * end,
					done = laidAt(row, u);
				y -= lift * (0.115 + 0.025 * Math.sin(col * 2.7));
				y -= done * 0.014 * Math.sin(col * 1.9 + row * 0.8) * end;
				a = 0.22 + 0.58 * lift + 0.16 * done;
				r = 0.82 + 0.5 * lift;
			} else {
				const laid = laidAt(row, u),
					wave =
						Math.exp(-(((u - tool.x) * 10) ** 2)) *
						Math.exp(-(((v - tool.y) * 7) ** 2));
				x +=
					0.003 * Math.sin(v * 8 + col * 0.6) * Math.sin(p * Math.PI * 4) * end;
				y += ((col + row) % 2 === 0 ? -0.019 : 0.019) * laid;
				a = 0.24 + 0.25 * laid + 0.38 * wave * end;
				r = 0.82 + 0.24 * laid;
			}
			dots.push({ id: `g${row}-${col}`, x, y, a, r });
		}
	for (let row = 0; row < ROWS; row++)
		for (let col = 0; col < COLS - 1; col++) {
			const u = (col + 0.5) / (COLS - 1),
				v = row / (ROWS - 1),
				laid = laidAt(row, u),
				active = kind === "weave";
			dots.push({
				id: `w${row}-${col}`,
				x: u,
				y: v + (col % 2 === 0 ? 0.019 : -0.019) * (active ? laid : 0),
				a: active ? 0.48 * laid : 0,
				r: 0.65,
			});
		}
	for (let i = 0; i < 8; i++) {
		let x = tool.x,
			y = tool.y,
			a = 0,
			r = 0.9;
		if (kind === "till") {
			if (i < 3) {
				x += (i - 1) * 0.012;
				y -= i === 1 ? 0.013 : 0.052;
				r = i === 1 ? 1.75 : 1.2;
			} else {
				x -= tool.dir * (i - 2) * 0.009;
				y -= 0.022 + Math.sin(p * 32 + i) * 0.016;
			}
			a = (i < 3 ? 0.9 : 0.45) * toolEnvelope;
		} else if (kind === "weave") {
			x -= tool.dir * i * 0.01;
			y -= 0.004;
			r = i === 0 ? 2 : 1.1;
			a = (0.95 - i * 0.1) * toolEnvelope;
		}
		dots.push({ id: `t${i}`, x, y, a, r });
	}
	return dots;
}
export function planningFieldAt(seconds: number): PlanningField {
	let time =
			((((Number.isFinite(seconds) ? seconds : 0) * PLANNING_SPEED) % 18) +
				18) %
			18,
		index = 0;
	while (index < PHASES.length - 1 && time >= PHASES[index].hold + TRANSITION) {
		time -= PHASES[index].hold + TRANSITION;
		index++;
	}
	const phase = PHASES[index],
		next = PHASES[(index + 1) % PHASES.length];
	if (time <= phase.hold)
		return { index, dots: pose(phase.kind, time / phase.hold) };
	const blend = ease((time - phase.hold) / TRANSITION),
		from = pose(phase.kind, 1),
		to = pose(next.kind, 0);
	return {
		index,
		dots: from.map((d, i) => ({
			id: d.id,
			x: mix(d.x, to[i].x, blend),
			y: mix(d.y, to[i].y, blend),
			a: mix(d.a, to[i].a, blend),
			r: mix(d.r, to[i].r, blend),
		})),
	};
}

/** Clock-only state: the containing card owns the sole timer and image rows. */
export class PlanningMotion {
	private started: number | undefined;
	private elapsed = 0;
	private exitAt: number | undefined;
	private running = false;
	private paused = false;
	private cacheKey = "";
	private cache: readonly string[] = [];

	start(now: number): void {
		if (this.running) return;
		this.running = true;
		this.elapsed = 0;
		this.started = this.paused ? undefined : now;
		this.exitAt = undefined;
	}
	private elapsedAt(now: number): number {
		return (
			this.elapsed +
			(this.started === undefined ? 0 : Math.max(0, now - this.started))
		);
	}
	complete(now: number, reduced: boolean): void {
		if (!this.running) return;
		this.elapsed = this.elapsedAt(now);
		this.started = undefined;
		this.running = false;
		this.exitAt = reduced || this.paused ? undefined : now;
	}
	stop(): void {
		this.running = false;
		this.started = undefined;
		this.exitAt = undefined;
		this.cache = [];
		this.cacheKey = "";
	}
	togglePause(now: number): void {
		this.elapsed = this.elapsedAt(now);
		this.paused = !this.paused;
		this.started = this.running && !this.paused ? now : undefined;
		if (this.paused) this.exitAt = undefined;
	}
	get isPaused(): boolean {
		return this.paused;
	}
	isAnimating(now: number, reduced: boolean): boolean {
		return (
			!reduced &&
			!this.paused &&
			(this.running ||
				(this.exitAt !== undefined && now - this.exitAt < PLANNING_HANDOFF_MS))
		);
	}
	isVisible(now: number): boolean {
		return (
			this.running ||
			(this.exitAt !== undefined && now - this.exitAt < PLANNING_HANDOFF_MS)
		);
	}

	render(
		now: number,
		widthPx: number,
		rowHeight: number,
		rows: number,
		ink: ActivityRGB,
		reduced: boolean,
	): readonly string[] {
		if (!this.isVisible(now)) return [];
		const elapsed = reduced ? 0 : this.elapsedAt(now),
			exit =
				this.exitAt === undefined
					? 0
					: clamp((now - this.exitAt) / PLANNING_HANDOFF_MS);
		const settle = 1 - (1 - exit) ** 3,
			opacity = 1 - settle;
		const key = JSON.stringify([
			Math.floor(elapsed / PLANNING_TICK_MS),
			Math.floor(exit * 10),
			widthPx,
			rowHeight,
			rows,
			ink,
			reduced,
		]);
		if (key === this.cacheKey) return this.cache;
		const height = rowHeight * rows;
		const dots: ActivityDot[] = planningFieldAt(elapsed / 1000).dots.map(
			(d) => ({
				x: widthPx * (0.055 + 0.89 * d.x),
				y:
					height * (0.22 + 0.56 * (0.5 + (d.y - 0.5) * (1 - 0.04 * settle))) +
					3 * settle,
				r: d.r * Math.max(0.85, Math.min(1.2, widthPx / 760)),
				a: d.a * opacity,
				z: 0,
				white: 0,
			}),
		);
		this.cache = Array.from({ length: rows }, (_, row) =>
			renderActivityPng(
				dots,
				{ x: 0, y: row * rowHeight, width: widthPx, height: rowHeight },
				ink,
				ink,
			).toString("base64"),
		);
		this.cacheKey = key;
		return this.cache;
	}
}
