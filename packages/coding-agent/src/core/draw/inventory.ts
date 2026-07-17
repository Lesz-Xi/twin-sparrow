/**
 * Pure, browser-free inventory logic for the /draw UI-mockup layer.
 *
 * A rasterized button loses exactly the button-ness that made it worth drawing.
 * The canvas therefore ships a structured inventory of its semantic components
 * alongside the PNG, so the model receives both the image and a typed list.
 *
 * This module owns the human -> model contract and holds no DOM or tldraw
 * dependency, so every branch is testable without a browser.
 */

export const UI_BUTTON_VARIANTS = [
	"primary",
	"secondary",
	"ghost",
	"danger",
] as const;

export type UiButtonVariant = (typeof UI_BUTTON_VARIANTS)[number];

export interface UiButtonEntry {
	readonly kind: "button";
	readonly label: string;
	readonly variant: UiButtonVariant;
	readonly x: number;
	readonly y: number;
}

export interface UiInventory {
	readonly buttons: readonly UiButtonEntry[];
	/** Total buttons before any header-size truncation. */
	readonly total: number;
	/** True when {@link UiInventory.buttons} omits trailing entries. */
	readonly truncated: boolean;
}

/**
 * The base64 header must stay well under Node's 16 KB combined-header ceiling —
 * overflow makes Node reject the whole request and drop the drawing. A button
 * entry serializes to ~60 bytes, so this budget holds ~50 buttons.
 */
export const INVENTORY_HEADER_MAX_BASE64 = 6 * 1024;

/** Loosely-typed shape record, matching what the tldraw editor hands back. */
export interface ShapeLike {
	readonly type?: unknown;
	readonly x?: unknown;
	readonly y?: unknown;
	readonly props?: unknown;
}

function isVariant(value: unknown): value is UiButtonVariant {
	return (
		typeof value === "string" &&
		(UI_BUTTON_VARIANTS as readonly string[]).includes(value)
	);
}

function toFiniteNumber(value: unknown): number {
	return typeof value === "number" && Number.isFinite(value) ? value : 0;
}

/**
 * Walk a page's shapes and extract the UI-button inventory. Unknown shapes and
 * malformed props are ignored — this never throws on hostile input.
 */
export function buildInventory(shapes: readonly ShapeLike[]): UiInventory {
	const buttons: UiButtonEntry[] = [];
	for (const shape of shapes) {
		if (shape?.type !== "ui-button") continue;
		const props =
			shape.props && typeof shape.props === "object"
				? (shape.props as Record<string, unknown>)
				: {};
		const rawLabel = props.label;
		const label =
			typeof rawLabel === "string" && rawLabel.trim().length > 0
				? rawLabel.trim()
				: "Button";
		buttons.push({
			kind: "button",
			label,
			variant: isVariant(props.variant) ? props.variant : "primary",
			x: Math.round(toFiniteNumber(shape.x)),
			y: Math.round(toFiniteNumber(shape.y)),
		});
	}
	// Reading order: top-to-bottom, then left-to-right, so the model sees the
	// components in roughly the order a person would scan them.
	buttons.sort((a, b) => a.y - b.y || a.x - b.x);
	return { buttons, total: buttons.length, truncated: false };
}

function escapeLabel(label: string): string {
	// Keep the block single-line and quote-safe; collapse newlines and escape
	// embedded quotes so one entry can't break the terse comma-joined format.
	return label.replace(/\s+/g, " ").replace(/"/g, '\\"');
}

/**
 * Render the inventory as the terse `components:` block appended to the marker.
 * Returns an empty string when there are no buttons, so plain sketches stay
 * byte-for-byte unchanged and cost no extra tokens.
 */
export function formatInventoryBlock(inventory: UiInventory): string {
	if (inventory.buttons.length === 0) return "";
	const parts = inventory.buttons.map(
		(b) => `Button "${escapeLabel(b.label)}" (${b.variant})`,
	);
	const suffix = inventory.truncated
		? ` (partial — ${inventory.buttons.length} of ${inventory.total} shown)`
		: "";
	return `components: ${parts.join(", ")}${suffix}`;
}

/** UTF-8-safe base64 (labels are Unicode; btoa alone would throw). */
function toBase64(json: string): string {
	return Buffer.from(json, "utf8").toString("base64");
}

function fromBase64(base64: string): string {
	return Buffer.from(base64, "base64").toString("utf8");
}

/**
 * Serialize the inventory to a base64 header value, dropping trailing entries
 * until it fits the budget. Returns `undefined` when there is nothing to send.
 */
export function encodeInventoryHeader(
	inventory: UiInventory,
	maxBase64 = INVENTORY_HEADER_MAX_BASE64,
): string | undefined {
	if (inventory.buttons.length === 0) return undefined;
	let buttons = [...inventory.buttons];
	let truncated = false;
	// Drop from the tail until the encoded value fits the header budget.
	for (;;) {
		const payload = {
			buttons,
			total: inventory.total,
			truncated: truncated || buttons.length < inventory.total,
		};
		const encoded = toBase64(JSON.stringify(payload));
		if (encoded.length <= maxBase64 || buttons.length <= 1) return encoded;
		buttons = buttons.slice(0, buttons.length - 1);
		truncated = true;
	}
}

/**
 * Best-effort decode of the inventory header. Any malformation yields
 * `undefined` rather than throwing — a bad header must never drop the drawing.
 */
export function decodeInventoryHeader(
	value: string | undefined,
	maxBase64 = INVENTORY_HEADER_MAX_BASE64,
): UiInventory | undefined {
	if (!value || value.length > maxBase64) return undefined;
	try {
		const parsed = JSON.parse(fromBase64(value)) as unknown;
		if (!parsed || typeof parsed !== "object") return undefined;
		const record = parsed as Record<string, unknown>;
		if (!Array.isArray(record.buttons)) return undefined;
		const buttons = record.buttons
			.filter(
				(entry): entry is Record<string, unknown> =>
					!!entry && typeof entry === "object",
			)
			.map<UiButtonEntry>((entry) => ({
				kind: "button",
				label:
					typeof entry.label === "string" && entry.label.length > 0
						? entry.label
						: "Button",
				variant: isVariant(entry.variant) ? entry.variant : "primary",
				x: toFiniteNumber(entry.x),
				y: toFiniteNumber(entry.y),
			}));
		const total =
			typeof record.total === "number" && Number.isFinite(record.total)
				? record.total
				: buttons.length;
		return {
			buttons,
			total,
			truncated: record.truncated === true || buttons.length < total,
		};
	} catch {
		return undefined;
	}
}
