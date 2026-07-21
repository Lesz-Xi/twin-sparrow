import { toLogicalHardwareCursorRow } from "@twin-sparrow/tui";
import { describe, expect, it } from "vitest";

describe("toLogicalHardwareCursorRow (tall force-clear invariant)", () => {
	it("leaves short frames unchanged (full write)", () => {
		expect(
			toLogicalHardwareCursorRow({
				outputLineCount: 20,
				height: 40,
				clear: true,
				physicalCursorRow: 19,
			}),
		).toBe(19);
	});

	it("maps physical end of viewport slice to logical end", () => {
		// 200-line transcript, 40-row terminal, clear writes bottom 40 lines.
		// Physical cursor at row 39 (end of write) → logical 199.
		expect(
			toLogicalHardwareCursorRow({
				outputLineCount: 200,
				height: 40,
				clear: true,
				physicalCursorRow: 39,
			}),
		).toBe(199);
	});

	it("maps physical mid-slice to correct logical index", () => {
		// logicalStart = 160; physical 10 → logical 170
		expect(
			toLogicalHardwareCursorRow({
				outputLineCount: 200,
				height: 40,
				clear: true,
				physicalCursorRow: 10,
			}),
		).toBe(170);
	});

	it("does not lift when clear is false", () => {
		expect(
			toLogicalHardwareCursorRow({
				outputLineCount: 200,
				height: 40,
				clear: false,
				physicalCursorRow: 39,
			}),
		).toBe(39);
	});

	it("keeps logical cursor within the visible slice (screen row non-negative)", () => {
		const height = 40;
		const outputLineCount = 200;
		const logical = toLogicalHardwareCursorRow({
			outputLineCount,
			height,
			clear: true,
			physicalCursorRow: height - 1,
		});
		const previousViewportTop = Math.max(
			0,
			Math.max(height, outputLineCount) - height,
		);
		const screenRow = logical - previousViewportTop;
		expect(screenRow).toBeGreaterThanOrEqual(0);
		expect(screenRow).toBeLessThan(height);
	});
});
