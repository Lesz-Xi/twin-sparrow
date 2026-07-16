import type { CommandFamilyName } from "../commands/command-family-metadata.js";
import type {
	ArtifactReviewLifecycle,
	ArtifactReviewSectionApproval,
	ArtifactReviewSectionSummary,
	ArtifactReviewSummary,
} from "./types.js";

export type AdmissionArtifactCommandName = Extract<
	CommandFamilyName,
	"decide" | "spec" | "handoff" | "clone-site"
>;

export interface CommandArtifactReviewInput {
	readonly commandName: AdmissionArtifactCommandName;
	readonly subject: string;
	readonly createdAt: number;
}

export interface ArtifactReviewSectionApprovalInput {
	readonly heading: string;
	readonly approvalState: ArtifactReviewSectionApproval;
	readonly note?: string;
}

function normalizeLine(text: string, maxLength = 180): string {
	const normalized = text.replace(/\s+/g, " ").trim();
	return normalized.length > maxLength
		? `${normalized.slice(0, maxLength - 3)}...`
		: normalized;
}

function artifactTypeForCommand(
	commandName: AdmissionArtifactCommandName,
): ArtifactReviewSummary["artifactType"] {
	switch (commandName) {
		case "spec":
			return "spec";
		case "clone-site":
			return "plan";
		case "decide":
		case "handoff":
			return "review";
	}
}

function formatLifecycleDetail(
	lifecycle: ArtifactReviewLifecycle,
	detail: string,
): string {
	return `${lifecycle}; ${detail}`;
}

function isCommandTagLine(line: string): boolean {
	return /^<\/?command\b/i.test(line);
}

function extractArtifactPreview(
	text: string | undefined,
	maxLength = 260,
): string | undefined {
	const lines = text
		?.split(/\r?\n/)
		.map((line) => line.trim())
		.filter((line) => line.length > 0 && !isCommandTagLine(line));
	if (!lines || lines.length === 0) {
		return undefined;
	}
	const preview = lines.slice(0, 3).join(" · ");
	return normalizeLine(preview, maxLength);
}

function extractArtifactSections(
	text: string | undefined,
): readonly ArtifactReviewSectionSummary[] | undefined {
	const lines = text?.split(/\r?\n/);
	if (!lines) {
		return undefined;
	}
	const sections: ArtifactReviewSectionSummary[] = [];
	let currentHeading: string | undefined;
	let currentLines: string[] = [];

	const flushSection = (): void => {
		if (!currentHeading) {
			return;
		}
		const preview = normalizeLine(currentLines.join(" "), 140);
		sections.push({
			heading: currentHeading,
			preview: preview || "no body text captured",
			approvalState: "required",
		});
	};

	for (const rawLine of lines) {
		const line = rawLine.trim();
		if (line.length === 0 || isCommandTagLine(line)) {
			continue;
		}
		const headingMatch = /^(#{1,6})\s+(.+)$/.exec(line);
		if (headingMatch) {
			flushSection();
			currentHeading = normalizeLine(headingMatch[2] ?? "Untitled", 64);
			currentLines = [];
			continue;
		}
		if (currentHeading) {
			currentLines.push(line);
		}
	}
	flushSection();

	return sections.length > 0 ? sections.slice(0, 4) : undefined;
}

function approvalDetailForCommand(
	commandName: AdmissionArtifactCommandName,
): string {
	switch (commandName) {
		case "spec":
			return "formal spec artifact; approval required before execution";
		case "clone-site":
			return "implementation plan artifact; approval required before external workflow execution";
		case "decide":
			return "decision artifact; approval required before treating the choice as execution permission";
		case "handoff":
			return "handoff artifact; review before using as continuation authority";
	}
}

export function createCommandArtifactReviewSummary(
	input: CommandArtifactReviewInput,
): ArtifactReviewSummary {
	const subject = normalizeLine(input.subject, 180);
	const detail = approvalDetailForCommand(input.commandName);
	return {
		id: `command-artifact:${input.commandName}:${input.createdAt}`,
		artifactType: artifactTypeForCommand(input.commandName),
		label: `/${input.commandName} ${subject}`,
		source: `command-family.${input.commandName}`,
		approvalState: "required",
		status: "requires_approval",
		lifecycle: "requested",
		actionGate: "locked",
		actionGateReason:
			"artifact requested; approval cannot unlock action until content is produced and approved",
		detail: formatLifecycleDetail("requested", detail),
	};
}

export function markCommandArtifactProduced(
	artifact: ArtifactReviewSummary,
	producedText?: string,
): ArtifactReviewSummary {
	const preview = extractArtifactPreview(producedText);
	const sections = extractArtifactSections(producedText);
	return {
		...artifact,
		approvalState: "required",
		status: "requires_approval",
		lifecycle: "produced",
		actionGate: "locked",
		actionGateReason: sections
			? "produced artifact has sections still requiring approval"
			: "produced artifact requires explicit approval before action",
		detail: formatLifecycleDetail(
			"produced",
			"artifact generated; awaiting approval before execution",
		),
		...(preview ? { preview } : {}),
		...(sections ? { sections } : {}),
	};
}

export function markCommandArtifactBlocked(
	artifact: ArtifactReviewSummary,
): ArtifactReviewSummary {
	return {
		...artifact,
		approvalState: "blocked",
		status: "blocked",
		lifecycle: "blocked",
		actionGate: "locked",
		actionGateReason:
			"artifact production failed before approval could be granted",
		detail: formatLifecycleDetail(
			"blocked",
			"assistant response failed before producing the artifact",
		),
	};
}

export function markArtifactReviewSectionApproval(
	artifact: ArtifactReviewSummary,
	input: ArtifactReviewSectionApprovalInput,
): ArtifactReviewSummary {
	if (!artifact.sections || artifact.sections.length === 0) {
		return artifact;
	}
	let matched = false;
	const sections = artifact.sections.map((section) => {
		if (section.heading.toLowerCase() !== input.heading.toLowerCase()) {
			return section;
		}
		matched = true;
		return {
			...section,
			approvalState: input.approvalState,
			...(input.note ? { note: normalizeLine(input.note, 140) } : {}),
		};
	});
	if (!matched) {
		return artifact;
	}
	const blocked = sections.some(
		(section) => section.approvalState === "blocked",
	);
	const needsRevision = sections.some(
		(section) => section.approvalState === "needs_revision",
	);
	const allApproved = sections.every(
		(section) => section.approvalState === "approved",
	);
	if (blocked) {
		return {
			...artifact,
			sections,
			approvalState: "blocked",
			status: "blocked",
			lifecycle: "blocked",
			actionGate: "locked",
			actionGateReason: "at least one artifact section is blocked",
		};
	}
	if (needsRevision) {
		return {
			...artifact,
			sections,
			approvalState: "required",
			status: "requires_approval",
			actionGate: "locked",
			actionGateReason: "at least one artifact section needs revision",
		};
	}
	if (allApproved) {
		return {
			...artifact,
			sections,
			approvalState: "approved",
			status: "admitted",
			lifecycle: "approved",
			actionGate: "unlocked",
			actionGateReason:
				"all artifact sections are approved for action; technical verification is separate",
		};
	}
	return {
		...artifact,
		sections,
		approvalState: "required",
		status: "requires_approval",
		actionGate: "locked",
		actionGateReason: "artifact section approval is incomplete",
	};
}

export function canArtifactUnlockAction(
	artifact: ArtifactReviewSummary,
): boolean {
	if (artifact.actionGate !== "unlocked") {
		return false;
	}
	if (artifact.approvalState !== "approved" || artifact.status !== "admitted") {
		return false;
	}
	return (
		artifact.sections?.every(
			(section) => section.approvalState === "approved",
		) ?? true
	);
}
