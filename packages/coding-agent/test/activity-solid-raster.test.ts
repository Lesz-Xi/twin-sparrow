import { inflateSync } from "node:zlib";
import { type ActivityRect, renderActivityPng } from "@twin-sparrow/tui";
import { describe, expect, it } from "vitest";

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
