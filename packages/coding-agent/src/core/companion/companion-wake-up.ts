import {
	type CompanionContextPacket,
	type CompanionContextPacketOptions,
	createCompanionContextPacket,
	createCompanionContextPacketFromStore,
	formatCompanionContextPacket,
} from "./companion-context-packet.js";
import type { CompanionStore } from "./companion-store.js";
import type {
	AuthorizationRecord,
	CompanionRecord,
} from "./companion-types.js";

export interface CompanionWakeUpOptions extends CompanionContextPacketOptions {
	includeRetrievedMemories?: boolean;
}

export function buildCompanionWakeUpSection(
	packet: CompanionContextPacket,
	options: CompanionWakeUpOptions = {},
): string[] {
	return [
		"## Companion Continuity",
		...formatCompanionContextPacket(packet, {
			includeRetrievedMemories: options.includeRetrievedMemories,
		}),
	];
}

export function buildCompanionWakeUpSectionFromRecords(
	records: CompanionRecord[],
	authorizations: AuthorizationRecord[],
	options: CompanionWakeUpOptions = {},
): string[] {
	const packet = createCompanionContextPacket(records, authorizations, options);
	return buildCompanionWakeUpSection(packet, options);
}

export function buildCompanionWakeUpSectionFromStore(
	store: CompanionStore,
	options: CompanionWakeUpOptions = {},
): string[] {
	const packet = createCompanionContextPacketFromStore(store, options);
	return buildCompanionWakeUpSection(packet, options);
}
