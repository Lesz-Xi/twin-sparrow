import type { AssistantMessage, UserMessage } from "@twin-sparrow/ai";
import { describe, expect, it } from "vitest";
import {
	assertValidCompactionResult,
	validateCompactionResult,
} from "../src/core/compaction/index.js";
import { serializeConversation } from "../src/core/compaction/utils.js";
import { SessionManager } from "../src/core/session-manager.js";

function userMessage(text: string, timestamp = Date.now()): UserMessage {
	return {
		role: "user",
		content: [{ type: "text", text }],
		timestamp,
	};
}

function assistantMessage(
	content: AssistantMessage["content"],
): AssistantMessage {
	return {
		role: "assistant",
		content,
		api: "test-api",
		provider: "test-provider",
		model: "test-model",
		usage: {
			input: 0,
			output: 0,
			cacheRead: 0,
			cacheWrite: 0,
			totalTokens: 0,
			cost: {
				input: 0,
				output: 0,
				cacheRead: 0,
				cacheWrite: 0,
				total: 0,
			},
		},
		stopReason: "stop",
		timestamp: 1,
	};
}

describe("compaction session context", () => {
	it("exposes one canonical compaction summary boundary from the persisted session entry", () => {
		const sessionManager = SessionManager.inMemory("/tmp/twin-sparrow-test");
		sessionManager.appendMessage(userMessage("summarized history", 1));
		const firstKeptEntryId = sessionManager.appendMessage(
			userMessage("kept recent turn", 2),
		);

		sessionManager.appendCompaction(
			"## Goal\nKeep the current task alive.",
			firstKeptEntryId,
			248_423,
			{ readFiles: [], modifiedFiles: [] },
		);

		const context = sessionManager.buildSessionContext();
		const compactionSummaries = context.messages.filter(
			(message) => message.role === "compactionSummary",
		);

		expect(compactionSummaries).toHaveLength(1);
		expect(compactionSummaries[0]).toMatchObject({
			role: "compactionSummary",
			summary: "## Goal\nKeep the current task alive.",
			tokensBefore: 248_423,
		});
		expect(context.messages.map((message) => message.role)).toEqual([
			"compactionSummary",
			"user",
		]);
	});

	it("does not serialize raw assistant thinking into compaction source text", () => {
		const serialized = serializeConversation([
			assistantMessage([
				{
					type: "thinking",
					thinking: "private scaffold that must not persist",
				},
				{ type: "text", text: "Visible decision." },
				{
					type: "toolCall",
					id: "tool-1",
					name: "read",
					arguments: { path: "src/file.ts" },
				},
			]),
		]);

		expect(serialized).toContain("[Assistant]: Visible decision.");
		expect(serialized).toContain(
			'[Assistant tool calls]: read(path="src/file.ts")',
		);
		expect(serialized).not.toContain("private scaffold that must not persist");
		expect(serialized).not.toContain("[Assistant thinking]");
	});

	it("rejects invalid compaction boundaries before persistence", () => {
		const sessionManager = SessionManager.inMemory("/tmp/twin-sparrow-test");
		const firstKeptEntryId = sessionManager.appendMessage(
			userMessage("kept recent turn", 1),
		);
		const branchEntries = sessionManager.getBranch();
		const settings = {
			enabled: true,
			reserveTokens: 50,
			keepRecentTokens: 100,
		};

		expect(
			validateCompactionResult(
				{
					summary: " ",
					firstKeptEntryId: "missing-entry",
					tokensBefore: -1,
				},
				branchEntries,
				settings,
			),
		).toEqual([
			"summary is required",
			"firstKeptEntryId does not exist in the current branch",
			"tokensBefore must be a finite non-negative number",
		]);

		expect(() =>
			assertValidCompactionResult(
				{
					summary: "## Goal\nContinue safely.",
					firstKeptEntryId,
					tokensBefore: 120,
				},
				branchEntries,
				settings,
			),
		).not.toThrow();
	});
});
