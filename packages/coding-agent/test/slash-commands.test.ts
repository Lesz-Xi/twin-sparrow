import { describe, expect, it } from "vitest";
import {
	BUILTIN_SLASH_COMMANDS,
	isShownInSlashPalette,
	PALETTE_HIDDEN_SLASH_COMMANDS,
} from "../src/core/slash-commands.js";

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

	it("registers design-engineer and expert-engineer commands for autocomplete", () => {
		const designCmd = BUILTIN_SLASH_COMMANDS.find(
			(candidate) => candidate.name === "design-engineer",
		);
		const expertCmd = BUILTIN_SLASH_COMMANDS.find(
			(candidate) => candidate.name === "expert-engineer",
		);

		expect(designCmd?.description).toContain("micro/material layout doctrine");
		expect(expertCmd?.description).toContain("multi-domain expert-engineer");
	});

	it("registers literature-arxiv for scientific research autocomplete", () => {
		const command = BUILTIN_SLASH_COMMANDS.find(
			(candidate) => candidate.name === "literature-arxiv",
		);

		expect(command?.description).toContain("arXiv");
		expect(command?.description).toContain("journal literature");
	});

	it("routes the two most-used skills without a route by short name", () => {
		const think = BUILTIN_SLASH_COMMANDS.find(
			(candidate) => candidate.name === "think-different",
		);
		const xi = BUILTIN_SLASH_COMMANDS.find(
			(candidate) => candidate.name === "xi-frontend-design-pro",
		);
		expect(think?.description).toContain("one testable decision");
		expect(xi?.description).toContain("ship checklist");
	});

	it("drops the archived science-database routes", () => {
		const names = BUILTIN_SLASH_COMMANDS.map((command) => command.name);
		for (const archived of [
			"literature-search-openalex",
			"string-database",
			"quickgo-database",
			"openfda-database",
			"uv",
		])
			expect(names).not.toContain(archived);
	});

	it("leads the palette with Chief's verbs, and hides the machinery without unregistering it", () => {
		const shown = BUILTIN_SLASH_COMMANDS.map((command) => command.name).filter(
			isShownInSlashPalette,
		);
		expect(shown.slice(0, 11)).toEqual([
			"new",
			"resume",
			"tree",
			"model",
			"compact",
			"name",
			"copy",
			"export",
			"session",
			"settings",
			"help",
		]);
		const registered = new Set(
			BUILTIN_SLASH_COMMANDS.flatMap((command) => [
				command.name,
				...(command.aliases ?? []),
			]),
		);
		for (const hidden of PALETTE_HIDDEN_SLASH_COMMANDS) {
			expect(isShownInSlashPalette(hidden)).toBe(false);
			expect(isShownInSlashPalette(`/${hidden.toUpperCase()}`)).toBe(false);
			// Still registered (so it runs when typed), except an extension's own.
			if (hidden !== "crucible") expect(registered.has(hidden)).toBe(true);
		}
		// Every machinery record sits after every shown verb in the registry.
		const names = BUILTIN_SLASH_COMMANDS.map((command) => command.name);
		const lastShown = Math.max(...shown.map((name) => names.indexOf(name)));
		const firstHidden = Math.min(
			...names
				.filter((name) => !isShownInSlashPalette(name))
				.map((name) => names.indexOf(name)),
		);
		expect(firstHidden).toBeGreaterThan(lastShown);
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

	it("registers kernel-shadow for Conversation Kernel ledger inspection", () => {
		const command = BUILTIN_SLASH_COMMANDS.find(
			(candidate) => candidate.name === "kernel-shadow",
		);

		expect(command?.description).toContain("Conversation Kernel");
		expect(command?.description).toContain("shadow ledger");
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
