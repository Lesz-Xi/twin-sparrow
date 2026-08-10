import { describe, expect, it } from "vitest";
import {
	parseStreamingJson,
	StreamingJsonParser,
} from "../src/utils/json-parse.ts";

/** Parser with a controllable clock and a parse counter. */
function createTestParser(intervalMs = 80) {
	const state = { time: 1_000_000, parseCount: 0 };
	const parser = new StreamingJsonParser({
		intervalMs,
		now: () => state.time,
		parse: (text: string) => {
			state.parseCount++;
			return parseStreamingJson(text);
		},
	});
	return { parser, state };
}

describe("StreamingJsonParser", () => {
	it("parses immediately on the first append, then throttles", () => {
		const { parser, state } = createTestParser();

		parser.append('{"path":"src/');
		expect(state.parseCount).toBe(1);
		expect(parser.current).toEqual({ path: "src/" });

		// Rapid appends within the throttle window accumulate but do not re-parse
		state.time += 10;
		parser.append("index");
		parser.append(".ts");
		parser.append('"');
		expect(state.parseCount).toBe(1);
		// Current value stays at the last parsed (stale but coherent) value
		expect(parser.current).toEqual({ path: "src/" });

		// Once the window elapses, the next append re-parses
		state.time += 80;
		parser.append("");
		expect(state.parseCount).toBe(2);
		expect(parser.current).toEqual({ path: "src/index.ts" });
	});

	it("finalize always parses the complete accumulated string exactly once", () => {
		const { parser, state } = createTestParser();
		const json = JSON.stringify({ path: "a.ts", content: "const x = 1;\n" });

		// Stream the whole payload inside one throttle window: only the first
		// append parses, so `current` is stale when finalize is called.
		for (const chunk of json.match(/.{1,7}/g)!) {
			parser.append(chunk);
		}
		const countBefore = state.parseCount;
		expect(countBefore).toBeLessThan(json.length / 7);

		const result = parser.finalize();
		expect(state.parseCount).toBe(countBefore + 1);
		expect(result).toEqual(JSON.parse(json));
		expect(parser.current).toEqual(JSON.parse(json));
	});

	it("finalize matches JSON.parse for a realistic tool-call payload", () => {
		const payload = {
			file_path: "src/core/tools/edit-diff.ts",
			edits: [
				{
					oldText: 'const a = "old";\n// comment with "quotes" and \n newlines',
					newText: 'const a = "new";\n'.repeat(200),
				},
				{ oldText: "b".repeat(5000), newText: "c".repeat(5000) },
			],
			nested: { list: [1, 2, { deep: true }], flag: null },
		};
		const json = JSON.stringify(payload);

		const { parser, state } = createTestParser();
		// Uneven chunk sizes, occasionally jumping past the throttle window
		let i = 0;
		let chunk = 1;
		while (i < json.length) {
			const size = ((chunk * 37) % 113) + 1;
			parser.append(json.slice(i, i + size));
			i += size;
			chunk++;
			if (chunk % 5 === 0) state.time += 80;
		}

		expect(parser.finalize()).toEqual(JSON.parse(json));
	});

	it("finalizes correctly when the JSON never parses mid-stream", () => {
		// A parse function that only yields a value for complete JSON
		const payload = { a: [1, 2, 3], b: { c: "x".repeat(1000) } };
		const json = JSON.stringify(payload);
		let time = 0;
		const parser = new StreamingJsonParser({
			intervalMs: 80,
			now: () => time,
			parse: (text: string) => {
				try {
					return JSON.parse(text);
				} catch {
					return {};
				}
			},
		});

		const chunks = json.match(/.{1,5}/g)!;
		// Hold back the final chunk so every appended prefix is incomplete
		for (const chunk of chunks.slice(0, -1)) {
			parser.append(chunk);
			time += 100; // force a parse attempt on every append
		}
		// Every mid-stream prefix is incomplete, so nothing ever parsed
		expect(parser.current).toEqual({});
		parser.append(chunks[chunks.length - 1]);
		expect(parser.finalize()).toEqual(payload);
	});

	it("finalize accepts a definitive full string replacing the buffer", () => {
		const { parser } = createTestParser();
		parser.append('{"a":');
		const result = parser.finalize('{"a":1}');
		expect(result).toEqual({ a: 1 });
		expect(parser.current).toEqual({ a: 1 });
	});

	it("returns an empty object before anything parseable arrives", () => {
		const { parser } = createTestParser();
		expect(parser.current).toEqual({});
		parser.append("");
		expect(parser.current).toEqual({});
	});
});
