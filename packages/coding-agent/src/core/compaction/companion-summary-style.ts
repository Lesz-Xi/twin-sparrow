import type { AgentMessage } from "@twin-sparrow/agent";
import {
	detectAssistantCompanion,
	isCompanionContinuationSignal,
} from "../companion/companion-routing.js";

export interface CompanionSummaryFrame {
	orientation: "solaris" | "atoman" | "blended";
	displayName: "Solaris" | "Atoman" | "Atoman & Solaris";
	rationale: string;
	doctrineLine: string;
	promptInstruction: string;
}

function extractMessageText(message: AgentMessage): string {
	switch (message.role) {
		case "user": {
			if (typeof message.content === "string") {
				return message.content;
			}
			return message.content
				.filter(
					(
						block,
					): block is Extract<
						(typeof message.content)[number],
						{ type: "text" }
					> => block.type === "text",
				)
				.map((block) => block.text)
				.join("\n");
		}
		case "custom": {
			if (typeof message.content === "string") {
				return message.content;
			}
			return message.content
				.filter(
					(
						block,
					): block is Extract<
						(typeof message.content)[number],
						{ type: "text" }
					> => block.type === "text",
				)
				.map((block) => block.text)
				.join("\n");
		}
		case "bashExecution":
			return message.command;
		case "branchSummary":
		case "compactionSummary":
			return message.summary;
		default:
			return "";
	}
}

function displayNameForOrientation(
	frame: CompanionSummaryFrame["orientation"],
): CompanionSummaryFrame["displayName"] {
	switch (frame) {
		case "solaris":
			return "Solaris";
		case "atoman":
			return "Atoman";
		default:
			return "Atoman & Solaris";
	}
}

export function inferCompanionSummaryFrame(
	messages: AgentMessage[],
): CompanionSummaryFrame {
	// Each turn was stamped with the companion that led it: the summary is
	// written through the one that led the latest summarized turn. Routing the
	// text again is only for histories from before turns were stamped.
	for (let index = messages.length - 1; index >= 0; index -= 1) {
		const message = messages[index];
		if (message.role === "assistant" && message.companion) {
			return createFrame(
				message.companion,
				"companion that led the latest summarized turn",
			);
		}
	}

	let sawContinuationOnlyTurn = false;
	for (let index = messages.length - 1; index >= 0; index -= 1) {
		const message = messages[index];
		if (message.role !== "user" && message.role !== "custom") {
			continue;
		}
		const text = extractMessageText(message).trim();
		if (!text) {
			continue;
		}
		if (isCompanionContinuationSignal(text)) {
			sawContinuationOnlyTurn = true;
			continue;
		}
		return createFrame(
			detectAssistantCompanion(text),
			sawContinuationOnlyTurn
				? "latest non-acknowledgment user-facing turn in the summarized history"
				: "latest user-facing turn in the summarized history",
		);
	}

	const aggregateText = messages
		.map(extractMessageText)
		.filter(Boolean)
		.join("\n")
		.trim();
	if (aggregateText && !sawContinuationOnlyTurn) {
		return createFrame(
			detectAssistantCompanion(aggregateText),
			"aggregate summarized history",
		);
	}

	return createFrame(
		"solaris",
		"default when the summarized history carries no routing signal (Solaris leads first)",
	);
}

function createFrame(
	orientation: CompanionSummaryFrame["orientation"],
	source: string,
): CompanionSummaryFrame {
	const displayName = displayNameForOrientation(orientation);
	const rationale =
		orientation === "blended"
			? `The summarized history carries both companion poles, so Atoman & Solaris remain jointly active from the ${source}.`
			: `The summarized history leans ${displayName}, so the continuity lens is written through ${displayName} based on the ${source}.`;
	const doctrineLine =
		"Reason/Explanation/Rationality: Solaris understands the shape, Atoman chooses the move, both make meaning clear and keep claims answerable to reality.";
	const promptInstruction =
		orientation === "solaris"
			? "Write the summary through Solaris: integrative, explanatory, sensemaking-forward, calm, precise, and aligned with reason/explanation/rationality."
			: orientation === "atoman"
				? "Write the summary through Atoman: decisive, execution-aware, concrete, momentum-preserving, and aligned with reason/explanation/rationality."
				: "Write the summary in a blended Solaris/Atoman frame: explanatory, balanced, concrete where needed, and aligned with reason/explanation/rationality.";

	return {
		orientation,
		displayName,
		rationale,
		doctrineLine,
		promptInstruction,
	};
}

export function prependCompanionFrame(
	summary: string,
	frame: CompanionSummaryFrame,
): string {
	return [
		"## Companion Frame",
		`Primary orientation: ${frame.displayName}`,
		`Rationale: ${frame.rationale}`,
		frame.doctrineLine,
		"",
		summary,
	].join("\n");
}
