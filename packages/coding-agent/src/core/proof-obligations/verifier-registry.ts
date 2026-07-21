import type {
	ObligationVerifier,
	VerifierTarget,
} from "./obligation-verifier.js";

export class VerifierRegistry {
	private readonly verifiers = new Map<VerifierTarget, ObligationVerifier>();

	register(verifier: ObligationVerifier): this {
		this.verifiers.set(verifier.target, verifier);
		return this;
	}

	registerMany(verifiers: readonly ObligationVerifier[]): this {
		for (const verifier of verifiers) {
			this.register(verifier);
		}
		return this;
	}

	get(target: VerifierTarget): ObligationVerifier | undefined {
		return this.verifiers.get(target);
	}

	has(target: VerifierTarget): boolean {
		return this.verifiers.has(target);
	}
}
