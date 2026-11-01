import { readFileSync } from "node:fs";
import { inflateSync } from "node:zlib";
import { type ActivityRect, renderActivityPng } from "@twin-sparrow/tui";
import { describe, expect, it } from "vitest";
import {
	PLANNING_CYCLE_SECONDS,
	PLANNING_CYCLING_SIZE,
	PLANNING_SPARROW_GRID,
	PlanningMotion,
	planningCyclingDots,
	planningFieldAt,
} from "../src/modes/interactive/components/planning-field.js";

function decode(png: Buffer): { width: number; height: number; rows: Buffer } {
	const chunks: Buffer[] = [];
	for (let offset = 8; offset < png.length; ) {
		const length = png.readUInt32BE(offset),
			type = png.toString("ascii", offset + 4, offset + 8);
		if (type === "IDAT")
			chunks.push(png.subarray(offset + 8, offset + 8 + length));
		offset += length + 12;
	}
	return {
		width: png.readUInt32BE(16),
		height: png.readUInt32BE(20),
		rows: inflateSync(Buffer.concat(chunks)),
	};
}
function pixelsOfColor(png: Buffer, color: readonly number[]): number {
	const image = decode(png);
	let count = 0;
	for (let y = 0; y < image.height; y++) {
		const start = y * (image.width * 4 + 1);
		expect(image.rows[start]).toBe(0);
		for (let x = 0; x < image.width; x++) {
			const i = start + 1 + x * 4;
			if (color.every((channel, c) => image.rows[i + c] === channel)) count++;
		}
	}
	return count;
}

describe("Planning pixel layers and shared clock", () => {
	it("pins the approved reference art and keeps one bird apart from 282 material points", () => {
		const pinned: unknown = JSON.parse(
			readFileSync(
				new URL(
					"../../../docs/architecture/plan-mode-audit-2026-11-01-evidence/mascot-source-grid.json",
					import.meta.url,
				),
				"utf8",
			),
		);
		expect(pinned).toHaveProperty("grid", PLANNING_SPARROW_GRID);
		const field = planningFieldAt(8);
		expect(field.dots).toHaveLength(282);
		expect(field.dots.some((d) => d.id.startsWith("t"))).toBe(false);
		expect(PLANNING_CYCLING_SIZE).toBe(24);
		expect(PLANNING_CYCLE_SECONDS).toBeCloseTo(26 + 2 / 3);
	});
	it("renders exact opaque wing/beak pixels on both travel directions", () => {
		for (const row of [2, 3]) {
			const seconds = (3.6 + 7.5 * ((row + 0.395) / 6)) / 0.9;
			const motion = new PlanningMotion();
			motion.start(0);
			const strips = motion.render(
				seconds * 1000,
				900,
				18,
				13,
				[231, 228, 220],
				false,
			);
			const wing = strips.reduce(
				(n, png) =>
					n + pixelsOfColor(Buffer.from(png, "base64"), [139, 138, 131, 255]),
				0,
			);
			const beak = strips.reduce(
				(n, png) =>
					n + pixelsOfColor(Buffer.from(png, "base64"), [132, 144, 116, 255]),
				0,
			);
			expect(wing).toBe(
				PLANNING_SPARROW_GRID.join("").split("W").length * 16 - 16,
			);
			expect(beak).toBe(32);
		}
	});
	it("retains peak Indexing alpha on passed Tilling/Weaving material", () => {
		for (const seconds of [8, 23]) {
			const field = planningFieldAt(seconds);
			expect(field.dots.some((d) => d.a === 0.89)).toBe(true);
			expect(field.dots.some((d) => d.a < 0.3)).toBe(true);
		}
	});
	it("does not reuse a bright working frame for the first frozen exit or a new run", () => {
		const motion = new PlanningMotion();
		motion.start(0);
		const working = motion.render(0, 180, 18, 4, [231, 228, 220], false);
		motion.complete(0, false);
		const exiting = motion.render(0, 180, 18, 4, [231, 228, 220], false);
		expect(exiting).not.toEqual(working);
		motion.start(1000);
		expect(motion.render(1000, 180, 18, 4, [231, 228, 220], false)).toEqual(
			working,
		);
	});
	it("uses one clock for Cycling, inspection, manual pause, restart and completion", () => {
		const motion = new PlanningMotion();
		motion.start(0);
		const mark = (t: number, reduced = false) =>
			motion.renderCycling(t, 27, 18, [231, 228, 220], reduced);
		expect(mark(0)).not.toBe(mark(250));
		motion.setSuspended(true, 300);
		const held = mark(300);
		expect(mark(3000)).toBe(held);
		motion.togglePause(3100);
		motion.setSuspended(false, 3200);
		expect(mark(5000)).toBe(held);
		motion.togglePause(5100);
		expect(mark(5300)).not.toBe(held);
		expect(mark(5300, true)).toBe(mark(6000, true));
		motion.complete(6000, false);
		expect(mark(6000)).toBeUndefined();
		motion.start(7000);
		expect(mark(7000)).toBeDefined();
		motion.stop();
		expect(mark(9000)).toBeUndefined();
	});
	it("keeps a circular open arc with 23 points, bounded to one header row", () => {
		const a = planningCyclingDots(0, 27, 18),
			b = planningCyclingDots(3.6, 27, 18);
		expect(a).toHaveLength(23);
		for (const [i, d] of a.entries()) {
			expect(d.x).toBeCloseTo(b[i].x, 12);
			expect(d.y).toBeCloseTo(b[i].y, 12);
			expect(d.x - d.r).toBeGreaterThan(0);
			expect(d.x + d.r).toBeLessThan(27);
			expect(d.y - d.r).toBeGreaterThan(0);
			expect(d.y + d.r).toBeLessThan(18);
		}
	});
});

describe("Backwards-compatible solid raster primitive", () => {
	const ink = [231, 228, 220] as const,
		crop = { x: 0, y: 0, width: 8, height: 4 };
	it("has the same dot-only result with omitted or empty pixel layers", () => {
		const dots = [{ x: 2, y: 2, r: 1, a: 0.5, z: 0, white: 0 }];
		expect(renderActivityPng(dots, crop, ink, ink)).toEqual(
			renderActivityPng(dots, crop, ink, ink, []),
		);
	});
	it("paints a crisp 2x2 solid rectangle at 2x raster scale without antialiased circle edges", () => {
		const rect: ActivityRect = {
			x: 2,
			y: 1,
			width: 2,
			height: 2,
			color: [9, 8, 7],
			a: 1,
		};
		const png = renderActivityPng([], crop, ink, ink, [rect]);
		expect(pixelsOfColor(png, [9, 8, 7, 255])).toBe(16);
		expect(pixelsOfColor(png, [0, 0, 0, 0])).toBe(112);
		for (const bad of [
			{ ...rect, x: Number.NaN },
			{ ...rect, width: -1 },
			{ ...rect, a: 2 },
			{ ...rect, color: [300, 8, 7] as const },
		])
			expect(() => renderActivityPng([], crop, ink, ink, [bad])).toThrow(
				RangeError,
			);
	});
});
