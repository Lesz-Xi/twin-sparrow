/** Run-scoped review eligibility, independent of overlay visibility and ink drying. */
export type PlanReviewPhase =
	| "planning"
	| "settling"
	| "ready"
	| "interrupted"
	| "failed";

export class PlanReviewLifecycle {
	private epoch = 0;
	private phaseValue: PlanReviewPhase = "interrupted";

	get phase(): PlanReviewPhase {
		return this.phaseValue;
	}
	get token(): number {
		return this.epoch;
	}

	beginRun(ownsPlan: boolean): void {
		this.epoch++;
		if (ownsPlan) this.phaseValue = "planning";
	}

	beginDraft(): void {
		this.phaseValue = "planning";
	}
	settling(): number {
		this.phaseValue = "settling";
		return this.epoch;
	}

	/** A late completion cannot resurrect a closed/interrupted or newer draft. */
	settle(
		token: number,
		outcome: string | undefined,
		hasBody: boolean,
	): boolean {
		if (token !== this.epoch || this.phaseValue !== "settling") return false;
		this.phaseValue =
			outcome === "error"
				? "failed"
				: outcome === "stop" && hasBody
					? "ready"
					: "interrupted";
		return true;
	}

	interrupt(): void {
		this.epoch++;
		this.phaseValue = "interrupted";
	}

	view(busy: boolean): PlanReviewPhase {
		return this.phaseValue === "ready" && busy ? "settling" : this.phaseValue;
	}
}
