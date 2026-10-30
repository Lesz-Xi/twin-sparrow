import { fauxAssistantMessage, fauxText } from "@twin-sparrow/ai";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { AssistantMessageComponent } from "../src/modes/interactive/components/assistant-message.js";
import { stripAnsiForHitTest } from "../src/modes/interactive/components/sgr-mouse.js";
import { initTheme } from "../src/modes/interactive/theme/theme.js";

beforeAll(() => {
	initTheme("dark", true);
});

afterEach(() => {
	vi.unstubAllEnvs();
});

/** The header row of a turn spoken by `companion`. */
function header(companion: "solaris" | "atoman", name: string): string {
	vi.stubEnv("TWIN_TUI_SHOW_COMPANION_LABELS", "1");
	const message = {
		...fauxAssistantMessage(fauxText("One companion, two activations.")),
		companion,
	};
	return (
		new AssistantMessageComponent(message)
			.render(100)
			.map(stripAnsiForHitTest)
			.find((line) => line.includes(name)) ?? ""
	);
}

describe("the companions' marks", () => {
	it.each([
		["solaris", "◌", "Solaris"],
		["atoman", "◉", "Atoman"],
	] as const)("marks %s's turns with its ring", (companion, mark, name) => {
		expect(header(companion, name).trim()).toBe(`${mark}  ${name}`);
	});

	it("sets both names in the same column, the rings in one family", () => {
		const solaris = header("solaris", "Solaris");
		const atoman = header("atoman", "Atoman");
		expect(atoman.indexOf("Atoman")).toBe(solaris.indexOf("Solaris"));
		expect(atoman).not.toContain("›");
	});
});
