import type {
	Component,
	TUI,
	ViewportRidgeMarker,
	ViewportRidgeMarkerTone,
} from "@twin-sparrow/tui";
import { theme } from "../theme/theme.js";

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
 * This class owns conversation meaning: one structural root followed only by
 * Chief-authored turn boundaries. Tool and companion activity never add ticks.
 */
export class TranscriptStateRidge {
	private root: ViewportRidgeMarker | undefined;
	private prompts: ViewportRidgeMarker[] = [];
	private nextId = 0;
	private attached = false;

	constructor(private readonly ui: TUI) {}

	attach(): void {
		if (this.attached) return;
		this.attached = true;
		this.ui.setViewportRidge({
			minWidth: 72,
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
		this.root = undefined;
		this.prompts = [];
		this.refresh();
	}

	/** Replace the represented context epoch with a compaction boundary. */
	recordRoot(entry: TranscriptStateEntry): void {
		this.root = this.createMarker(entry, true);
		this.prompts = [];
		this.refresh();
	}

	/** Record one Chief-authored turn; the first prompt becomes the root fallback. */
	recordPrompt(entry: TranscriptStateEntry): void {
		if (!this.root) {
			this.root = this.createMarker(entry, true);
			this.refresh();
			return;
		}

		if (this.root.component === entry.component) {
			this.root = this.createMarker(entry, true, this.root.id);
			this.refresh();
			return;
		}

		const existing = this.prompts.findIndex(
			(marker) => marker.component === entry.component,
		);
		const existingId = existing >= 0 ? this.prompts[existing]?.id : undefined;
		const marker = this.createMarker(entry, false, existingId);
		if (existing >= 0) this.prompts.splice(existing, 1, marker);
		else this.prompts.push(marker);
		this.refresh();
	}

	private createMarker(
		entry: TranscriptStateEntry,
		root: boolean,
		id = `transcript-state-${++this.nextId}`,
	): ViewportRidgeMarker {
		return {
			id,
			component: entry.component,
			label: entry.label,
			...(entry.description ? { description: entry.description } : {}),
			...(entry.tone ? { tone: entry.tone } : {}),
			...(root ? { root: true } : {}),
		};
	}

	private markers(): readonly ViewportRidgeMarker[] {
		return this.root ? [this.root, ...this.prompts] : [];
	}

	private refresh(): void {
		if (this.attached) this.ui.refreshViewportRidge();
	}
}
