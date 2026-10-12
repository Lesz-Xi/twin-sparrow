import { createShapeId, type TLShape } from "tldraw";
import { describe, expect, it } from "vitest";
import { UI_BUTTON_VARIANTS } from "../src/core/draw/inventory.js";
import {
	UiButtonShapeUtil,
	UiButtonTool,
	UiButtonVariantStyle,
} from "../src/core/draw/shapes/ui-button-shape.tsx";

describe("Draw custom-button SDK contract", () => {
	it("keeps the persisted identifiers and default props unchanged", () => {
		expect(UiButtonVariantStyle.id).toBe("twin:ui-button-variant");
		expect(UiButtonShapeUtil.type).toBe("ui-button");
		expect(UiButtonTool.id).toBe("ui-button");
		expect(UiButtonShapeUtil.prototype.getDefaultProps()).toEqual({
			w: 132,
			h: 44,
			label: "Button",
			variant: "primary",
		});
	});

	it.each(UI_BUTTON_VARIANTS)(
		"validates variant %s through the installed SDK",
		(variant) => {
			expect(UiButtonVariantStyle.validate(variant)).toBe(variant);
			expect(UiButtonShapeUtil.props.variant.validate(variant)).toBe(variant);
		},
	);

	it("rejects unsupported variants rather than widening the SDK validator", () => {
		expect(() => UiButtonVariantStyle.validate("unsupported")).toThrow();
		expect(() => UiButtonShapeUtil.props.variant.validate(null)).toThrow();
	});

	it("includes ui-button in the SDK shape union with precise props", () => {
		// Assignment is a compile-time regression for the SDK module augmentation.
		const shape: Pick<TLShape<"ui-button">, "id" | "type" | "props"> = {
			id: createShapeId("button-contract"),
			type: "ui-button",
			props: { w: 132, h: 44, label: "Button", variant: "primary" },
		};
		expect(shape.type).toBe("ui-button");
		expect(UiButtonShapeUtil.props.w.validate(shape.props.w)).toBe(132);
		expect(UiButtonShapeUtil.props.label.validate(shape.props.label)).toBe(
			"Button",
		);
	});
});
