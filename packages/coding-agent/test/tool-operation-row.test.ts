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

describe("readable operation row grammar", () => {
	it.each([
		["git status --short", "execute"],
		["git diff", "execute"],
		["node_modules/.bin/tsgo --noEmit", "verify"],
		["tsc --noEmit", "verify"],
	])("uses shared classification for %s", (command, section) => {
		const tool = new ToolExecutionComponent(
			"bash",
			"section",
			{ command },
			{},
			undefined,
			fakeUi(),
			"/tmp",
		);
		expect(tool.getTraceSection()).toBe(section);
	});

	it("renders a collapsed action-first row with a lightweight disclosure", () => {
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
		expect(joined).toContain("▸");
		expect(joined).toContain("ARCHITECTURE_MAP.md");
		expect(joined).toContain("Write");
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
		expect(joined).toContain("Write");
		// Payload content, no redundant meta
		expect(joined).toContain("# Map");
		expect(joined).not.toMatch(/\bpath\b/);
		expect(joined).not.toMatch(/\bstatus\b/);
		expect(joined).not.toContain("RAIL");
		expect(joined).not.toContain("LENS");
		// The boundary rail associates the evidence; expansion is not selection.
		expect(joined).toContain("│");
		expect(joined).not.toContain("\x1b[48;");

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

	it("read expansion preserves source order and offers more than a six-line peek", () => {
		const tool = new ToolExecutionComponent(
			"read",
			"call-peek",
			{ path: "document.txt" },
			{},
			undefined,
			fakeUi(),
			"/tmp",
		);
		tool.setArgsComplete();
		tool.updateResult({
			content: [
				{
					type: "text",
					text: Array.from({ length: 60 }, (_, i) => `Source line ${i}`).join(
						"\n",
					),
				},
			],
			isError: false,
		});
		tool.setExpanded(true);
		const joined = tool.render(100).join("\n");
		expect(joined).toContain("Source line 0");
		expect(joined).toContain("Source line 20");
		expect(joined).not.toContain("Source line 59");
		expect(joined).toContain("Show more");
		expect(joined).toContain("Full captured output");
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
		expect(joined).toContain("Bash");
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
		expect(joined).toContain("Running");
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

	it("renders Firecrawl Search as inspect with bounded source evidence", () => {
		const tool = new ToolExecutionComponent(
			"mcp__firecrawl__firecrawl_search",
			"call-firecrawl",
			{ query: "causal architecture", limit: 3, sources: ["web"] },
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
						data: {
							web: [
								{
									title: "Causal source",
									url: "https://example.com/causal",
									description: "A source page",
								},
							],
						},
					}),
				},
			],
			isError: false,
		});
		const item = tool.getOperationDockItem();
		expect(item?.section).toBe("inspect");
		expect(item?.summary).toBe("causal architecture");
		expect(item?.lensPayload?.kind).toBe("researchSearch");
		expect(item?.lensPayload?.lines.join("\n")).toContain("Causal source");
		expect(item?.lensPayload?.lines.join("\n")).toContain("example.com");
		expect(item?.lensPayload?.lines.join("\n")).toContain("3 results");
		expect(item?.lensPayload?.lines.join("\n")).toContain("web");
		expect(tool.render(100).join("\n")).not.toContain("no preview yet");
	});

	it("keeps a Firecrawl Scrape URL visible as an inspect operation", () => {
		const tool = new ToolExecutionComponent(
			"mcp__firecrawl__firecrawl_scrape",
			"call-firecrawl-scrape",
			{ url: "https://example.com/source" },
			{},
			undefined,
			fakeUi(),
			"/tmp",
		);
		tool.setArgsComplete();
		tool.updateResult({
			content: [{ type: "text", text: "# Source page\nActual content" }],
			isError: false,
		});
		const item = tool.getOperationDockItem();
		expect(item?.section).toBe("inspect");
		expect(item?.summary).toBe("https://example.com/source");
		expect(tool.render(100).join("\n")).toContain("example.com/source");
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
