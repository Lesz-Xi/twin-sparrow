// UI Components for extensions

export {
	ABSENCE,
	isOrientationStatusMessage,
	requestHardUiRender,
	requestSoftUiRender,
} from "./absence-law.js";
export {
	AdmissionInstrumentComponent,
	type AdmissionInstrumentOptions,
} from "./admission-instrument.js";
export { ArminComponent } from "./armin.js";
export { AssistantMessageComponent } from "./assistant-message.js";
export { BashExecutionComponent } from "./bash-execution.js";
export { BorderedLoader } from "./bordered-loader.js";
export { BranchSummaryMessageComponent } from "./branch-summary-message.js";
export { CompactionSummaryMessageComponent } from "./compaction-summary-message.js";
export {
	type CardGeometry,
	cardBottomBorder,
	cardGeometry,
	cardRail,
	cardTopBorder,
} from "./composer-card.js";
export {
	type ContinuityLiveness,
	type ContinuityPole,
	type ContinuitySnapshot,
	emptyContinuitySnapshot,
	formatContinuityRibbon,
} from "./continuity-ribbon.js";
export {
	CrucibleSemanticPreviewComponent,
	type CrucibleSemanticPreviewOptions,
} from "./crucible-semantic-preview.js";
export {
	type CrucibleSemanticPreviewSource,
	type CrucibleSemanticState,
	type CrucibleSemanticSummaryStatus,
	createCrucibleSemanticPreview,
	createCrucibleSemanticState,
} from "./crucible-semantic-preview-adapter.js";
export {
	CausalEdgeComponent,
	CausalNodeComponent,
	EpistemicStateSummaryComponent,
} from "./crucible-semantic-ui.js";
export { CustomEditor } from "./custom-editor.js";
export { CustomMessageComponent } from "./custom-message.js";
export { DaxnutsComponent } from "./daxnuts.js";
export { type RenderDiffOptions, renderDiff } from "./diff.js";
export { DynamicBorder } from "./dynamic-border.js";
export {
	type EvidenceKind,
	formatEvidenceLine,
	formatEvidenceMark,
	formatOpsEvidenceSummary,
} from "./evidence-grammar.js";
export { ExtensionEditorComponent } from "./extension-editor.js";
export { ExtensionInputComponent } from "./extension-input.js";
export { ExtensionSelectorComponent } from "./extension-selector.js";
export { FooterComponent } from "./footer.js";
export { HelpCardComponent, type HelpCardOptions } from "./help-card.js";
export {
	CARD_CREST,
	formatCardCrest,
	formatHelpInstrument,
	formatHelpTitle,
	formatSkillsBodyLines,
	formatSkillsTitle,
	GLYPH_ACTION,
	GLYPH_CLOSE,
	GLYPH_HELP,
	GLYPH_KEY,
	GLYPH_SKILLS,
	type HelpPane,
	type HelpRow,
	type HelpSection,
	type HelpSkillItem,
} from "./help-instrument.js";
export { keyHint, keyText, rawKeyHint } from "./keybinding-hints.js";
export { LoginDialogComponent } from "./login-dialog.js";
export { ModelSelectorComponent } from "./model-selector.js";
export { OAuthSelectorComponent } from "./oauth-selector.js";
export {
	formatPhaseStrip,
	formatPhaseTodoLines,
	formatPlanApertureChatMarker,
	isPlanSkillResolution,
	type PlanApertureAction,
	PlanApertureComponent,
	type PlanPhaseItem,
	parsePlanPhaseLedger,
	parsePlanPhases,
	shouldCaptureAsPlan,
} from "./plan-aperture.js";
export {
	type ModelsCallbacks,
	type ModelsConfig,
	ScopedModelsSelectorComponent,
} from "./scoped-models-selector.js";
export { SessionSelectorComponent } from "./session-selector.js";
export {
	type SettingsCallbacks,
	type SettingsConfig,
	SettingsSelectorComponent,
} from "./settings-selector.js";
export { ShowImagesSelectorComponent } from "./show-images-selector.js";
export { SkillInvocationMessageComponent } from "./skill-invocation-message.js";
export { ThemeSelectorComponent } from "./theme-selector.js";
export { ThinkingSelectorComponent } from "./thinking-selector.js";
export {
	ToolExecutionComponent,
	type ToolExecutionOptions,
} from "./tool-execution.js";
export { ToolTraceCardComponent } from "./tool-trace-card.js";
export { TreeSelectorComponent } from "./tree-selector.js";
export { UserMessageComponent } from "./user-message.js";
export { UserMessageSelectorComponent } from "./user-message-selector.js";
export {
	truncateToVisualLines,
	type VisualTruncateResult,
} from "./visual-truncate.js";
