import stripAnsi from "strip-ansi";
import { describe, expect, it } from "vitest";
import { StartupBannerComponent } from "../src/modes/interactive/interactive-mode.js";
import { initTheme } from "../src/modes/interactive/theme/theme.js";

describe("startup banner", () => {
	it("renders the functional startup card without mascot or image payloads", () => {
		initTheme("light");
		const lines = new StartupBannerComponent(
			"/tmp/Twin-Sparrow",
			"test-model",
		).render(160);
		const rawOutput = lines.join("\n");
		const output = stripAnsi(rawOutput);

		expect(output).toContain("GET STARTED");
		expect(output).toContain("SESSION");
		expect(output).toContain("test-model");
		expect(rawOutput).not.toContain("\u001b]1337;File=");
		expect(rawOutput).not.toContain("\u001b_G");
		expect(output).not.toContain("[Image:");
	});
});
