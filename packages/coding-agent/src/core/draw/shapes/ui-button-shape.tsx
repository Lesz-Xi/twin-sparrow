import {
	BaseBoxShapeTool,
	BaseBoxShapeUtil,
	createShapePropsMigrationSequence,
	type Geometry2d,
	HTMLContainer,
	type RecordProps,
	Rectangle2d,
	StyleProp,
	T,
	type TLShape,
	useEditor,
	useValue,
} from "tldraw";
import { UI_BUTTON_VARIANTS, type UiButtonVariant } from "../inventory.js";

/**
 * Variant is a tldraw StyleProp so it participates in the style panel and is
 * sticky across newly-created shapes. The id is a **frozen contract** — once a
 * `ui-button` persists in IndexedDB, changing this id orphans old shapes.
 */
export const UiButtonVariantStyle = StyleProp.defineEnum<
	typeof UI_BUTTON_VARIANTS
>("twin:ui-button-variant", {
	defaultValue: "primary",
	values: UI_BUTTON_VARIANTS,
});

export interface UiButtonProps {
	w: number;
	h: number;
	label: string;
	variant: UiButtonVariant;
}

// The installed SDK derives box-shape and tool unions from this public map.
// Preserve the persisted shape identifier and schema rather than widening them.
declare module "@tldraw/tlschema" {
	interface TLGlobalShapePropsMap {
		"ui-button": UiButtonProps;
	}
}

export type TLUiButtonShape = TLShape<"ui-button">;

/**
 * Migration scaffold. Empty for v1, but shipped now so any later change to the
 * prop schema has a versioned home instead of silently dropping old shapes.
 */
export const uiButtonMigrations = createShapePropsMigrationSequence({
	sequence: [],
});

interface VariantStyle {
	readonly background: string;
	readonly color: string;
	readonly border: string;
}

/**
 * Self-contained light/dark palettes so the rasterized PNG reads as a real UI
 * button in either theme. Selected reactively from the editor's dark-mode state.
 */
const VARIANT_STYLES_LIGHT: Record<UiButtonVariant, VariantStyle> = {
	primary: { background: "#2b2b2b", color: "#f6f4ee", border: "#2b2b2b" },
	secondary: { background: "#e9e6de", color: "#2b2b2b", border: "#c8c3b6" },
	ghost: { background: "transparent", color: "#2b2b2b", border: "#c8c3b6" },
	danger: { background: "#8b3a2f", color: "#f6f4ee", border: "#8b3a2f" },
};

const VARIANT_STYLES_DARK: Record<UiButtonVariant, VariantStyle> = {
	primary: { background: "#f2efe6", color: "#1a1a1a", border: "#f2efe6" },
	secondary: { background: "#3a3a3a", color: "#f0ede4", border: "#565656" },
	ghost: { background: "transparent", color: "#e8e5db", border: "#565656" },
	danger: { background: "#c0503f", color: "#1a1a1a", border: "#c0503f" },
};

export class UiButtonShapeUtil extends BaseBoxShapeUtil<TLUiButtonShape> {
	static override type = "ui-button" as const;

	static override props: RecordProps<TLUiButtonShape> = {
		w: T.number,
		h: T.number,
		label: T.string,
		variant: UiButtonVariantStyle,
	};

	static override migrations = uiButtonMigrations;

	override canEdit() {
		return true;
	}

	override getDefaultProps(): UiButtonProps {
		return { w: 132, h: 44, label: "Button", variant: "primary" };
	}

	override getGeometry(shape: TLUiButtonShape): Geometry2d {
		return new Rectangle2d({
			width: shape.props.w,
			height: shape.props.h,
			isFilled: true,
		});
	}

	override component(shape: TLUiButtonShape) {
		// eslint-disable-next-line react-hooks/rules-of-hooks -- component() is a render fn
		const editor = useEditor();
		const isDark = useValue(
			"ui-button dark mode",
			() => editor.user.getIsDarkMode(),
			[editor],
		);
		const palette = isDark ? VARIANT_STYLES_DARK : VARIANT_STYLES_LIGHT;
		const style = palette[shape.props.variant] ?? palette.primary;
		return (
			<HTMLContainer
				id={shape.id}
				style={{
					display: "flex",
					alignItems: "center",
					justifyContent: "center",
					width: shape.props.w,
					height: shape.props.h,
					boxSizing: "border-box",
					padding: "0 16px",
					borderRadius: 8,
					border: `1.5px solid ${style.border}`,
					background: style.background,
					color: style.color,
					fontFamily:
						"ui-sans-serif, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif",
					fontSize: 15,
					fontWeight: 600,
					letterSpacing: "0.01em",
					lineHeight: 1,
					textAlign: "center",
					overflow: "hidden",
					whiteSpace: "nowrap",
					textOverflow: "ellipsis",
					pointerEvents: "all",
					userSelect: "none",
				}}
			>
				{shape.props.label}
			</HTMLContainer>
		);
	}

	override indicator(shape: TLUiButtonShape) {
		return <rect width={shape.props.w} height={shape.props.h} rx={8} ry={8} />;
	}
}

/**
 * Drag- or click-to-place tool. Extending BaseBoxShapeTool gives us the box
 * placement interaction (drag for a sized button, click for the default size)
 * for free; we only add "return to select after placing."
 */
export class UiButtonTool extends BaseBoxShapeTool {
	static override id = "ui-button";
	static override initial = "idle";
	override shapeType = "ui-button" as const;

	override onCreate(shape: TLShape | null): void {
		this.editor.setCurrentTool("select");
		if (shape) this.editor.setSelectedShapes([shape.id]);
	}
}
