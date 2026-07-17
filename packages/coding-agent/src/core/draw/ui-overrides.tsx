import {
	DefaultStylePanel,
	DefaultStylePanelContent,
	DefaultToolbar,
	DefaultToolbarContent,
	StylePanelSection,
	stopEventPropagation,
	type TLComponents,
	type TLUiAssetUrlOverrides,
	type TLUiOverrides,
	TldrawUiMenuItem,
	useEditor,
	useIsToolSelected,
	useStylePanelContext,
	useTools,
	useValue,
} from "tldraw";
import { UI_BUTTON_VARIANTS, type UiButtonVariant } from "./inventory.js";
import {
	UiButtonShapeUtil,
	UiButtonTool,
	UiButtonVariantStyle,
} from "./shapes/ui-button-shape.js";

// Module-scoped so the <Tldraw> object props stay referentially stable across
// renders (tldraw warns that inline objects here force remounts).

export const uiShapeUtils = [UiButtonShapeUtil];
export const uiTools = [UiButtonTool];

const BUTTON_ICON = `data:image/svg+xml,${encodeURIComponent(
	"<svg xmlns='http://www.w3.org/2000/svg' width='24' height='24'><rect x='3' y='8' width='18' height='8' rx='2.5' fill='black'/></svg>",
)}`;

export const uiAssetUrls: TLUiAssetUrlOverrides = {
	icons: { "ui-button": BUTTON_ICON },
};

export const uiOverrides: TLUiOverrides = {
	tools(editor, tools) {
		tools["ui-button"] = {
			id: "ui-button",
			icon: "ui-button",
			label: "Button",
			kbd: "u",
			onSelect() {
				editor.setCurrentTool("ui-button");
			},
		};
		return tools;
	},
};

const VARIANT_LABELS: Record<UiButtonVariant, string> = {
	primary: "Primary",
	secondary: "Secondary",
	ghost: "Ghost",
	danger: "Danger",
};

/**
 * Variant control. Reads the shared style from the panel context; returns null
 * when no shape declaring `UiButtonVariantStyle` is selected, so it appears
 * only for ui-button selections (same null-return pattern as tldraw's own
 * pickers, which is what gives conditional visibility for free).
 */
function UiButtonVariantPicker() {
	const { styles, onValueChange, onHistoryMark } = useStylePanelContext();
	const editor = useEditor();
	const isDark = useValue(
		"variant picker dark mode",
		() => editor.user.getIsDarkMode(),
		[editor],
	);
	const variant = styles.get(UiButtonVariantStyle);
	if (variant === undefined) return null;
	const current = variant.type === "shared" ? variant.value : undefined;
	const activeBg = isDark ? "#f2efe6" : "#2b2b2b";
	const activeFg = isDark ? "#1a1a1a" : "#f6f4ee";
	const idleBorder = isDark ? "#565656" : "#c8c3b6";
	const idleFg = isDark ? "#e8e5db" : "#2b2b2b";
	return (
		<StylePanelSection>
			<div
				style={{
					display: "flex",
					flexWrap: "wrap",
					gap: 4,
					padding: "4px 0",
				}}
			>
				{UI_BUTTON_VARIANTS.map((value) => {
					const active = current === value;
					return (
						<button
							key={value}
							type="button"
							aria-pressed={active}
							// Interactive controls inside the tldraw container must stop
							// pointerdown from reaching the canvas, or the editor treats it
							// as a canvas interaction and the value change is lost.
							onPointerDown={stopEventPropagation}
							onClick={() => {
								onHistoryMark("set ui-button variant");
								onValueChange(UiButtonVariantStyle, value);
							}}
							style={{
								flex: "1 1 auto",
								minWidth: 64,
								padding: "6px 8px",
								borderRadius: 6,
								border: `1px solid ${active ? activeBg : idleBorder}`,
								background: active ? activeBg : "transparent",
								color: active ? activeFg : idleFg,
								fontSize: 12,
								fontWeight: 600,
								cursor: "pointer",
							}}
						>
							{VARIANT_LABELS[value]}
						</button>
					);
				})}
			</div>
		</StylePanelSection>
	);
}

function StylePanel(props: React.ComponentProps<typeof DefaultStylePanel>) {
	return (
		<DefaultStylePanel {...props}>
			<DefaultStylePanelContent />
			<UiButtonVariantPicker />
		</DefaultStylePanel>
	);
}

function Toolbar(props: React.ComponentProps<typeof DefaultToolbar>) {
	const tools = useTools();
	const isSelected = useIsToolSelected(tools["ui-button"]);
	return (
		<DefaultToolbar {...props}>
			<TldrawUiMenuItem {...tools["ui-button"]} isSelected={isSelected} />
			<DefaultToolbarContent />
		</DefaultToolbar>
	);
}

export const uiComponents: TLComponents = {
	StylePanel,
	Toolbar,
};
