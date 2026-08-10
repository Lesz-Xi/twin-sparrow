import { describe, expect, it } from "vitest";
import {
	applyEditsToNormalizedContent,
	generateDiffString,
	MAX_DIFF_LINES,
} from "../src/core/tools/edit-diff.js";

describe("applyEditsToNormalizedContent occurrence counting", () => {
	it("rejects text with multiple exact occurrences", () => {
		const content = "foo bar\nbaz\nfoo bar";
		expect(() =>
			applyEditsToNormalizedContent(
				content,
				[{ oldText: "foo bar", newText: "qux" }],
				"file.txt",
			),
		).toThrow(/Found 2 occurrences of the text in file\.txt/);
	});

	it("counts fuzzy-equivalent occurrences as duplicates", () => {
		// The smart-quoted line normalizes to the same text as the plain one,
		// so the oldText is not unique even though it exact-matches only once.
		const content = 'value = “unique”;\n\nvalue = "unique";';
		expect(() =>
			applyEditsToNormalizedContent(
				content,
				[{ oldText: 'value = "unique";', newText: 'value = "other";' }],
				"file.txt",
			),
		).toThrow(/Found 2 occurrences of the text in file\.txt/);
	});

	it("applies a unique exact edit unchanged", () => {
		const content = "hello world\nsecond line\n";
		const { baseContent, newContent } = applyEditsToNormalizedContent(
			content,
			[{ oldText: "world", newText: "there" }],
			"file.txt",
		);
		expect(baseContent).toBe(content);
		expect(newContent).toBe("hello there\nsecond line\n");
	});

	it("applies a unique fuzzy edit in normalized space", () => {
		const content = "say “hi” now\n";
		const { newContent } = applyEditsToNormalizedContent(
			content,
			[{ oldText: 'say "hi" now', newText: 'say "bye" now' }],
			"file.txt",
		);
		expect(newContent).toBe('say "bye" now\n');
	});
});

describe("generateDiffString large-file guard", () => {
	it("returns a compact summary instead of diffing huge files", () => {
		const oldContent = Array(MAX_DIFF_LINES + 1)
			.fill("old line")
			.join("\n");
		const newContent = Array(MAX_DIFF_LINES + 2)
			.fill("new line")
			.join("\n");

		const result = generateDiffString(oldContent, newContent);
		expect(result.firstChangedLine).toBeUndefined();
		expect(result.diff).toBe(
			`+${MAX_DIFF_LINES + 2} lines, -${MAX_DIFF_LINES + 1} lines (diff omitted for large file)`,
		);
	});

	it("still produces a real diff below the limit", () => {
		const oldContent = "line one\nline two\nline three\n";
		const newContent = "line one\nline 2\nline three\n";

		const result = generateDiffString(oldContent, newContent);
		expect(result.firstChangedLine).toBe(2);
		expect(result.diff).toContain("-2 line two");
		expect(result.diff).toContain("+2 line 2");
		expect(result.diff).not.toContain("diff omitted");
	});
});
