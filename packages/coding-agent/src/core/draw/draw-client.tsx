import { createRoot } from "react-dom/client";
import { type Editor, react, Tldraw } from "tldraw";
import "tldraw/tldraw.css";
import "./draw-client.css";
import { buildInventory, encodeInventoryHeader } from "./inventory.js";
import {
	uiAssetUrls,
	uiComponents,
	uiOverrides,
	uiShapeUtils,
	uiTools,
} from "./ui-overrides.js";

declare global {
	interface Window {
		__TWIN_DRAW_TOKEN__: string;
	}
}

let editor: Editor | undefined;
let submitting = false;
const button = document.querySelector<HTMLButtonElement>("#submit");
const themeToggle =
	document.querySelector<HTMLButtonElement>("#theme-toggle");

function updateButton(): void {
	if (!button) return;
	button.disabled = !editor || submitting;
	button.textContent = submitting ? "Attaching…" : "Attach sketch";
}

/**
 * Flip the tldraw color scheme between light and dark. The scheme is a tldraw
 * user preference that themes the canvas; the reactive effect below mirrors it
 * onto the page chrome (submit + toggle buttons) via a data-theme attribute.
 */
function toggleTheme(): void {
	if (!editor) return;
	const dark = editor.user.getIsDarkMode();
	editor.user.updateUserPreferences({ colorScheme: dark ? "light" : "dark" });
}

themeToggle?.addEventListener("click", toggleTheme);

async function submit(): Promise<void> {
	if (!editor || submitting) return;
	const shapeIds = [...editor.getCurrentPageShapeIds()];
	if (shapeIds.length === 0) {
		button?.setAttribute("data-state", "error");
		return;
	}
	submitting = true;
	updateButton();
	try {
		await editor.fonts?.loadRequiredFontsForCurrentPage(
			editor.options.maxFontsToLoadBeforeRender,
		);
		const image = await editor.toImage(shapeIds, {
			format: "png",
			background: true,
			padding: 48,
			scale: 2,
		});
		if (!image?.blob) throw new Error("Could not render sketch.");
		const headers: Record<string, string> = { "Content-Type": "image/png" };
		const inventoryHeader = encodeInventoryHeader(
			buildInventory(shapeIds.map((id) => editor.getShape(id) ?? {})),
		);
		if (inventoryHeader) headers["X-Twin-Draw-Inventory"] = inventoryHeader;
		const response = await fetch(
			`/submit?token=${encodeURIComponent(window.__TWIN_DRAW_TOKEN__)}`,
			{
				method: "POST",
				headers,
				body: image.blob,
			},
		);
		if (!response.ok) throw new Error("Twin-Sparrow rejected the sketch.");
		button?.setAttribute("data-state", "attached");
	} catch (error) {
		console.error(error);
		button?.setAttribute("data-state", "error");
	} finally {
		submitting = false;
		updateButton();
	}
}

button?.addEventListener("click", () => void submit());

const root = document.querySelector("#root");
if (!root) {
	throw new Error("Sketch root is missing.");
}

createRoot(root).render(
	<Tldraw
		persistenceKey="twin-sparrow-draw"
		autoFocus
		shapeUtils={uiShapeUtils}
		tools={uiTools}
		overrides={uiOverrides}
		components={uiComponents}
		assetUrls={uiAssetUrls}
		onMount={(mountedEditor) => {
			editor = mountedEditor;
			updateButton();
			// Mirror the canvas theme onto the page chrome, reactively — this also
			// tracks 'system' scheme changes, not just explicit toggles.
			const stopThemeSync = react("sync page theme", () => {
				const dark = mountedEditor.user.getIsDarkMode();
				document.documentElement.dataset.theme = dark ? "dark" : "light";
				if (themeToggle) {
					themeToggle.textContent = dark ? "☀" : "☾";
					themeToggle.title = dark ? "Switch to light mode" : "Switch to dark mode";
				}
			});
			return () => {
				stopThemeSync();
				editor = undefined;
				updateButton();
			};
		}}
	/>,
);
