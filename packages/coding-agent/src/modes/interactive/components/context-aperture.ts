import path from "node:path";
import {
	Input,
	matchesKey,
	Text,
	truncateToWidth,
	visibleWidth,
} from "@twin-sparrow/tui";
import { NativeArtifactStore } from "../../../core/native-artifacts/store.js";
import type { NativeArtifactReference } from "../../../core/native-artifacts/types.js";
import {
	type ApertureFile,
	type AperturePreview,
	type ApertureSource,
	admitApertureFiles,
	previewAperturePath,
} from "../context-aperture-files.js";
import {
	admitNativeArtifact,
	verifyNativeArtifactSources,
} from "../native-artifact-reference.js";
import type { ContextPickerResult } from "../native-context-picker.js";
import { theme } from "../theme/theme.js";

export interface ContextApertureOptions {
	readonly cwd: () => string;
	readonly nativeArtifactStore?: NativeArtifactStore;
	readonly invalidate: () => void;
	readonly shortcut: () => string;
	readonly working: () => boolean;
	readonly compacting: () => boolean;
	readonly model: () => void;
	readonly reasoning: () => void;
	readonly send: () => void;
	readonly externalImageCount?: () => number;
	readonly supportsImages?: () => boolean;
	readonly choosePath?: (
		cwd: string,
		signal: AbortSignal,
	) => Promise<ContextPickerResult>;
}
type View =
	| "closed"
	| "menu"
	| "path"
	| "preview"
	| "review"
	| "source"
	| "model";
const DETAIL_ROWS = 6;
const RETENTION =
	"Current-turn: attached once; retained in saved conversation and may inform later turns.";
const SCOPES =
	"Indexed: unavailable here. Memory-eligible: unavailable here. No automatic indexing or memory promotion.";

/** Ephemeral composer staging; no global context ledger and no durable writes. */
export class ContextAperture {
	private view: View = "closed";
	private readonly input = new Input();
	private preview: AperturePreview | undefined;
	private sources: readonly ApertureSource[] = [];
	private selected = new Set<string>();
	private review: readonly ApertureFile[] = [];
	private cursor = 0;
	private detailOffset = 0;
	private detailLength = 0;
	private generation = 0;
	private busy = false;
	private submitting = false;
	private notice = "";
	private pickerController?: AbortController;
	constructor(private readonly options: ContextApertureOptions) {
		this.input.onSubmit = (value) => {
			void this.previewPath(value);
		};
	}
	private headerParts(): { left: string; right: string } {
		return {
			left: "+ Add reference",
			right: this.active
				? "Esc draft"
				: this.options.working()
					? "Steer"
					: "Send",
		};
	}
	handleHeaderClick(col: number, width: number): void {
		const { left, right } = this.headerParts();
		if (col <= visibleWidth(left)) void this.openReference();
		else if (
			visibleWidth(left) + visibleWidth(right) + 2 <= width &&
			col > width - visibleWidth(right)
		) {
			if (this.active) this.close();
			else this.sendDraft();
		}
	}
	sendDraft(): void {
		if (this.active) {
			this.fail("Finish or cancel context review before sending.");
			return;
		}
		this.options.send();
	}
	get active(): boolean {
		return this.view !== "closed";
	}
	/** Nothing to show: closed, no attached sources, no notice. */
	get idle(): boolean {
		return !this.active && !this.notice && this.sources.length === 0;
	}
	get sourceCount(): number {
		return this.sources.length;
	}
	get imageCount(): number {
		return this.sources.filter((source) => source.kind === "image").length;
	}
	get admittedSources(): readonly ApertureSource[] {
		return this.sources;
	}
	toggle(): void {
		if (this.submitting) {
			this.fail("Preparing this turn; context controls will return shortly.");
			return;
		}
		if (this.active) this.close();
		else {
			this.view = "menu";
			this.cursor = 0;
			this.notice = "";
			this.options.invalidate();
		}
	}
	close(): void {
		this.pickerController?.abort();
		this.pickerController = undefined;
		this.generation += 1;
		this.busy = false;
		this.view = "closed";
		this.preview = undefined;
		this.review = [];
		this.selected.clear();
		this.detailOffset = 0;
		this.options.invalidate();
	}
	clear(): void {
		this.submitting = false;
		this.sources = [];
		this.notice = "";
		this.close();
	}
	removeSource(index: number): void {
		this.sources = this.sources.filter((_, candidate) => index !== candidate);
		this.view = "menu";
		this.cursor = 0;
		this.options.invalidate();
	}
	async stageArtifact(
		reference: NativeArtifactReference,
		signal?: AbortSignal,
	): Promise<void> {
		signal?.throwIfAborted();
		if (this.busy || this.submitting || this.active)
			throw new Error(
				"Finish the current context operation before staging an artifact.",
			);
		const generation = ++this.generation;
		this.busy = true;
		this.options.invalidate();
		try {
			const sources = await admitNativeArtifact(
				this.options.nativeArtifactStore ?? new NativeArtifactStore(),
				reference,
				this.sources,
			);
			signal?.throwIfAborted();
			if (generation !== this.generation || this.submitting)
				throw new Error("Composer changed; artifact was not staged.");
			this.sources = sources;
		} finally {
			if (generation === this.generation) this.busy = false;
			this.options.invalidate();
		}
	}
	async validateNativeSources(): Promise<void> {
		await verifyNativeArtifactSources(
			this.options.nativeArtifactStore ?? new NativeArtifactStore(),
			this.sources,
		);
	}
	async refreshNativeArtifacts(): Promise<void> {
		const generation = this.generation;
		const store = this.options.nativeArtifactStore ?? new NativeArtifactStore();
		const sources = await Promise.all(
			this.sources.map(async (source) => {
				if (!source.nativeArtifact) return source;
				try {
					const manifest = await store.manifest(
						source.nativeArtifact.artifactId,
					);
					return {
						...source,
						nativeArtifact: {
							...source.nativeArtifact,
							newerAvailable:
								manifest.head !== source.nativeArtifact.revisionId,
						},
					};
				} catch {
					return source;
				} // Send-time validation will surface missing/corrupt records without replacing staged bytes.
			}),
		);
		if (generation === this.generation && !this.submitting)
			this.sources = sources;
		this.options.invalidate();
	}
	snapshotSubmission(ticket: number): readonly ApertureSource[] {
		if (!this.submitting || ticket !== this.generation)
			throw new Error("Composer changed during preparation.");
		return [...this.sources];
	}
	acceptSubmission(ticket: number): void {
		if (this.submitting && ticket === this.generation)
			this.finishSubmission(ticket);
	}
	private fail(message: string): void {
		this.notice = message.slice(0, 240);
		this.options.invalidate();
	}
	async openReference(): Promise<void> {
		if (this.busy || this.submitting) return;
		if (!this.options.choosePath) {
			this.view = "path";
			this.input.setValue("");
			this.options.invalidate();
			return;
		}
		const generation = ++this.generation;
		const controller = new AbortController();
		this.pickerController = controller;
		this.view = "preview";
		this.preview = undefined;
		this.busy = true;
		this.notice = "";
		this.options.invalidate();
		let result: ContextPickerResult;
		try {
			result = await this.options.choosePath(
				this.options.cwd(),
				controller.signal,
			);
		} catch {
			result = {
				kind: "unavailable",
				reason: "Native chooser unavailable. Enter a path instead.",
			};
		}
		if (generation !== this.generation) return;
		this.pickerController = undefined;
		this.busy = false;
		if (result.kind === "cancelled") {
			this.close();
			return;
		}
		if (result.kind === "selected") {
			await this.previewPaths(result.paths ?? [result.path]);
			return;
		}
		this.view = "path";
		this.input.setValue("");
		this.fail(result.reason);
	}

	async previewPaths(paths: readonly string[]): Promise<void> {
		if (paths.length === 1) return this.previewPath(paths[0]);
		if (this.submitting) return;
		const generation = ++this.generation;
		this.view = "preview";
		this.busy = true;
		this.notice = "";
		this.preview = undefined;
		this.selected.clear();
		this.cursor = 0;
		this.detailOffset = 0;
		this.options.invalidate();
		const files: ApertureFile[] = [];
		let reason =
			paths.length > 13
				? "Select at most five images and eight text files per turn."
				: "";
		for (const candidate of reason ? [] : paths) {
			const preview = await previewAperturePath(this.options.cwd(), candidate);
			if (generation !== this.generation) return;
			if (preview.kind === "file") files.push(preview.file);
			else {
				reason =
					preview.kind === "blocked"
						? preview.reason
						: "Choose a folder on its own to review its exact contents. No files admitted.";
				break;
			}
		}
		if (generation !== this.generation) return;
		this.preview = reason
			? { kind: "blocked", reason }
			: { kind: "selection", files };
		this.busy = false;
		this.options.invalidate();
	}

	async previewPath(input: string): Promise<void> {
		if (this.submitting) return;
		const generation = ++this.generation;
		this.view = "preview";
		this.busy = true;
		this.notice = "";
		this.preview = undefined;
		this.selected.clear();
		this.cursor = 0;
		this.detailOffset = 0;
		this.options.invalidate();
		const preview = await previewAperturePath(this.options.cwd(), input);
		if (generation !== this.generation) return;
		this.busy = false;
		this.preview = preview;
		this.options.invalidate();
	}
	private chosenFiles(): readonly ApertureFile[] {
		if (this.preview?.kind === "file") return [this.preview.file];
		if (this.preview?.kind === "selection") return this.preview.files;
		if (this.preview?.kind !== "folder") return [];
		return this.preview.entries.flatMap((entry) =>
			entry.file && this.selected.has(entry.path) ? [entry.file] : [],
		);
	}
	private beginReview(): void {
		this.review = this.chosenFiles();
		if (!this.review.length) {
			this.fail(
				"Select at least one readable file with Space. Nothing is preselected.",
			);
			return;
		}
		this.view = "review";
		this.detailOffset = 0;
		this.notice = "";
	}
	async confirmAdmission(): Promise<void> {
		if (this.view !== "review" || this.busy) return;
		const generation = ++this.generation;
		this.busy = true;
		this.notice = "";
		this.options.invalidate();
		try {
			if (
				this.review.some((file) => file.mediaType === "image") &&
				this.options.supportsImages?.() === false
			)
				throw new Error(
					"The active model does not support images. Select an image-capable model first.",
				);
			const sources = await admitApertureFiles(
				this.review,
				this.sources,
				this.options.externalImageCount?.() ?? 0,
			);
			if (
				sources.filter((source) => source.kind === "image").length +
					(this.options.externalImageCount?.() ?? 0) >
				5
			)
				throw new Error(
					"Five-image limit reached, including clipboard images. No new sources admitted.",
				);
			if (generation !== this.generation) return;
			this.sources = sources;
			this.notice = "";
			this.close();
		} catch (error) {
			if (generation !== this.generation) return;
			this.busy = false;
			this.fail(
				error instanceof Error
					? error.message
					: "Admission failed. Nothing added.",
			);
		}
	}
	/** Guard before editor clearing/queueing. Commands never accidentally consume sources. */
	canSubmit(text: string): boolean {
		if (this.submitting) {
			this.fail("This turn is already being prepared.");
			return false;
		}
		if (this.active || this.busy) {
			this.fail("Finish or cancel context review before sending.");
			return false;
		}
		if (!this.sources.length || /^\/artifacts(?:\s|$)/.test(text.trim()))
			return true;
		if (this.imageCount && this.options.supportsImages?.() === false) {
			this.fail(
				"The active model does not support images. Change model or remove the images.",
			);
			return false;
		}
		if (this.options.compacting()) {
			this.fail(
				"Waiting for compaction; sources and draft retained. Send when it finishes.",
			);
			return false;
		}
		if (/^[!/]/.test(text.trim())) {
			this.fail(
				"Sources attach to a normal message, not a command. Send a message or remove the sources first.",
			);
			return false;
		}
		return true;
	}
	beginSubmission(text: string): number {
		if (!this.canSubmit(text))
			throw new Error("Context admission is not ready for submission.");
		this.submitting = true;
		return this.generation;
	}
	finishSubmission(ticket: number): readonly ApertureSource[] {
		if (!this.submitting || ticket !== this.generation)
			throw new Error(
				"Composer changed during preparation. Send again from the current composer.",
			);
		this.submitting = false;
		return this.takeSubmission();
	}
	cancelSubmission(ticket: number): void {
		if (ticket === this.generation) {
			this.submitting = false;
			this.options.invalidate();
		}
	}
	/** Called only after submission preparation succeeds. History retention is disclosed above. */
	takeSubmission(): readonly ApertureSource[] {
		const sources = this.sources;
		this.sources = [];
		this.notice = "";
		this.options.invalidate();
		return sources;
	}
	handleInput(data: string): boolean {
		if (!this.active) return false;
		if (matchesKey(data, "escape") || matchesKey(data, "ctrl+c")) {
			this.close();
			return true;
		}
		if (this.busy) return true;
		if (this.view === "menu" && data.toLowerCase() === "p") {
			this.view = "path";
			this.input.setValue("");
			this.options.invalidate();
			return true;
		}
		if (this.view === "path") {
			this.input.handleInput(data);
			this.options.invalidate();
			return true;
		}
		if (matchesKey(data, "pageDown") || matchesKey(data, "pageUp")) {
			this.detailOffset = Math.max(
				0,
				Math.min(
					Math.max(0, this.detailLength - DETAIL_ROWS),
					this.detailOffset +
						(matchesKey(data, "pageDown") ? DETAIL_ROWS : -DETAIL_ROWS),
				),
			);
			this.options.invalidate();
			return true;
		}
		const delta =
			matchesKey(data, "down") || matchesKey(data, "tab")
				? 1
				: matchesKey(data, "up") || matchesKey(data, "shift+tab")
					? -1
					: 0;
		if (delta) {
			const count =
				this.view === "menu"
					? this.sources.length + 3
					: this.view === "source"
						? this.sources.length
						: this.view === "model"
							? 2
							: this.preview?.kind === "folder"
								? this.preview.entries.length
								: 1;
			this.cursor = Math.max(
				0,
				Math.min(Math.max(0, count - 1), this.cursor + delta),
			);
			this.detailOffset = 0;
			this.options.invalidate();
			return true;
		}
		if (
			this.view === "preview" &&
			this.preview?.kind === "folder" &&
			data === " "
		) {
			const entry = this.preview.entries[this.cursor];
			if (entry?.file) {
				if (this.selected.has(entry.path)) this.selected.delete(entry.path);
				else this.selected.add(entry.path);
			} else this.fail(entry?.reason ?? "No file selected.");
		}
		if (
			this.view === "source" &&
			(matchesKey(data, "delete") || matchesKey(data, "backspace"))
		)
			this.removeSource(this.cursor);
		if (matchesKey(data, "enter") || data === "\n") {
			if (this.view === "menu") {
				if (this.cursor === 0) {
					void this.openReference();
				} else if (this.cursor <= this.sources.length) {
					this.cursor -= 1;
					this.view = "source";
				} else if (this.cursor === this.sources.length + 1) {
					this.view = "model";
					this.cursor = 0;
				} else {
					this.close();
					this.options.send();
				}
			} else if (this.view === "model") {
				const reasoning = this.cursor === 1;
				this.close();
				if (reasoning) this.options.reasoning();
				else this.options.model();
			} else if (this.view === "preview") {
				if (this.preview?.kind === "blocked") {
					this.view = "path";
					this.input.setValue("");
				} else this.beginReview();
			} else if (this.view === "review") {
				void this.confirmAdmission();
			}
		}
		this.options.invalidate();
		return true;
	}
	private fileDetails(file: ApertureFile | ApertureSource): string[] {
		if ("nativeArtifact" in file && file.nativeArtifact)
			return [
				file.nativeArtifact.title,
				`native artifact ${file.nativeArtifact.artifactId}`,
				`revision r${file.nativeArtifact.revision} · ${file.nativeArtifact.revisionId}`,
				`project ${file.nativeArtifact.project}`,
				`${file.bytes} UTF-8 source bytes · Not sent · ${file.nativeArtifact.newerAvailable ? "newer revision available; this version stays pinned" : "exact saved revision"}`,
				"Source bytes, not a rendered-page capture. Active preview rendering is blocked.",
			];
		return [
			file.path,
			`local ${file.mediaType === "image" ? "image candidate" : "UTF-8 text candidate"} · ${file.locality}`,
			file.mediaType === "image"
				? `${file.bytes} bytes · image tokens depend on the model; resized/converted when required`
				: `${file.bytes} bytes · ~${Math.ceil(file.bytes / 4)} tokens (byte/4 estimate, not tokenizer)`,
		];
	}
	render(width: number, focused: boolean): string[] {
		const columns = Math.max(1, width);
		const { left, right } = this.headerParts();
		const header =
			visibleWidth(left) + right.length + 2 <= columns
				? left + " ".repeat(columns - visibleWidth(left) - right.length) + right
				: left;
		const lines = [
			theme.fg(this.active && focused ? "accent" : "muted", header),
		];
		if (this.notice)
			lines.push(
				...new Text(
					theme.fg("warning", `blocked · ${this.notice}`),
					0,
					0,
				).render(columns),
			);
		if (!this.active) {
			for (const source of this.sources.slice(0, 3)) {
				const artifact = source.nativeArtifact;
				const tail = artifact
					? ` · r${artifact.revision}${columns >= 40 ? ` · ${source.bytes} B source` : ""} · Not sent${artifact.newerAvailable ? (columns >= 100 ? " · newer available; pinned" : columns >= 55 ? " · newer exists" : "") : ""}`
					: " · current-turn";
				const title = artifact?.title ?? path.basename(source.path);
				lines.push(
					truncateToWidth(
						theme.fg(
							"muted",
							truncateToWidth(
								title,
								Math.max(1, columns - visibleWidth(tail)),
								"…",
							) + tail,
						),
						columns,
					),
				);
			}
			if (this.sources.length > 3)
				lines.push(
					theme.fg(
						"muted",
						`${this.sources.length - 3} more sources · ${this.options.shortcut()} to inspect/remove`,
					),
				);
		} else if (this.busy)
			lines.push(
				theme.fg(
					"muted",
					this.pickerController
						? "Choose a file or folder in the macOS dialog · Esc cancels"
						: "Inspecting local source · Esc cancels",
				),
			);
		else if (this.view === "path") {
			lines.push(theme.fg("muted", "Local path · Enter preview · Esc cancel"));
			this.input.focused = focused;
			lines.push(...this.input.render(columns));
		} else {
			let details: string[] = [];
			let controls = "↑/↓ select · Enter open · Esc draft";
			if (this.view === "menu")
				controls = `${this.options.shortcut()} context · P enter path · ${controls}`;
			if (this.view === "menu" || this.view === "model") {
				const labels =
					this.view === "model"
						? ["Select model", "Cycle reasoning level"]
						: [
								"+ context — file or folder",
								...this.sources.map((source) =>
									source.nativeArtifact
										? `${source.nativeArtifact.title} · r${source.nativeArtifact.revision} · Not sent`
										: `${path.basename(source.path)} · ${path.dirname(source.path)}`,
								),
								"Model / reasoning",
								"Send draft",
							];
				const start = Math.max(0, this.cursor - 3);
				for (let i = start; i < Math.min(labels.length, start + 5); i++)
					lines.push(
						theme.fg(
							i === this.cursor ? "accent" : "muted",
							`${i === this.cursor ? "›" : " "} ${labels[i]}`,
						),
					);
			} else if (this.view === "source") {
				const source = this.sources[this.cursor];
				if (source)
					details = [
						...this.fileDetails(source),
						`SHA-256 ${source.digest}`,
						RETENTION,
						SCOPES,
					];
				controls = "Delete remove · PgUp/PgDn details · Esc draft";
			} else if (this.view === "review") {
				lines.push(
					...new Text(
						theme.fg(
							"muted",
							"current-turn · saved history · sent to model on send",
						),
						0,
						0,
					).render(columns),
				);
				details = [
					"Confirm exact source manifest:",
					...this.review.flatMap((file) => this.fileDetails(file)),
					RETENTION,
					"Content is read on confirmation and sent to the active model/provider when you send the draft.",
					"Sensitive-path and credential checks are limited safeguards, not a complete secret detector. Review your source.",
					SCOPES,
				];
				controls = "Enter admit · PgUp/PgDn manifest · Esc cancel";
			} else if (this.preview?.kind === "blocked") {
				details = [`Blocked: ${this.preview.reason}`];
				controls = "Enter another path · Esc draft";
			} else if (this.preview?.kind === "selection") {
				details = [
					`${this.preview.files.length} explicitly selected files; not yet admitted.`,
					...this.preview.files.flatMap((file) => this.fileDetails(file)),
				];
				controls = "Enter review scope · PgUp/PgDn files · Esc cancel";
			} else if (this.preview?.kind === "file") {
				details = [
					...this.fileDetails(this.preview.file),
					"Preview only: contents have not been read or admitted.",
				];
				controls = "Enter review scope · PgUp/PgDn details · Esc cancel";
			} else if (this.preview?.kind === "folder") {
				const preview = this.preview;
				details = [
					preview.path,
					`Local folder · ${preview.entries.length} direct entries${preview.limited ? " shown (listing capped; enter omitted paths explicitly)" : ""} · no recursion`,
					`${this.selected.size} files selected; no contents read.`,
				];
				const start = Math.max(0, this.cursor - 2);
				for (
					let i = start;
					i < Math.min(preview.entries.length, start + 4);
					i++
				) {
					const entry = preview.entries[i];
					lines.push(
						theme.fg(
							i === this.cursor ? "accent" : "muted",
							`${i === this.cursor ? "›" : " "} ${this.selected.has(entry.path) ? "[x]" : "[ ]"} ${entry.name}${entry.file ? ` · ${entry.file.bytes} B` : " · unavailable"}`,
						),
					);
				}
				const selected = preview.entries[this.cursor];
				if (selected)
					details.push(
						...(selected.file
							? this.fileDetails(selected.file)
							: [selected.path, selected.reason ?? "Unavailable"]),
					);
				controls = "↑/↓ move · Space select · Enter review · Esc cancel";
			}
			const wrapped = details.flatMap((line) =>
				new Text(theme.fg("muted", line), 0, 0).render(columns),
			);
			this.detailLength = wrapped.length;
			lines.push(
				...wrapped.slice(this.detailOffset, this.detailOffset + DETAIL_ROWS),
			);
			if (wrapped.length > DETAIL_ROWS)
				lines.push(
					theme.fg(
						"muted",
						`Details ${this.detailOffset + 1}–${Math.min(wrapped.length, this.detailOffset + DETAIL_ROWS)}/${wrapped.length} · PgUp/PgDn`,
					),
				);
			lines.push(
				...new Text(theme.fg("muted", controls), 0, 0).render(columns),
			);
		}
		return lines.map((line) => {
			const clipped = truncateToWidth(line, columns, "…");
			return theme.bg(
				"editorSurfaceBg",
				clipped + " ".repeat(Math.max(0, columns - visibleWidth(clipped))),
			);
		});
	}
}
