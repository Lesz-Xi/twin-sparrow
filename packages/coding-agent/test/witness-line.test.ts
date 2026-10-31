import { fauxAssistantMessage, fauxText } from "@twin-sparrow/ai";
import stripAnsi from "strip-ansi";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import {
	extractWitnessLine,
	unwrapWitnessTags,
} from "../src/core/witness-line.js";
import { AssistantMessageComponent } from "../src/modes/interactive/components/assistant-message.js";
import { initTheme, theme } from "../src/modes/interactive/theme/theme.js";

beforeAll(() => {
	initTheme("dark", true);
});

afterEach(() => {
	vi.unstubAllEnvs();
});

const REPLY =
	"Shipped the fix.\n\n<witness>The migration has no down step.</witness>";

/** The rendered rows of a reply led by `companion`. */
function rows(
	text: string,
	companion: "solaris" | "atoman" | "blended" = "atoman",
): string[] {
	const message = { ...fauxAssistantMessage(fauxText(text)), companion };
	return new AssistantMessageComponent(message).render(80);
}

describe("the witness line", () => {
	it("peels the last complete witness tag off a reply", () => {
		expect(extractWitnessLine(REPLY)).toEqual({
			remainder: "Shipped the fix.\n\n",
			witness: "The migration has no down step.",
		});
		expect(
			extractWitnessLine(
				"A\n<witness>first</witness>\nB\n<witness>  the\n last  </witness>",
			),
		).toEqual({ remainder: "A\n\nB\n", witness: "the last" });
		expect(extractWitnessLine("No check to report.")).toEqual({
			remainder: "No check to report.",
		});
	});

	it("holds back a tag still streaming in, rather than showing it", () => {
		expect(extractWitnessLine("Shipped.\n<witness>The migra")).toEqual({
			remainder: "Shipped.\n",
		});
		expect(extractWitnessLine("Shipped.\n<witn")).toEqual({
			remainder: "Shipped.\n",
		});
	});

	it("shows it as one dim line under the reply, marked with the witness's ring", () => {
		const plain = rows(REPLY).map((row) => stripAnsi(row).trimEnd());
		const line = plain.findIndex((row) => row.includes("migration"));
		expect(plain[line]?.trim()).toBe("◌ The migration has no down step.");
		expect(plain.join("\n")).not.toContain("<witness>");
		// Under the prose, a breath apart.
		const prose = plain.findIndex((row) => row.includes("Shipped the fix."));
		expect(line).toBe(prose + 2);
		expect(rows(REPLY).find((row) => row.includes("migration"))).toContain(
			theme.fg("dim", "◌ The migration has no down step."),
		);
		// Solaris led, so Atoman witnessed.
		expect(
			rows(REPLY, "solaris")
				.map((row) => stripAnsi(row).trim())
				.find((row) => row.includes("migration")),
		).toBe("◉ The migration has no down step.");
	});

	it("is plain text everywhere else: the tag unwrapped to its sentence", () => {
		expect(unwrapWitnessTags(REPLY)).toBe(
			"Shipped the fix.\n\nThe migration has no down step.",
		);
	});

	it("can be hidden, and the tag still never shows", () => {
		vi.stubEnv("TWIN_TUI_SHOW_WITNESS_LINE", "0");
		const plain = stripAnsi(rows(REPLY).join("\n"));
		expect(plain).toContain("Shipped the fix.");
		expect(plain).not.toContain("migration");
		expect(plain).not.toContain("<witness>");
	});
});
