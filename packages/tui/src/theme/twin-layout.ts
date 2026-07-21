export type TwinDensity = "compact" | "balanced" | "spacious";

export interface TwinPanelPadding {
	readonly paddingX: number;
	readonly paddingY: number;
}

export interface TwinSpacingScale {
	readonly inlineGap: number;
	readonly groupGap: number;
	readonly sectionGap: number;
	readonly panel: Readonly<Record<TwinDensity, TwinPanelPadding>>;
}

export interface TwinProductSpineLayout {
	readonly promiseFirst: true;
	readonly proofBeforeDepth: true;
	readonly primaryActionVisible: true;
	readonly maxCompetingActions: 1;
}

export interface TwinLayoutDoctrine {
	readonly spacing: TwinSpacingScale;
	readonly productSpine: TwinProductSpineLayout;
}

export const TWIN_LAYOUT: TwinLayoutDoctrine = {
	spacing: {
		inlineGap: 1,
		groupGap: 1,
		sectionGap: 2,
		panel: {
			compact: { paddingX: 1, paddingY: 0 },
			balanced: { paddingX: 2, paddingY: 1 },
			spacious: { paddingX: 3, paddingY: 1 },
		},
	},
	productSpine: {
		promiseFirst: true,
		proofBeforeDepth: true,
		primaryActionVisible: true,
		maxCompetingActions: 1,
	},
};

export function getTwinPanelPadding(
	density: TwinDensity = "balanced",
): TwinPanelPadding {
	return TWIN_LAYOUT.spacing.panel[density];
}
