import type { AgentMessage } from "@twin-sparrow/agent";
import type { GoalEvidence } from "./goal-types.js";

const DEFAULT_MAX_TOOL_SUMMARIES = 5;
const DEFAULT_MAX_TOOL_SUMMARY_CHARS = 360;

interface ToolResultMessage {
	readonly role: "toolResult";
	readonly toolCallId: string;
	readonly toolName: string;
	readonly content: unknown;
	readonly isError?: boolean;
	readonly timestamp?: number;
}

function isRecord(value: unknown): value is Readonly<Record<string, unknown>> {
	return typeof value === "object" && value !== null;
}

function isToolResultMessage(
	message: AgentMessage,
): message is AgentMessage & ToolResultMessage {
	return (
		message.role === "toolResult" &&
		"toolCallId" in message &&
		"toolName" in message &&
		typeof message.toolCallId === "string" &&
		typeof message.toolName === "string" &&
		"content" in message
	);
}

function extractTextContent(content: unknown): string {
	if (typeof content === "string") return content;
	if (!Array.isArray(content)) return "";
	return content
		.filter(
			(part): part is { readonly type: string; readonly text: string } =>
				isRecord(part) && part.type === "text" && typeof part.text === "string",
		)
		.map((part) => part.text)
		.join("\n")
		.trim();
}

function normalizeSummary(value: string, maxLength: number): string {
	const normalized = value.replace(/\s+/g, " ").trim();
	if (normalized.length <= maxLength) return normalized;
	return `${normalized.slice(0, maxLength - 3)}...`;
}

function summarizeUnknown(value: unknown, maxLength: number): string {
	if (value === undefined || value === null) return "";
	if (typeof value === "string") return normalizeSummary(value, maxLength);
	try {
		return normalizeSummary(JSON.stringify(value), maxLength);
	} catch {
		return "[unserializable tool output]";
	}
}

function summarizeToolResult(
	message: ToolResultMessage,
	maxLength: number,
): string {
	const text =
		extractTextContent(message.content) ||
		summarizeUnknown(message.content, maxLength);
	const status = message.isError === true ? "failed" : "completed";
	const output = text || "no output";
	return normalizeSummary(
		`\`${message.toolName}\` ${status}: ${output}`,
		maxLength,
	);
}

function latestToolResults(
	messages: readonly AgentMessage[],
	limit: number,
): readonly ToolResultMessage[] {
	const results: ToolResultMessage[] = [];
	for (let index = messages.length - 1; index >= 0; index -= 1) {
		const message = messages[index];
		if (!message || !isToolResultMessage(message)) continue;
		results.push(message);
		if (results.length >= limit) break;
	}
	return results.reverse();
}

export function summarizeGoalToolOutputs(
	messages: readonly AgentMessage[],
	options: { maxItems?: number; maxSummaryChars?: number } = {},
): readonly string[] {
	const maxItems = options.maxItems ?? DEFAULT_MAX_TOOL_SUMMARIES;
	const maxSummaryChars =
		options.maxSummaryChars ?? DEFAULT_MAX_TOOL_SUMMARY_CHARS;
	return latestToolResults(messages, maxItems).map((message) =>
		summarizeToolResult(message, maxSummaryChars),
	);
}

export function collectGoalEvidenceFromMessages(
	messages: readonly AgentMessage[],
	options: {
		now?: () => number;
		maxItems?: number;
		maxSummaryChars?: number;
	} = {},
): readonly GoalEvidence[] {
	const now = options.now ?? Date.now;
	const maxItems = options.maxItems ?? DEFAULT_MAX_TOOL_SUMMARIES;
	const maxSummaryChars =
		options.maxSummaryChars ?? DEFAULT_MAX_TOOL_SUMMARY_CHARS;
	return latestToolResults(messages, maxItems).map((message) => ({
		kind: "tool-output",
		summary: summarizeToolResult(message, maxSummaryChars),
		location: message.toolCallId,
		timestamp:
			typeof message.timestamp === "number" ? message.timestamp : now(),
	}));
}
