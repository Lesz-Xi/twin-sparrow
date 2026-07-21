export type ScaleAnchorKind =
	| "file"
	| "test"
	| "source"
	| "memory"
	| "invariant"
	| "user-commitment"
	| "risk"
	| "uncertainty"
	| "runtime-output";

export interface ConstructorContract {
	readonly possibleTransformations: readonly string[];
	readonly refusedTransformations: readonly string[];
	readonly scaleAnchors: readonly ScaleAnchorKind[];
	readonly verificationSignals: readonly string[];
}

export const EMPTY_CONSTRUCTOR_CONTRACT: ConstructorContract = {
	possibleTransformations: [],
	refusedTransformations: [],
	scaleAnchors: [],
	verificationSignals: [],
};

function dedupeOrderedStrings(values: readonly string[]): string[] {
	return Array.from(new Set(values));
}

function dedupeOrderedScaleAnchors(
	values: readonly ScaleAnchorKind[],
): ScaleAnchorKind[] {
	return Array.from(new Set(values));
}

export function mergeConstructorContracts(
	contracts: readonly ConstructorContract[],
): ConstructorContract {
	return {
		possibleTransformations: dedupeOrderedStrings(
			contracts.flatMap((contract) => contract.possibleTransformations),
		),
		refusedTransformations: dedupeOrderedStrings(
			contracts.flatMap((contract) => contract.refusedTransformations),
		),
		scaleAnchors: dedupeOrderedScaleAnchors(
			contracts.flatMap((contract) => contract.scaleAnchors),
		),
		verificationSignals: dedupeOrderedStrings(
			contracts.flatMap((contract) => contract.verificationSignals),
		),
	};
}
