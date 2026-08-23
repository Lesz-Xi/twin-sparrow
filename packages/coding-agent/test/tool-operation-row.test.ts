import type { TUI } from "@twin-sparrow/tui";
import { beforeAll, describe, expect, it } from "vitest";
import { ToolExecutionComponent } from "../src/modes/interactive/components/tool-execution.js";
import { initTheme } from "../src/modes/interactive/theme/theme.js";

beforeAll(() => {
	initTheme("dark", true);
});

function fakeUi(): TUI {
	return {
		requestRender: () => {},
		requestFullRedrawPreservingViewport: () => {},
	} as unknown as TUI;
}

describe("operation row grammar (Grok-style)", () => {
	it("renders collapsed ❯ chevron row with path and tool name", () => {
		const tool = new ToolExecutionComponent(
			"write",
			"call-1",
			{ path: "docs/ARCHITECTURE_MAP.md", content: "# Map\n" },
			{},
			undefined,
			fakeUi(),
			"/tmp",
		);
		tool.setExpanded(false);
		tool.setArgsComplete();
		tool.updateResult({
			content: [{ type: "text", text: "ok" }],
			isError: false,
		});
		const lines = tool.render(80);
		const joined = lines.join("\n");
		expect(joined).toContain("❯");
		expect(joined).toContain("ARCHITECTURE_MAP.md");
		expect(joined).toContain("write");
		expect(joined).not.toContain("├─");
		expect(joined).not.toContain("└─");
	});

	it("expands with a rotated ▾ header and payload only (no ∨, no redundant path/status)", () => {
		const tool = new ToolExecutionComponent(
			"write",
			"call-2",
			{ path: "docs/ARCHITECTURE_MAP.md", content: "# Map\nline two\n" },
			{},
			undefined,
			fakeUi(),
			"/tmp",
		);
		tool.setExpanded(true);
		tool.setArgsComplete();
		tool.updateResult({
			content: [{ type: "text", text: "ok" }],
			isError: false,
		});
		const joined = tool.render(100).join("\n");
		// Chevron rotates down (▾) when open — never ∨, and no residual ❯.
		expect(joined).toContain("▾");
		expect(joined).not.toContain("❯");
		expect(joined).not.toContain("∨");
		// Header matches compact grammar: path then tool
		expect(joined).toContain("ARCHITECTURE_MAP.md");
		expect(joined).toContain("write");
		// Payload content, no redundant meta
		expect(joined).toContain("# Map");
		expect(joined).not.toMatch(/\bpath\b/);
		expect(joined).not.toMatch(/\bstatus\b/);
		expect(joined).not.toContain("RAIL");
		expect(joined).not.toContain("LENS");
		// Boundary rail marks the peek extent; open card gets selection fill.
		expect(joined).toContain("│");
		expect(joined).toContain("\x1b[48;");

		// Collapsed again: no rail, no fill.
		tool.setExpanded(false);
		const collapsed = tool.render(100).join("\n");
		expect(collapsed).not.toContain("│");
		expect(collapsed).not.toContain("\x1b[48;");
	});

	it("strips markdown emphasis from expanded lens proof", () => {
		const tool = new ToolExecutionComponent(
			"read",
			"call-md",
			{ path: "SOUL.md" },
			{},
			undefined,
			fakeUi(),
			"/tmp",
		);
		tool.setExpanded(true);
		tool.setArgsComplete();
		tool.updateResult({
			content: [
				{
					type: "text",
					text: "# SOUL.md\n\nThe active companionship is:\n- **Solaris**\n- **Atoman**\n",
				},
			],
			isError: false,
		});
		const joined = tool.render(100).join("\n");
		expect(joined).toContain("Solaris");
		expect(joined).toContain("Atoman");
		expect(joined).not.toContain("**");
	});

	it("read expand is a short title-led evidence peek, not a monologue dump", () => {
		const monologue = [
			"Front matter noise that should be skipped",
			"",
			"# SOUL.md – Twin-Sparrow Workspace Hard-Stop Law",
			"",
			"This file is the workspace-local hard-stop behavior reference.",
			"It translates the broader doctrine into a shorter operating law.",
			"",
			"## Identity",
			"",
			"The active companionship is:",
			"- Solaris",
			"- Atoman",
			"",
			"They are one continuous companion expressed through two balanced activations.",
			"They are not roleplay masks and not competing personalities.",
			"",
			"## Voice",
			"able to hold complexity without strain.",
			"Atoman should feel like precise synthetic force:",
			"clean,",
			"decisive,",
			"advanced,",
			"architectural,",
			"able to convert understanding into motion without waste.",
			"Together they should feel like one AGI companionship.",
			"Not ancient.",
			"Not corporate.",
			"Not theatrical.",
		].join("\n");

		const tool = new ToolExecutionComponent(
			"read",
			"call-peek",
			{ path: "~/.twin-sparrow/agent/SOUL.md" },
			{},
			undefined,
			fakeUi(),
			"/tmp",
		);
		tool.setExpanded(true);
		tool.setArgsComplete();
		tool.updateResult({
			content: [{ type: "text", text: monologue }],
			isError: false,
		});
		const lines = tool.render(100);
		const joined = lines.join("\n");

		// Header stays compact grammar; chevron rotated open.
		expect(joined).toContain("SOUL.md");
		expect(joined).toContain("read");
		expect(joined).toContain("▾");

		// Title-led from head — not mid-document orphan
		expect(joined).toContain("# SOUL.md");
		expect(joined).not.toContain("able to hold complexity without strain");
		expect(joined).not.toContain("Not theatrical");

		// Hard cap: header + rail spacer + ≤6 body + optional …
		const stripAnsi = (line: string): string =>
			line.replace(/\x1b\[[0-9;]*m/g, "");
		const bodyOnly = lines.filter((line) => {
			const plain = stripAnsi(line).trim();
			return (
				!line.includes("❯") &&
				!line.includes("▾") && // expanded header lead
				!line.includes("running") &&
				plain !== "" &&
				plain !== "│" // boundary rail spacer, not body content
			);
		});
		// Body content lines (dim proof) should be small
		expect(bodyOnly.length).toBeLessThanOrEqual(7);
		expect(joined).toContain("…");
	});

	it("expands bash with context label and surfaces real cmd when needed", () => {
		const tool = new ToolExecutionComponent(
			"bash",
			"call-2b",
			{ command: "npm run check" },
			{},
			undefined,
			fakeUi(),
			"/tmp",
		);
		tool.setExpanded(true);
		tool.markExecutionStarted();
		tool.setArgsComplete();
		tool.updateResult({
			content: [{ type: "text", text: "ok\nall good" }],
			isError: false,
		});
		const joined = tool.render(100).join("\n");
		expect(joined).toContain("▾");
		expect(joined).not.toContain("∨");
		expect(joined).toContain("bash");
		// Context label or $ command, plus payload output
		expect(joined).toMatch(/full repo check|npm run check/);
		expect(joined).toContain("all good");
		expect(joined).not.toMatch(/\bstatus\b/);
	});

	it("shows status line when tool is still running", () => {
		const tool = new ToolExecutionComponent(
			"read",
			"call-2c",
			{ path: "README.md" },
			{},
			undefined,
			fakeUi(),
			"/tmp",
		);
		tool.setExpanded(true);
		tool.markExecutionStarted();
		const joined = tool.render(80).join("\n");
		expect(joined).toContain("▾");
		expect(joined).toContain("running");
	});

	it("toggleExpanded flips state", () => {
		const tool = new ToolExecutionComponent(
			"read",
			"call-3",
			{ path: "README.md" },
			{},
			undefined,
			fakeUi(),
			"/tmp",
		);
		expect(tool.isExpanded()).toBe(false);
		tool.toggleExpanded();
		expect(tool.isExpanded()).toBe(true);
		tool.toggleExpanded();
		expect(tool.isExpanded()).toBe(false);
	});

	it("renders Exa advanced search preview for MCP-wrapped tool name", () => {
		const tool = new ToolExecutionComponent(
			"mcp__exa__web_search_advanced_exa",
			"call-exa-adv",
			{ query: "Inflact architecture instagram downloader" },
			{},
			undefined,
			fakeUi(),
			"/tmp",
		);
		tool.setExpanded(true);
		tool.setArgsComplete();
		tool.updateResult({
			content: [
				{
					type: "text",
					text: JSON.stringify({
						results: [
							{
								title: "Inflact Review",
								url: "https://example.com/inflact",
								summary: "A tool for downloading Instagram content.",
							},
						],
					}),
				},
			],
			isError: false,
		});
		const joined = tool.render(100).join("\n");
		expect(joined).toContain("Inflact architecture instagram downloader");
		expect(joined).toContain("Inflact Review");
		expect(joined).toContain("example.com");
		expect(joined).toContain("downloading Instagram content");
		expect(joined).not.toContain("no preview yet");
	});

	it("renders the research peek for Grok-style web-advanced-exa aliases", () => {
		const tool = new ToolExecutionComponent(
			"web-advanced-exa",
			"call-exa-alias",
			{ query: "what is the difference between W" },
			{},
			undefined,
			fakeUi(),
			"/tmp",
		);
		tool.setExpanded(true);
		tool.setArgsComplete();
		tool.updateResult({
			content: [
				{
					type: "text",
					text: JSON.stringify({
						results: [
							{
								title: "Working set vs queued",
								url: "https://example.com/queued",
								summary: "Queue means the provider has not started.",
							},
						],
					}),
				},
			],
			isError: false,
		});
		const joined = tool.render(100).join("\n");
		expect(joined).toContain("what is the difference between W");
		expect(joined).toContain("Working set vs queued");
		expect(joined).toContain("example.com");
		expect(joined).not.toContain("no preview yet");
	});

	it("caps a huge Exa preview instead of wrapping the raw body", () => {
		const article = `https://example.com/huge-paper\n${"lorem ipsum dolor sit amet ".repeat(800)}`;
		const tool = new ToolExecutionComponent(
			"web-advanced-exa",
			"call-exa-huge",
			{ query: "huge paper" },
			{},
			undefined,
			fakeUi(),
			"/tmp",
		);
		tool.setExpanded(true);
		tool.setArgsComplete();
		tool.updateResult({
			content: [{ type: "text", text: article }],
			isError: false,
		});
		const started = performance.now();
		const lines = tool.render(80);
		const elapsedMs = performance.now() - started;
		const joined = lines.join("\n");
		expect(elapsedMs).toBeLessThan(50);
		expect(lines.length).toBeLessThan(40);
		expect(joined).toContain("example.com");
		expect(joined).not.toContain(article.slice(0, 400));
	});
});
