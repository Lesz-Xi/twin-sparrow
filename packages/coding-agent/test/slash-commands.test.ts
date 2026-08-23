import { describe, expect, it } from "vitest";
import { BUILTIN_SLASH_COMMANDS } from "../src/core/slash-commands.js";

describe("built-in slash commands", () => {
	it("registers the learned-skill session command for autocomplete", () => {
		const command = BUILTIN_SLASH_COMMANDS.find(
			(candidate) => candidate.name === "learn-skill-from-session",
		);

		expect(command).toBeDefined();
		expect(command?.aliases).toContain("learn-skill");
	});

	it("registers clone-site for autocomplete", () => {
		const command = BUILTIN_SLASH_COMMANDS.find(
			(candidate) => candidate.name === "clone-site",
		);

		expect(command?.description).toContain("external clone-site workflow");
	});

	it("registers Twin Sparrow plugin, media, and journal commands for autocomplete", () => {
		const appsCommand = BUILTIN_SLASH_COMMANDS.find(
			(candidate) => candidate.name === "apps",
		);
		const computerUseCommand = BUILTIN_SLASH_COMMANDS.find(
			(candidate) => candidate.name === "computer-use",
		);
		const recordBrowserGifCommand = BUILTIN_SLASH_COMMANDS.find(
			(candidate) => candidate.name === "record-browser-gif",
		);
		const updateJournalCommand = BUILTIN_SLASH_COMMANDS.find(
			(candidate) => candidate.name === "update-journal",
		);

		expect(appsCommand?.description).toContain("Codex app connectors");
		expect(computerUseCommand?.description).toContain("Computer Use");
		expect(recordBrowserGifCommand?.description).toContain("local GIF");
		expect(updateJournalCommand?.description).toContain("journal continuity");
	});

	it("registers apple-design for Ana/iOS surface autocomplete", () => {
		const command = BUILTIN_SLASH_COMMANDS.find(
			(candidate) => candidate.name === "apple-design",
		);

		expect(command?.description).toContain("Twin-Sparrow taste");
		expect(command?.description).toContain("SwiftUI expertise");
	});

	it("registers literature-arxiv for scientific research autocomplete", () => {
		const command = BUILTIN_SLASH_COMMANDS.find(
			(candidate) => candidate.name === "literature-arxiv",
		);

		expect(command?.description).toContain("arXiv");
		expect(command?.description).toContain("journal literature");
	});

	it("registers focus-mode for transcript density control", () => {
		const command = BUILTIN_SLASH_COMMANDS.find(
			(candidate) => candidate.name === "focus-mode",
		);

		expect(command?.description).toContain("craft");
		expect(command?.description).toContain("reading");
		expect(command?.description).toContain("curious");
	});

	it("documents the Creative Loop authority sequence in autocomplete descriptions", () => {
		const commands = new Map(
			BUILTIN_SLASH_COMMANDS.map((command) => [
				command.name,
				command.description,
			]),
		);

		expect(commands.get("creative-loop")).toContain("step 1");
		expect(commands.get("creative-loop-approval")).toContain("step 2");
		expect(commands.get("creative-loop-write")).toContain("step 3");
		expect(commands.get("creative-loop-write")).toContain("approved candidate");
	});

	it("registers verification-result for Operation Dock persistence", () => {
		const command = BUILTIN_SLASH_COMMANDS.find(
			(candidate) => candidate.name === "verification-result",
		);

		expect(command?.description).toContain("Verification Strip");
	});

	it("registers explicit Context Bundle mutation commands", () => {
		const commands = new Map(
			BUILTIN_SLASH_COMMANDS.map((command) => [
				command.name,
				command.description,
			]),
		);

		expect(commands.get("context-admit")).toContain("Context Bundle");
		expect(commands.get("context-remove")).toContain("Context Bundle");
		expect(commands.get("context-reject")).toContain("rejected");
		expect(commands.get("context-use")).toContain("Bundle revision");
	});
});
