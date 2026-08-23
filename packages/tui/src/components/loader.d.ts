import type { TUI } from "../tui.js";
import { Text } from "./text.js";
export type LoaderOptions = {
    /** Spinner / morph frames. Defaults to braille spinner. */
    frames?: readonly string[];
    /** Frame cadence in ms. Defaults to 80. */
    intervalMs?: number;
    /**
     * Animate trailing `...` on the message (Working. → Working.. → Working...).
     * Defaults to true when the message contains an ellipsis.
     */
    animateDots?: boolean;
    /** Cadence for each ellipsis step in ms. Defaults to ~420. */
    dotIntervalMs?: number;
};
/**
 * Loader component that cycles frames on an interval.
 * Default: braille spinner @ 80ms. Pass frames/intervalMs for custom morphs.
 * Optional trailing-dot animation on messages that contain `...`.
 */
export declare class Loader extends Text {
    private spinnerColorFn;
    private messageColorFn;
    private message;
    private frames;
    private intervalMs;
    private currentFrame;
    private intervalId;
    private ui;
    private animateDots;
    private dotsEveryN;
    private currentDot;
    private tickCount;
    private messagePrefix;
    private messageSuffix;
    private lastPaintedLine;
    constructor(ui: TUI, spinnerColorFn: (str: string) => string, messageColorFn: (str: string) => string, message?: string, options?: LoaderOptions);
    render(width: number): string[];
    start(): void;
    stop(): void;
    setMessage(message: string): void;
    private formatMessage;
    private updateDisplay;
}
//# sourceMappingURL=loader.d.ts.map