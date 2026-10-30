import type { ConversationKernelShadowSnapshot } from "@twin-sparrow/agent";
import type { CustomEntry, SessionEntry } from "./session-manager.js";

export const CONVERSATION_KERNEL_SHADOW_LEDGER_CUSTOM_TYPE =
	"twin-sparrow.conversation-kernel-shadow-ledger.v1";

export type PersistedConversationKernelShadowLedger = {
	readonly version: 1;
	readonly recordedAt: string;
	readonly snapshot: ConversationKernelShadowSnapshot;
};

const isRecord = (value: unknown): value is Readonly<Record<string, unknown>> =>
	typeof value === "object" && value !== null && !Array.isArray(value);

const hasString = (
	record: Readonly<Record<string, unknown>>,
	key: string,
): boolean => typeof record[key] === "string";

const hasBoolean = (
	record: Readonly<Record<string, unknown>>,
	key: string,
): boolean => typeof record[key] === "boolean";

const isConversationEventLike = (value: unknown): boolean => {
	if (!isRecord(value)) {
		return false;
	}
	return (
		hasString(value, "sessionId") &&
		typeof value.seq === "number" &&
		hasString(value, "timestamp") &&
		hasString(value, "messageType") &&
		hasString(value, "eventType") &&
		isRecord(value.properties)
	);
};

const isGhostStateIssueLike = (value: unknown): boolean => {
	if (!isRecord(value)) {
		return false;
	}
	return hasString(value, "code") && hasString(value, "message");
};

const isSessionLike = (value: unknown): boolean => {
	if (!isRecord(value)) {
		return false;
	}
	return (
		hasString(value, "id") &&
		hasString(value, "companionId") &&
		hasString(value, "surface") &&
		hasString(value, "status") &&
		hasString(value, "createdAt") &&
		hasString(value, "sessionContext")
	);
};

const isProfileLike = (value: unknown): boolean => {
	if (!isRecord(value)) {
		return false;
	}
	return (
		hasString(value, "id") &&
		hasString(value, "displayName") &&
		hasString(value, "activation")
	);
};

export const isConversationKernelShadowSnapshot = (
	value: unknown,
): value is ConversationKernelShadowSnapshot => {
	if (!isRecord(value)) {
		return false;
	}
	if (!isRecord(value.created) || !isSessionLike(value.created.session)) {
		return false;
	}
	if (
		!isProfileLike(value.created.profile) ||
		!Array.isArray(value.created.events)
	) {
		return false;
	}
	if (
		!Array.isArray(value.events) ||
		!value.events.every(isConversationEventLike)
	) {
		return false;
	}
	if (!hasBoolean(value, "ghostStateValid")) {
		return false;
	}
	if (
		!Array.isArray(value.ghostStateIssues) ||
		!value.ghostStateIssues.every(isGhostStateIssueLike)
	) {
		return false;
	}
	if (value.ended !== undefined) {
		if (!isRecord(value.ended) || !isSessionLike(value.ended.session)) {
			return false;
		}
		if (!Array.isArray(value.ended.events)) {
			return false;
		}
	}
	return true;
};

const isPersistedConversationKernelShadowLedger = (
	value: unknown,
): value is PersistedConversationKernelShadowLedger => {
	if (!isRecord(value)) {
		return false;
	}
	return (
		value.version === 1 &&
		hasString(value, "recordedAt") &&
		isConversationKernelShadowSnapshot(value.snapshot)
	);
};

const isShadowLedgerEntry = (
	entry: SessionEntry,
): entry is CustomEntry<PersistedConversationKernelShadowLedger> & {
	data: PersistedConversationKernelShadowLedger;
} =>
	entry.type === "custom" &&
	entry.customType === CONVERSATION_KERNEL_SHADOW_LEDGER_CUSTOM_TYPE &&
	isPersistedConversationKernelShadowLedger(entry.data);

export const createPersistedConversationKernelShadowLedger = (
	snapshot: ConversationKernelShadowSnapshot,
	recordedAt: string = new Date().toISOString(),
): PersistedConversationKernelShadowLedger => ({
	version: 1,
	recordedAt,
	snapshot,
});

export const findLatestPersistedConversationKernelShadowSnapshot = (
	entries: readonly SessionEntry[],
): ConversationKernelShadowSnapshot | undefined => {
	for (let index = entries.length - 1; index >= 0; index -= 1) {
		const entry = entries[index];
		if (entry !== undefined && isShadowLedgerEntry(entry)) {
			return entry.data.snapshot;
		}
	}
	return undefined;
};
