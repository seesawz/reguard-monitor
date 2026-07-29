import { getOptions } from "./configStore";

/**
 * 调试日志：仅在 options.debug 开启时输出。
 * 避免生产环境把上报数据打印到控制台。
 */
export function debugLog(...args: unknown[]): void {
    const options = getOptions();
    if (options?.debug) {
        // eslint-disable-next-line no-console
        console.log("[Tracker]", ...args);
    }
}
