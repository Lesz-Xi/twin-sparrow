/*
  MIT License

  Copyright (c) 2026 Jakub Antalik

  Permission is hereby granted, free of charge, to any person obtaining a copy
  of this software and associated documentation files (the "Software"), to deal
  in the Software without restriction, including without limitation the rights
  to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
  copies of the Software, and to permit persons to whom the Software is
  furnished to do so, subject to the following conditions:

  The above copyright notice and this permission notice shall be included in all
  copies or substantial portions of the Software.

  THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
  IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
  FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
  AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
  LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
  OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
  SOFTWARE.

  Vanilla JavaScript adaptation of Thinking Orbs:
  https://github.com/Jakubantalik/thinking-orbs
  */

/** Shared transparent, supersampled dot rasterizer; no motif or timer policy. */
import { deflateSync } from "node:zlib";

export type ActivityRGB = readonly [number, number, number];
export type ActivityDot = Readonly<{
	x: number;
	y: number;
	r: number;
	z: number;
	white: number;
	a: number;
}>;
/** Solid pixel-art layer, painted after dots; coordinates use the same crop space. */
export type ActivityRect = Readonly<{
	x: number;
	y: number;
	width: number;
	height: number;
	color: ActivityRGB;
	a: number;
}>;
export type ActivityCrop = Readonly<{
	x: number;
	y: number;
	width: number;
	height: number;
}>;

const CRC_TABLE = Uint32Array.from({ length: 256 }, (_, index) => {
	let value = index;
	for (let i = 0; i < 8; i++)
		value = value & 1 ? 0xedb88320 ^ (value >>> 1) : value >>> 1;
	return value >>> 0;
});
function chunk(type: string, data: Buffer): Buffer {
	const name = Buffer.from(type, "ascii");
	let crc = 0xffffffff;
	for (const byte of Buffer.concat([name, data]))
		crc = (CRC_TABLE[(crc ^ byte) & 255] ?? 0) ^ (crc >>> 8);
	const result = Buffer.alloc(data.length + 12);
	result.writeUInt32BE(data.length, 0);
	name.copy(result, 4);
	data.copy(result, 8);
	result.writeUInt32BE((crc ^ 0xffffffff) >>> 0, result.length - 4);
	return result;
}

/** Small RGBA PNG; transparent background, authored theme endpoints, bounded 4x antialiasing. */
export function renderActivityPng(
	dots: readonly ActivityDot[],
	crop: ActivityCrop,
	muted: ActivityRGB,
	accent: ActivityRGB,
	rectangles: readonly ActivityRect[] = [],
): Buffer {
	const SCALE = 2;
	const WIDTH = crop.width * SCALE;
	const HEIGHT = crop.height * SCALE;
	for (const rgb of [muted, accent])
		if (rgb.some((v) => !Number.isInteger(v) || v < 0 || v > 255))
			throw new RangeError("Invalid activity RGB endpoint");
	const pixels = Buffer.alloc(WIDTH * HEIGHT * 4);
	for (const dot of dots) {
		const x = (dot.x - crop.x) * SCALE;
		const y = (dot.y - crop.y) * SCALE;
		const radius = Math.max(0.25, dot.r) * SCALE;
		const rgb = muted.map(
			(v, i) => v + ((accent[i] ?? v) - v) * (1 - dot.white),
		);
		for (
			let py = Math.max(0, Math.floor(y - radius));
			py < Math.min(HEIGHT, Math.ceil(y + radius));
			py++
		) {
			for (
				let px = Math.max(0, Math.floor(x - radius));
				px < Math.min(WIDTH, Math.ceil(x + radius));
				px++
			) {
				let covered = 0;
				for (let sy = 0; sy < 4; sy++)
					for (let sx = 0; sx < 4; sx++)
						if (
							(px + (sx + 0.5) / 4 - x) ** 2 + (py + (sy + 0.5) / 4 - y) ** 2 <=
							radius ** 2
						)
							covered++;
				if (!covered) continue;
				const offset = (py * WIDTH + px) * 4;
				const alpha = (dot.a * covered) / 16;
				const previous = (pixels[offset + 3] ?? 0) / 255;
				const combined = alpha + previous * (1 - alpha);
				for (let channel = 0; channel < 3; channel++)
					pixels[offset + channel] = Math.round(
						((rgb[channel] ?? 0) * alpha +
							(pixels[offset + channel] ?? 0) * previous * (1 - alpha)) /
							combined,
					);
				pixels[offset + 3] = Math.round(combined * 255);
			}
		}
	}
	for (const rect of rectangles) {
		if (
			![rect.x, rect.y, rect.width, rect.height, rect.a].every(
				Number.isFinite,
			) ||
			rect.width <= 0 ||
			rect.height <= 0 ||
			rect.a < 0 ||
			rect.a > 1 ||
			rect.color.some((v) => !Number.isInteger(v) || v < 0 || v > 255)
		)
			throw new RangeError("Invalid activity rectangle");
		if (rect.a === 0) continue;
		const left = Math.max(0, Math.round((rect.x - crop.x) * SCALE));
		const top = Math.max(0, Math.round((rect.y - crop.y) * SCALE));
		const right = Math.min(
			WIDTH,
			Math.round((rect.x + rect.width - crop.x) * SCALE),
		);
		const bottom = Math.min(
			HEIGHT,
			Math.round((rect.y + rect.height - crop.y) * SCALE),
		);
		for (let y = top; y < bottom; y++)
			for (let x = left; x < right; x++) {
				const offset = (y * WIDTH + x) * 4;
				const previous = (pixels[offset + 3] ?? 0) / 255;
				const combined = rect.a + previous * (1 - rect.a);
				for (let channel = 0; channel < 3; channel++)
					pixels[offset + channel] = Math.round(
						((rect.color[channel] ?? 0) * rect.a +
							(pixels[offset + channel] ?? 0) * previous * (1 - rect.a)) /
							combined,
					);
				pixels[offset + 3] = Math.round(combined * 255);
			}
	}
	const raw = Buffer.alloc(HEIGHT * (WIDTH * 4 + 1));
	for (let row = 0; row < HEIGHT; row++)
		pixels.copy(
			raw,
			row * (WIDTH * 4 + 1) + 1,
			row * WIDTH * 4,
			(row + 1) * WIDTH * 4,
		);
	const header = Buffer.alloc(13);
	header.writeUInt32BE(WIDTH, 0);
	header.writeUInt32BE(HEIGHT, 4);
	header[8] = 8;
	header[9] = 6;
	return Buffer.concat([
		Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
		chunk("IHDR", header),
		chunk("IDAT", deflateSync(raw, { level: 1 })),
		chunk("IEND", Buffer.alloc(0)),
	]);
}
