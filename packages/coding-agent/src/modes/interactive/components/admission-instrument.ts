import {
	type Component,
	truncateToWidth,
	visibleWidth,
} from "@twin-sparrow/tui";
import type {
	AdmissionInstrumentState,
	AdmissionStatus,
	ArtifactReviewSummary,
	CreativeLoopSummary,
	EvidenceSlice,
	MemoryAtomSummary,
	OperationVerificationSummary,
	SubagentRunSummary,
} from "../../../core/admission/index.js";
import { theme } from "../theme/theme.js";

export interface AdmissionInstrumentOptions {
	readonly state: AdmissionInstrumentState;
}

type SurfaceRow = {
	readonly id: string;
	readonly label: string;
	readonly status: AdmissionStatus;
	readonly meta?: string;
	readonly detail?: string;
	readonly details?: readonly string[];
};

export class AdmissionInstrumentComponent implements Component {
	private static readonly MIN_WIDTH = 48;
	private static readonly MAX_WIDTH = 132;
	private state: AdmissionInstrumentState;

	constructor(options: AdmissionInstrumentOptions) {
		this.state = options.state;
	}

	setState(next: AdmissionInstrumentState): void {
		this.state = next;
	}

	render(width: number): string[] {
		const cardWidth = Math.min(
			Math.max(AdmissionInstrumentComponent.MIN_WIDTH, width),
			AdmissionInstrumentComponent.MAX_WIDTH,
		);
		const innerWidth = Math.max(30, cardWidth - 2);
		const lines = [
			this.border(
				innerWidth,
				"┌",
				"─",
				"┐",
				"Context Sidebar · Admission Instrument",
			),
			this.renderTaskArc(innerWidth),
			this.divider(innerWidth),
			...this.renderSection(
				"Context Shelf",
				this.contextRows(),
				innerWidth,
				"No admitted evidence.",
			),
			this.divider(innerWidth),
			...this.renderSection(
				"Memory Ledger",
				this.memoryRows(),
				innerWidth,
				"No durable influences.",
			),
			this.divider(innerWidth),
			...this.renderSection(
				"Delegation Dock",
				this.delegationRows(),
				innerWidth,
				"No active bounded runs.",
			),
			this.divider(innerWidth),
			...this.renderSection(
				"Artifact Review",
				this.artifactRows(),
				innerWidth,
				"No reviewable artifacts.",
			),
			this.divider(innerWidth),
			...this.renderSection(
				"Creative Loop",
				this.creativeRows(),
				innerWidth,
				"No active taste candidates.",
			),
			this.divider(innerWidth),
			...this.renderSection(
				"Verification Strip",
				this.operationRows(),
				innerWidth,
				"No verification gates.",
			),
			this.border(innerWidth, "└", "─", "┘"),
		];
		return lines;
	}

	invalidate(): void {
		// Stateless render against the provided admission snapshot.
	}

	private renderTaskArc(width: number): string {
		const taskArc = this.state.taskArc;
		const meta = [
			`phase ${taskArc.phase}`,
			`approval ${taskArc.approvalState}`,
			`verification ${taskArc.verificationState}`,
		].join(" · ");
		return this.row(
			`${theme.fg("muted", "TaskArc")} ${theme.fg("text", taskArc.goal)} ${theme.fg("dim", "·")} ${theme.fg("muted", meta)}`,
			width,
		);
	}

	private renderSection(
		title: string,
		rows: readonly SurfaceRow[],
		width: number,
		emptyText: string,
	): string[] {
		const lines = [this.row(theme.bold(theme.fg("accent", title)), width)];
		if (rows.length === 0) {
			lines.push(this.row(`  ${theme.fg("dim", emptyText)}`, width));
			return lines;
		}
		for (const item of rows) {
			lines.push(this.row(this.formatSurfaceRow(item), width));
			if (item.detail) {
				lines.push(this.row(`    ${theme.fg("muted", item.detail)}`, width));
			}
			for (const detail of item.details ?? []) {
				lines.push(this.row(`    ${theme.fg("muted", detail)}`, width));
			}
		}
		return lines;
	}

	private formatSurfaceRow(item: SurfaceRow): string {
		const status = this.formatStatus(item.status);
		const meta = item.meta
			? ` ${theme.fg("dim", "·")} ${theme.fg("muted", item.meta)}`
			: "";
		return `  ${status} ${theme.fg("text", item.label)}${meta}`;
	}

	private contextRows(): readonly SurfaceRow[] {
		return this.state.contextShelf.map((item: EvidenceSlice) => ({
			id: item.id,
			label: item.label,
			status: item.status,
			meta: `${item.claimStatus} · ${item.decision}`,
			detail: item.detail,
		}));
	}

	private memoryRows(): readonly SurfaceRow[] {
		return this.state.memoryLedger.map((item: MemoryAtomSummary) => ({
			id: item.id,
			label: item.label,
			status: item.status,
			meta: `${item.kind} · ${item.scope}`,
			detail: item.provenance,
		}));
	}

	private delegationRows(): readonly SurfaceRow[] {
		return this.state.delegationDock.map((item: SubagentRunSummary) => ({
			id: item.id,
			label: item.label,
			status: item.status,
			meta: `${item.role} · ${item.boundary}`,
			detail: item.outputContract,
		}));
	}

	private artifactRows(): readonly SurfaceRow[] {
		return this.state.artifactReview.map((item: ArtifactReviewSummary) => {
			const lifecycle = item.lifecycle ? ` · ${item.lifecycle}` : "";
			const sections = item.sections?.length
				? `sections: ${item.sections.map((section) => `${section.heading}=${section.approvalState}`).join(", ")}`
				: undefined;
			const preview = item.preview ? `preview: ${item.preview}` : undefined;
			const actionGate = item.actionGate
				? `action gate: ${item.actionGate}`
				: undefined;
			const gateReason = item.actionGateReason
				? `gate reason: ${item.actionGateReason}`
				: undefined;
			const artifactIdentity =
				item.version !== undefined && item.digest
					? `version ${item.version} · digest ${item.digest.slice(0, 8)}`
					: undefined;
			const evaluation = item.evaluationState
				? `evaluation: ${item.evaluationState}`
				: undefined;
			const producer = item.producer ? `producer: ${item.producer}` : undefined;
			const unresolved = item.unresolvedCriteria?.length
				? `unresolved: ${item.unresolvedCriteria.join(", ")}`
				: undefined;
			const stale = item.staleJudgmentCount
				? `stale judgments: ${item.staleJudgmentCount}`
				: undefined;
			const details = [
				item.detail ?? item.source,
				artifactIdentity,
				producer,
				evaluation,
				unresolved,
				stale,
				actionGate,
				gateReason,
				preview,
				sections,
			].filter((value): value is string => Boolean(value));
			const gateMeta = item.gateState
				? ` · ${item.gateState}`
				: item.actionGate
					? ` · action ${item.actionGate}`
					: "";
			return {
				id: item.id,
				label: item.label,
				status: item.status,
				meta: `${item.artifactType} · approval ${item.approvalState}${lifecycle}${gateMeta}`,
				details,
			};
		});
	}

	private creativeRows(): readonly SurfaceRow[] {
		return this.state.creativeLoop.map((item: CreativeLoopSummary) => {
			const approval = item.approvalState
				? `approval ${item.approvalState} · `
				: "";
			const details = [
				`taste: ${item.tasteCandidate}`,
				item.note ? `note: ${item.note}` : undefined,
			].filter((value): value is string => Boolean(value));
			return {
				id: item.id,
				label: item.intention,
				status: item.status,
				meta: `${approval}critique · ${item.critiqueSignal}`,
				details,
			};
		});
	}

	private operationRows(): readonly SurfaceRow[] {
		return this.state.operationDock.map(
			(item: OperationVerificationSummary) => ({
				id: item.id,
				label: item.label,
				status: item.status,
				meta: item.evidenceState
					? `evidence ${item.evidenceState.replace("_", " ")}`
					: undefined,
				detail: item.detail,
				details: [
					item.artifactDigest
						? `artifact ${item.artifactId ?? "unknown"} · ${item.artifactDigest.slice(0, 8)}`
						: undefined,
					item.criterionId ? `criterion: ${item.criterionId}` : undefined,
					item.evidenceRef ? `evidence: ${item.evidenceRef}` : undefined,
				].filter((value): value is string => Boolean(value)),
			}),
		);
	}

	private formatStatus(status: AdmissionStatus): string {
		switch (status) {
			case "admitted":
				return theme.fg("success", "admit");
			case "candidate":
				return theme.fg("accent", "cand ");
			case "blocked":
				return theme.fg("error", "block");
			case "requires_approval":
				return theme.fg("warning", "gate ");
			case "verified":
				return theme.fg("success", "verify");
			case "stale":
				return theme.fg("dim", "stale");
			case "empty":
				return theme.fg("dim", "empty");
		}
	}

	private border(
		width: number,
		left: string,
		fill: string,
		right: string,
		title?: string,
	): string {
		if (!title) {
			return `${theme.fg("borderAccent", left)}${theme.fg("borderAccent", fill.repeat(width))}${theme.fg("borderAccent", right)}`;
		}
		const titleText = ` ${truncateToWidth(title, Math.max(12, Math.floor(width * 0.72)))} `;
		const titleWidth = Math.min(width, visibleWidth(titleText));
		const leading = Math.max(0, Math.floor((width - titleWidth) / 2));
		const trailing = Math.max(0, width - titleWidth - leading);
		return `${theme.fg("borderAccent", left)}${theme.fg("borderAccent", fill.repeat(leading))}${theme.fg("accent", titleText)}${theme.fg("borderAccent", fill.repeat(trailing))}${theme.fg("borderAccent", right)}`;
	}

	private divider(width: number): string {
		return this.row(theme.fg("borderMuted", "─".repeat(width)), width);
	}

	private row(content: string, width: number): string {
		const visibleContent = truncateToWidth(content, width);
		const padding = " ".repeat(
			Math.max(0, width - visibleWidth(visibleContent)),
		);
		return `${theme.fg("borderAccent", "│")}${visibleContent}${padding}${theme.fg("borderAccent", "│")}`;
	}
}
