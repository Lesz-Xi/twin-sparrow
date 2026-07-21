import { existsSync, mkdirSync, readFileSync, watch } from "fs";
import { homedir } from "os";
import { basename, dirname } from "path";

/**
 * Raw payload written by the iTerm sidecar bridge.
 */
export interface SidecarPayload {
	url: string;
	title: string;
	timestamp: number;
}

/**
 * Enriched context available to the agent.
 */
export interface SidecarContext {
	/** The URL of the active browser tab. */
	url: string;
	/** Page title from the browser. */
	title: string;
	/** Unix timestamp of when the page finished loading. */
	timestamp: number;
	/** Content type classification. */
	type: SidecarContentType;
	/** For YouTube: the 11-char video ID. */
	youtubeVideoId?: string;
	/** For YouTube: fetched transcript text (null when not yet fetched). */
	transcript?: string | null;
	/** Error message if content fetch failed. */
	error?: string;
}

export type SidecarContentType = "youtube" | "article" | "unknown";

type SidecarChangeCallback = (context: SidecarContext | null) => void;

const SIDECAR_DIR = `${homedir()}/.twin-sparrow/agent/sidecar`;
const SIDECAR_FILE = `${SIDECAR_DIR}/current.json`;
const SIDECAR_POLL_INTERVAL_MS = 750;
const YOUTUBE_URL_PATTERN =
	/(?:https?:\/\/)?(?:www\.)?(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/embed\/)([a-zA-Z0-9_-]{11})/;

/**
 * Monitors the iTerm sidecar bridge file for browser URL changes.
 * When a YouTube URL is detected, triggers transcript fetching.
 */
export interface SidecarWatcherOptions {
	readonly sidecarFile?: string;
	readonly pollIntervalMs?: number;
}

export class SidecarWatcher {
	private watcher: ReturnType<typeof watch> | null = null;
	private poller: ReturnType<typeof setInterval> | null = null;
	private current: SidecarContext | null = null;
	private currentSignature: string | null = null;
	private callbacks = new Set<SidecarChangeCallback>();
	private disposed = false;
	private readonly sidecarFile: string;
	private readonly pollIntervalMs: number;

	constructor(options: SidecarWatcherOptions = {}) {
		this.sidecarFile = options.sidecarFile ?? SIDECAR_FILE;
		this.pollIntervalMs = options.pollIntervalMs ?? SIDECAR_POLL_INTERVAL_MS;
	}

	/** Start watching the sidecar file and load the initial state. */
	start(): void {
		if (this.disposed) return;
		this.refreshFromFile();
		if (!this.watcher) {
			this.setupFileWatcher();
		}
		if (!this.poller) {
			this.setupPollFallback();
		}
	}

	/** Stop watching and clean up. */
	stop(): void {
		if (this.watcher) {
			this.watcher.close();
			this.watcher = null;
		}
		if (this.poller) {
			clearInterval(this.poller);
			this.poller = null;
		}
		this.callbacks.clear();
	}

	/** Current sidecar context, or null if no browser content is loaded. */
	getCurrentContext(): SidecarContext | null {
		this.refreshFromFile();
		return this.current;
	}

	/** Register a callback invoked when the sidecar context changes. */
	onChange(callback: SidecarChangeCallback): () => void {
		this.callbacks.add(callback);
		return () => this.callbacks.delete(callback);
	}

	private setupFileWatcher(): void {
		try {
			const dir = dirname(this.sidecarFile);
			const fileName = basename(this.sidecarFile);
			mkdirSync(dir, { recursive: true });
			this.watcher = watch(dir, (_eventType, filename) => {
				if (this.disposed) return;
				if (!filename || filename === fileName) {
					this.refreshFromFile();
				}
			});
		} catch {
			// File watching is best-effort; the poll fallback still refreshes state.
		}
	}

	private setupPollFallback(): void {
		if (this.pollIntervalMs <= 0) return;
		this.poller = setInterval(() => {
			if (!this.disposed) {
				this.refreshFromFile();
			}
		}, this.pollIntervalMs);
	}

	private refreshFromFile(): void {
		try {
			if (!existsSync(this.sidecarFile)) {
				if (this.current || this.currentSignature) {
					this.current = null;
					this.currentSignature = null;
					this.emit(null);
				}
				return;
			}
			const raw = readFileSync(this.sidecarFile, "utf8");
			const parsed: unknown = JSON.parse(raw);
			if (!this.isSidecarPayload(parsed)) return;
			const payload = parsed;
			if (!payload.url) return;
			const signature = this.payloadSignature(payload);
			if (signature === this.currentSignature) return;
			const context = this.buildContext(payload);
			this.currentSignature = signature;
			this.current = context;
			this.emit(context);
			this.fetchContent(context);
		} catch {
			// Malformed JSON, partial writes, or read races are expected while the bridge writes.
		}
	}

	private payloadSignature(payload: SidecarPayload): string {
		return `${payload.url}\u0000${payload.title}\u0000${payload.timestamp}`;
	}

	private isSidecarPayload(value: unknown): value is SidecarPayload {
		if (!value || typeof value !== "object") return false;
		const payload = value as Record<string, unknown>;
		return (
			typeof payload.url === "string" &&
			typeof payload.title === "string" &&
			typeof payload.timestamp === "number"
		);
	}

	private buildContext(payload: SidecarPayload): SidecarContext {
		const type = this.classifyUrl(payload.url);
		const context: SidecarContext = {
			url: payload.url,
			title: payload.title || "",
			timestamp: payload.timestamp || Math.floor(Date.now() / 1000),
			type,
		};
		if (type === "youtube") {
			const match = payload.url.match(YOUTUBE_URL_PATTERN);
			if (match) context.youtubeVideoId = match[1]!;
		}
		return context;
	}

	private classifyUrl(url: string): SidecarContentType {
		if (YOUTUBE_URL_PATTERN.test(url)) return "youtube";
		// Articles: any http/https URL that isn't a known media platform.
		if (/^https?:\/\//.test(url)) return "article";
		return "unknown";
	}

	private async fetchContent(context: SidecarContext): Promise<void> {
		if (context.type === "youtube") {
			await this.fetchYouTubeTranscript(context);
		}
		// Article and unknown types deferred for now.
	}

	private async fetchYouTubeTranscript(context: SidecarContext): Promise<void> {
		if (!context.youtubeVideoId) return;
		const controller = new AbortController();
		const timeout = setTimeout(() => controller.abort(), 8000);
		try {
			// Use YouTube's public caption0 API — no key, no quota.
			// This only works for videos with manually uploaded or auto-generated captions.
			const url = `https://youtubetranscript.com/?server_vid2=${encodeURIComponent(context.youtubeVideoId)}`;
			const response = await fetch(url, { signal: controller.signal });
			if (this.current !== context) return;
			if (!response.ok) {
				context.transcript = null;
				context.error = `Transcript unavailable (HTTP ${response.status})`;
				this.emit(context);
				return;
			}
			const xml = await response.text();
			if (this.current !== context) return;
			const text = this.parseYouTubeTranscriptXml(xml);
			if (text.length < 20) {
				context.transcript = null;
				context.error = "Transcript empty or unavailable for this video";
			} else {
				context.transcript = text;
				context.error = undefined;
			}
			this.emit(context);
		} catch (err) {
			if (this.current !== context) return;
			context.transcript = null;
			context.error = `Transcript fetch failed: ${err instanceof Error ? err.message : String(err)}`;
			this.emit(context);
		} finally {
			clearTimeout(timeout);
		}
	}

	/**
	 * Parse the XML transcript format from youtubetranscript.com.
	 * The API returns: <transcript><text start="..." dur="...">content</text>...</transcript>
	 */
	private parseYouTubeTranscriptXml(xml: string): string {
		const segments: Array<{ start: number; text: string }> = [];
		const textRegex = /<text start="([\d.]+)" dur="[\d.]+">([^<]*)<\/text>/g;
		let match = textRegex.exec(xml);
		while (match !== null) {
			const start = parseFloat(match[1]!);
			const content = match[2]!
				.replace(/&amp;/g, "&")
				.replace(/&lt;/g, "<")
				.replace(/&gt;/g, ">")
				.replace(/&quot;/g, '"')
				.replace(/&#39;/g, "'")
				.trim();
			if (content) segments.push({ start, text: content });
			match = textRegex.exec(xml);
		}
		if (segments.length === 0) return "";
		return segments
			.map((s) => {
				const mins = Math.floor(s.start / 60);
				const secs = Math.floor(s.start % 60)
					.toString()
					.padStart(2, "0");
				return `[${mins}:${secs}] ${s.text}`;
			})
			.join("\n");
	}

	private emit(context: SidecarContext | null): void {
		for (const cb of this.callbacks) {
			try {
				cb(context);
			} catch {
				// Isolate callback failures.
			}
		}
	}
}

/** Singleton instance shared across the agent process. */
export const sidecarWatcher = new SidecarWatcher();
