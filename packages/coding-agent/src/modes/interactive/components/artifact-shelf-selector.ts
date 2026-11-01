import {
	type Component,
	matchesKey,
	truncateToWidth,
	visibleWidth,
} from "@twin-sparrow/tui";
import { artifactShelf } from "../../../core/native-artifacts/store.js";
import {
	isArtifactControl,
	type NativeArtifact,
} from "../../../core/native-artifacts/types.js";
import { theme } from "../theme/theme.js";

type View =
	| { readonly kind: "folder" | "group"; readonly project: string }
	| { readonly kind: "all" };
type Row =
	| {
			readonly kind: "group";
			readonly project: string;
			readonly label: string;
			readonly count: number;
	  }
	| { readonly kind: "artifact"; readonly entry: NativeArtifact };
export interface ArtifactShelfSelectorOptions {
	readonly cwd: string;
	readonly entries: readonly NativeArtifact[];
	readonly issues?: readonly string[];
	readonly invalidate: () => void;
	readonly close: () => void;
	readonly open: (entry: NativeArtifact, signal: AbortSignal) => Promise<void>;
	readonly attach: (
		entry: NativeArtifact,
		signal: AbortSignal,
	) => Promise<void>;
	readonly copy: (reference: string) => Promise<void>;
	readonly projectExists: (project: string) => boolean;
	readonly now?: () => number;
}
const plain = (value: string): string =>
	Array.from(value)
		.map((character) => (isArtifactControl(character) ? " " : character))
		.join("")
		.replace(/\s+/g, " ");
export class ArtifactShelfSelector implements Component {
	private view: View;
	private filter = "";
	private filtering = false;
	private selected = 0;
	private help = false;
	private notice = "";
	private busy = false;
	private closed = false;
	private readonly controller = new AbortController();
	constructor(private readonly options: ArtifactShelfSelectorOptions) {
		this.view = { kind: "folder", project: options.cwd };
		const rows = this.rows();
		const own = rows.findIndex((row) => row.kind === "artifact");
		this.selected = Math.max(0, own);
	}
	invalidate(): void {}
	private rows(): readonly Row[] {
		let rows: Row[];
		if (this.view.kind === "all") {
			const groups = new Map<string, number>();
			for (const entry of this.options.entries)
				groups.set(entry.project, (groups.get(entry.project) ?? 0) + 1);
			rows = [...groups].map(([project, count]) => ({
				kind: "group",
				project,
				label: project,
				count,
			}));
		} else {
			const shelf = artifactShelf(this.view.project, this.options.entries);
			rows = [
				...shelf.groups.map((group): Row => ({ kind: "group", ...group })),
				...shelf.own.map((entry): Row => ({ kind: "artifact", entry })),
			];
		}
		const query = this.filter.toLocaleLowerCase();
		return query
			? rows.filter((row) =>
					(row.kind === "group"
						? row.label
						: `${row.entry.title} ${row.entry.id}`
					)
						.toLocaleLowerCase()
						.includes(query),
				)
			: rows;
	}
	private close(): void {
		this.closed = true;
		this.controller.abort();
		this.options.close();
	}
	handleInput(data: string): void {
		if (this.closed) return;
		if (matchesKey(data, "escape") || matchesKey(data, "ctrl+c")) {
			if (this.filtering) {
				this.filtering = false;
				this.filter = "";
				this.selected = 0;
				this.options.invalidate();
			} else this.close();
			return;
		}
		if (this.busy) return;
		if (matchesKey(data, "up") || matchesKey(data, "down")) {
			const count = this.rows().length;
			this.selected = count
				? (this.selected + (matchesKey(data, "up") ? -1 : 1) + count) % count
				: 0;
		} else if (matchesKey(data, "left") && !this.filtering) {
			this.view =
				this.view.kind === "group"
					? { kind: "folder", project: this.options.cwd }
					: this.view.kind === "folder"
						? { kind: "all" }
						: { kind: "folder", project: this.options.cwd };
			this.selected = 0;
			this.filter = "";
		} else if (this.filtering) {
			if (matchesKey(data, "enter")) this.filtering = false;
			else if (matchesKey(data, "backspace") || matchesKey(data, "delete"))
				this.filter = Array.from(this.filter).slice(0, -1).join("");
			else if (!Array.from(data).some(isArtifactControl))
				this.filter = (this.filter + data).slice(0, 160);
			this.selected = 0;
		} else if (data === "/") this.filtering = true;
		else if (data === "?") this.help = !this.help;
		else {
			const row = this.rows()[this.selected];
			if (
				row?.kind === "group" &&
				(matchesKey(data, "enter") || matchesKey(data, "right"))
			) {
				this.view = { kind: "group", project: row.project };
				this.selected = 0;
				this.filter = "";
			} else if (
				row?.kind === "artifact" &&
				(data === "o" || data === "c" || matchesKey(data, "enter"))
			) {
				const operation =
					data === "o" ? "open" : data === "c" ? "copy" : "attach";
				void this.act(row.entry, operation);
			} else if (!Array.from(data).some(isArtifactControl) && data.length) {
				this.filtering = true;
				this.filter = data.slice(0, 160);
				this.selected = 0;
			}
		}
		this.options.invalidate();
	}
	private async act(
		entry: NativeArtifact,
		action: "open" | "copy" | "attach",
	): Promise<void> {
		this.busy = true;
		this.notice = "Preparing saved revision…";
		this.options.invalidate();
		try {
			if (action === "copy")
				await this.options.copy(`native-artifact:${entry.id}@${entry.head}`);
			else await this.options[action](entry, this.controller.signal);
			if (this.closed) return;
			if (action === "attach") {
				this.close();
				return;
			}
			this.notice =
				action === "open"
					? "Source inspection opened · active rendering blocked"
					: "Copied native reference · not a public link";
		} catch (error) {
			if (!this.closed)
				this.notice =
					error instanceof Error
						? error.message
						: "Artifact action failed. Source retained.";
		} finally {
			this.busy = false;
			this.options.invalidate();
		}
	}
	render(width: number): string[] {
		const columns = Math.max(1, Math.floor(width));
		const scope =
			this.view.kind === "all" ? "all projects" : plain(this.view.project);
		const heading =
			this.filtering || this.filter
				? `Artifacts  /${plain(this.filter)}`
				: `Artifacts  ${scope}`;
		const scopeKey = this.view.kind === "folder" ? "← all projects" : "← back";
		const budget = Math.max(1, columns - visibleWidth(scopeKey) - 2);
		const left = truncateToWidth(heading, budget, "…");
		const header =
			theme.fg("text", left) +
			theme.fg(
				"dim",
				" ".repeat(
					Math.max(1, columns - visibleWidth(left) - visibleWidth(scopeKey)),
				) + scopeKey,
			);
		const lines = [truncateToWidth(header, columns), ""];
		const rows = this.rows();
		this.selected = Math.min(this.selected, Math.max(0, rows.length - 1));
		const start = Math.max(0, this.selected - 8);
		for (const [index, row] of rows.slice(start, start + 10).entries()) {
			const selected = index + start === this.selected;
			const prefix = selected ? "▸ " : "  ";
			const keys = selected
				? this.help
					? " ↑↓ select · ← scope · / filter · c copy · Esc close"
					: row.kind === "group"
						? " ↵ enter · ← scope"
						: " o source · ↵ attach · ?"
				: "";
			let title: string;
			let metadata: string;
			if (row.kind === "group") {
				title = plain(row.label);
				metadata = `  ${row.count}${this.options.projectExists(row.project) ? "" : " · missing folder"}`;
			} else {
				title = plain(row.entry.title);
				const elapsed = Math.max(
					0,
					(this.options.now?.() ?? Date.now()) -
						Date.parse(row.entry.updatedAt),
				);
				const age =
					elapsed < 60_000
						? "now"
						: elapsed < 3_600_000
							? `${Math.floor(elapsed / 60_000)}m ago`
							: elapsed < 86_400_000
								? `${Math.floor(elapsed / 3_600_000)}h ago`
								: `${Math.floor(elapsed / 86_400_000)}d ago`;
				metadata = `  ${age}${columns >= 100 ? ` · from ${plain(row.entry.origin.sessionId ?? "unrecorded thread").slice(0, 22)}` : ""}`;
			}
			const budget = Math.max(
				1,
				columns - visibleWidth(prefix + metadata + keys),
			);
			const body = `${prefix}${truncateToWidth(title, budget, "…")}`;
			const text = `${selected ? theme.bold(theme.fg("text", body)) : theme.fg(row.kind === "group" ? "muted" : "text", body)}${theme.fg("dim", metadata + keys)}`;
			lines.push(
				selected
					? theme.bg("selectedBg", truncateToWidth(text, columns, "…", true))
					: truncateToWidth(text, columns),
			);
		}
		if (!rows.length)
			lines.push(
				theme.fg(
					"dim",
					this.filter
						? "  No matching artifacts."
						: "  Nothing made here yet. Create an artifact in conversation.",
				),
			);
		if (this.notice) lines.push("", theme.fg("dim", plain(this.notice)));
		if (this.options.issues?.length)
			lines.push(
				"",
				theme.fg(
					"dim",
					`${this.options.issues.length} unreadable record(s); source retained. ${plain(this.options.issues[0])}`,
				),
			);
		return lines.map((line) => truncateToWidth(line, columns));
	}
}
