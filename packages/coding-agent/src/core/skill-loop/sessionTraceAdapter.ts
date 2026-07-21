import type { AgentMessage } from "@twin-sparrow/agent";
import type { SessionEntry } from "../session-manager.js";
import type { TaskExecutionTrace, ToolCallTrace } from "./types.js";

export interface SessionTaskTraceOptions {
	readonly taskId?: string;
	readonly startEntryId?: string;
}

interface ToolCallBlock {
	readonly type: "toolCall";
	readonly id: string;
	readonly name: string;
	readonly arguments?: unknown;
}

interface ToolResultMessage {
	readonly role: "toolResult";
	readonly toolCallId: string;
	readonly toolName: string;
	readonly content: unknown;
	readonly isError?: boolean;
	readonly timestamp?: number;
}

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === "object" && value !== null;
}

function isToolCallBlock(value: unknown): value is ToolCallBlock {
	return (
		isRecord(value) &&
		value.type === "toolCall" &&
		typeof value.id === "string" &&
		typeof value.name === "string"
	);
}

function isToolResultMessage(
	message: AgentMessage,
): message is AgentMessage & ToolResultMessage {
	return (
		message.role === "toolResult" &&
		"toolCallId" in message &&
		"toolName" in message &&
		typeof message.toolCallId === "string" &&
		typeof message.toolName === "string"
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

function summarizeUnknown(value: unknown, maxLength = 240): string | undefined {
	if (value === undefined) return undefined;
	const text = typeof value === "string" ? value : JSON.stringify(value);
	const normalized = text.replace(/\s+/g, " ").trim();
	if (!normalized) return undefined;
	return normalized.length <= maxLength
		? normalized
		: `${normalized.slice(0, maxLength - 3)}...`;
}

function messageText(message: AgentMessage): string {
	return "content" in message ? extractTextContent(message.content) : "";
}

function timestampFromEntry(entry: SessionEntry): string {
	return entry.timestamp;
}

function timestampFromToolResult(
	message: ToolResultMessage,
	fallback: string,
): string {
	return typeof message.timestamp === "number"
		? new Date(message.timestamp).toISOString()
		: fallback;
}

function findStartIndex(
	entries: readonly SessionEntry[],
	options: SessionTaskTraceOptions,
): number {
	if (options.startEntryId) {
		return entries.findIndex((entry) => entry.id === options.startEntryId);
	}

	for (let index = entries.length - 1; index >= 0; index -= 1) {
		const entry = entries[index];
		if (entry?.type === "message" && entry.message.role === "user") {
			return index;
		}
	}

	return -1;
}

function extractAssistantToolCalls(
	message: AgentMessage,
	fallbackTimestamp: string,
): readonly ToolCallTrace[] {
	if (
		message.role !== "assistant" ||
		!("content" in message) ||
		!Array.isArray(message.content)
	) {
		return [];
	}

	const toolCalls: ToolCallTrace[] = [];
	for (const block of message.content) {
		if (!isToolCallBlock(block)) continue;
		toolCalls.push({
			id: block.id,
			name: block.name,
			inputSummary: summarizeUnknown(block.arguments),
			status: "partial",
			createdAt: fallbackTimestamp,
		});
	}
	return toolCalls;
}

function mergeToolResult(
	toolCalls: readonly ToolCallTrace[],
	message: ToolResultMessage,
	fallbackTimestamp: string,
): readonly ToolCallTrace[] {
	const index = toolCalls.findIndex(
		(toolCall) => toolCall.id === message.toolCallId,
	);
	const updated: ToolCallTrace = {
		id: message.toolCallId,
		name: message.toolName,
		outputSummary: summarizeUnknown(
			extractTextContent(message.content) || message.content,
		),
		status: message.isError === true ? "failed" : "success",
		createdAt: timestampFromToolResult(message, fallbackTimestamp),
	};

	if (index < 0) {
		return [...toolCalls, updated];
	}

	const existing = toolCalls[index];
	return [
		...toolCalls.slice(0, index),
		{
			...existing,
			outputSummary: updated.outputSummary,
			status: updated.status,
		},
		...toolCalls.slice(index + 1),
	];
}

function inferOutcome(
	segment: readonly SessionEntry[],
	toolCalls: readonly ToolCallTrace[],
): TaskExecutionTrace["outcome"] {
	const lastMessage = [...segment]
		.reverse()
		.find((entry) => entry.type === "message")?.message;
	if (lastMessage?.role === "assistant" && messageText(lastMessage).trim())
		return "completed";
	if (toolCalls.some((toolCall) => toolCall.status === "failed"))
		return "failed";
	return toolCalls.length > 0 ? "partial" : "completed";
}

export function createTaskExecutionTraceFromSessionEntries(
	entries: readonly SessionEntry[],
	options: SessionTaskTraceOptions = {},
): TaskExecutionTrace | undefined {
	const startIndex = findStartIndex(entries, options);
	if (startIndex < 0) return undefined;

	const segment = entries.slice(startIndex);
	const firstEntry = segment[0];
	if (
		!firstEntry ||
		firstEntry.type !== "message" ||
		firstEntry.message.role !== "user"
	) {
		return undefined;
	}

	let toolCalls: readonly ToolCallTrace[] = [];
	const userMessages = segment.filter(
		(entry) => entry.type === "message" && entry.message.role === "user",
	);

	for (const entry of segment) {
		if (entry.type !== "message") continue;
		const fallbackTimestamp = timestampFromEntry(entry);
		if (entry.message.role === "assistant") {
			toolCalls = [
				...toolCalls,
				...extractAssistantToolCalls(entry.message, fallbackTimestamp),
			];
		} else if (isToolResultMessage(entry.message)) {
			toolCalls = mergeToolResult(toolCalls, entry.message, fallbackTimestamp);
		}
	}

	const failedToolIndex = toolCalls.findIndex(
		(toolCall) => toolCall.status === "failed",
	);
	const recoveredFromError =
		failedToolIndex >= 0 &&
		toolCalls
			.slice(failedToolIndex + 1)
			.some((toolCall) => toolCall.status === "success");

	return {
		id: options.taskId ?? firstEntry.id,
		startedAt: timestampFromEntry(firstEntry),
		completedAt: segment.at(-1)?.timestamp,
		userGoal: messageText(firstEntry.message),
		outcome: inferOutcome(segment, toolCalls),
		toolCalls,
		recoveredFromError,
		userCorrectionCount: Math.max(0, userMessages.length - 1),
		notes: [],
	};
}
