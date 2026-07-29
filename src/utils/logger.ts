import { isBrowser } from "./env";

/** 调试日志：仅在 debug 模式下输出，避免污染生产控制台 */
export class Logger {
    private debug: boolean;

    constructor(debug = false) {
        this.debug = debug;
    }

    setDebug(debug: boolean): void {
        this.debug = debug;
    }

    log(...args: unknown[]): void {
        if (this.debug && isBrowser()) {
            // eslint-disable-next-line no-console
            console.log("%c[Reguard]", "color:#3b82f6;font-weight:bold", ...args);
        }
    }

    warn(...args: unknown[]): void {
        if (this.debug && isBrowser()) {
            // eslint-disable-next-line no-console
            console.warn("[Reguard]", ...args);
        }
    }

    error(...args: unknown[]): void {
        // error 始终输出，便于定位 SDK 自身问题
        if (isBrowser()) {
            // eslint-disable-next-line no-console
            console.error("[Reguard]", ...args);
        }
    }
}

export const logger = new Logger(false);
