import type { ConversationKernelShadowSnapshot } from "@twin-sparrow/agent";

type JsonPrimitive = string | number | boolean | null;
type JsonValue =
	| JsonPrimitive
	| readonly JsonValue[]
	| { readonly [key: string]: JsonValue };

type JsonRecord = { readonly [key: string]: JsonValue };

export type ConversationKernelShadowDebugState =
	| {
			readonly status: "unavailable";
			readonly reason: string;
	  }
	| {
			readonly status: "available";
			readonly snapshot: ConversationKernelShadowSnapshot;
	  };

const isJsonValue = (value: unknown): value is JsonValue => {
	if (
		value === null ||
		typeof value === "string" ||
		typeof value === "number" ||
		typeof value === "boolean"
	) {
		return true;
	}
	if (Array.isArray(value)) {
		return value.every(isJsonValue);
	}
	if (typeof value !== "object") {
		return false;
	}
	return Object.values(value).every(isJsonValue);
};

const asJsonRecord = (value: unknown): JsonRecord => {
	if (typeof value !== "object" || value === null || Array.isArray(value)) {
		return {};
	}
	const entries = Object.entries(value).filter(
		(entry): entry is [string, JsonValue] => isJsonValue(entry[1]),
	);
	return Object.fromEntries(entries);
};

const compactJson = (value: unknown): string => JSON.stringify(value);

const truncate = (value: string, maxLength: number): string => {
	if (value.length <= maxLength) {
		return value;
	}
	return `${value.slice(0, Math.max(0, maxLength - 1))}…`;
};

const eventDetail = (properties: unknown): string => {
	const record = asJsonRecord(properties);
	if ("text" in record && typeof record.text === "string") {
		return truncate(JSON.stringify(record.text), 92);
	}
	if ("toolName" in record && typeof record.toolName === "string") {
		return record.toolName;
	}
	if ("toolCallId" in record && typeof record.toolCallId === "string") {
		return record.toolCallId;
	}
	if ("reason" in record && typeof record.reason === "string") {
		return truncate(record.reason, 92);
	}
	if ("status" in record && typeof record.status === "string") {
		return record.status;
	}
	return truncate(compactJson(record), 92);
};

export const formatConversationKernelShadowDebug = (
	state: ConversationKernelShadowDebugState,
): string => {
	if (state.status === "unavailable") {
		return [
			"Conversation Kernel Shadow Ledger",
			"status: unavailable",
			`reason: ${state.reason}`,
			"",
			"Run a normal prompt first; the shadow recorder observes completed agent runs passively.",
		].join("\n");
	}

	const { snapshot } = state;
	const session = snapshot.ended?.session ?? snapshot.created.session;
	const lines = [
		"Conversation Kernel Shadow Ledger",
		`session: ${session.id}`,
		`companion: ${session.companionId}`,
		`surface: ${session.surface}`,
		`status: ${session.status}`,
		`ghost-state: ${snapshot.ghostStateValid ? "valid" : "invalid"}`,
		`events: ${snapshot.events.length}`,
		"",
		"seq  event                    turn  inference                  detail",
	];

	for (const event of snapshot.events) {
		const turn = event.turnIdx === undefined ? "-" : String(event.turnIdx);
		const inference = event.inferenceId === undefined ? "-" : event.inferenceId;
		lines.push(
			[
				String(event.seq).padStart(3, " "),
				event.eventType.padEnd(24, " "),
				turn.padStart(4, " "),
				String(inference).padEnd(26, " "),
				eventDetail(event.properties),
			].join("  "),
		);
	}

	if (!snapshot.ghostStateValid) {
		lines.push("", "ghost-state issues:");
		for (const issue of snapshot.ghostStateIssues) {
			lines.push(`- ${issue.code}: ${issue.message}`);
		}
	}

	return lines.join("\n");
};
