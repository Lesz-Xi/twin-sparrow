import type {
	Component,
	TUI,
	ViewportRidgeMarker,
	ViewportRidgeMarkerTone,
} from "@twin-sparrow/tui";
import { theme } from "../theme/theme.js";

const MAX_RETAINED_STATES = 24;
const MAX_RECENT_STATES = 4;

export interface TranscriptStateEntry {
	readonly component: Component;
	readonly label: string;
	readonly description?: string;
	readonly tone?: ViewportRidgeMarkerTone;
}

/**
 * Semantic model for the TUI-owned compact right-edge checkpoint cluster.
 *
 * The viewport engine owns geometry, previews, hit-testing and navigation.
 * This class owns only transcript meaning: recent stable surfaces plus one
 * live current state. Detailed operation inspection remains in Ctrl+O.
 */
export class TranscriptStateRidge {
	private entries: ViewportRidgeMarker[] = [];
	private nextId = 0;
	private currentLabel = "Current";
	private currentDescription = "Latest transcript output";
	private currentTone: ViewportRidgeMarkerTone = "default";
	private currentComponent: Component | undefined;
	private attached = false;

	constructor(private readonly ui: TUI) {}

	attach(): void {
		if (this.attached) return;
		this.attached = true;
		this.ui.setViewportRidge({
			minWidth: 72,
			maxMarkers: MAX_RECENT_STATES + 1,
			markers: () => this.markers(),
			styles: {
				tick: (text) => theme.fg("dim", text),
				marker: (text) => theme.fg("borderMuted", text),
				active: (text) => theme.fg("text", text),
				current: (text) => theme.fg("muted", text),
				unseen: (text) => theme.fg("accent", text),
				error: (text) => theme.fg("error", text),
				// Faint intensity affects only the outline, never the preview text.
				previewBorder: (text) =>
					theme.fg("borderMuted", `\x1b[2m${text}\x1b[22m`),
				previewText: (text) => theme.fg("muted", text),
				returnControl: (text) => theme.fg("text", text),
			},
		});
	}

	dispose(): void {
		this.attached = false;
		this.ui.setViewportRidge(undefined);
	}

	clear(): void {
		this.entries = [];
		this.currentComponent = undefined;
		this.refresh();
	}

	record(entry: TranscriptStateEntry): void {
		const existing = this.entries.findIndex(
			(marker) => marker.component === entry.component,
		);
		const existingId = existing >= 0 ? this.entries[existing]?.id : undefined;
		const marker: ViewportRidgeMarker = {
			id: existingId ?? `transcript-state-${++this.nextId}`,
			component: entry.component,
			label: entry.label,
			...(entry.description ? { description: entry.description } : {}),
			...(entry.tone ? { tone: entry.tone } : {}),
		};
		if (existing >= 0) this.entries.splice(existing, 1, marker);
		else this.entries.push(marker);
		if (this.entries.length > MAX_RETAINED_STATES) {
			this.entries.splice(0, this.entries.length - MAX_RETAINED_STATES);
		}
		this.currentComponent = entry.component;
		this.refresh();
	}

	setCurrentComponent(component: Component | undefined): void {
		if (this.currentComponent === component) return;
		this.currentComponent = component;
		this.refresh();
	}

	setCurrent(
		label: string,
		description?: string,
		tone?: ViewportRidgeMarkerTone,
	): void {
		const cleanLabel = label.replace(/\s+/g, " ").trim();
		const cleanDescription = description?.replace(/\s+/g, " ").trim();
		if (cleanLabel) this.currentLabel = cleanLabel;
		this.currentDescription = cleanDescription || "Latest transcript output";
		if (tone) this.currentTone = tone;
		this.refresh();
	}

	private markers(): readonly ViewportRidgeMarker[] {
		const recent = this.entries.slice(-MAX_RECENT_STATES);
		return [
			...recent,
			{
				id: "transcript-state-current",
				component: this.currentComponent,
				label: this.currentLabel,
				description: this.currentDescription,
				current: true,
				tone: this.currentTone,
			},
		];
	}

	private refresh(): void {
		if (this.attached) this.ui.refreshViewportRidge();
	}
}
