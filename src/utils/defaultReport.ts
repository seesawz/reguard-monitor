import { getOptions } from "./configStore";
import { debugLog } from "./log";

/** 运行时环境能力检测（懒执行，避免 SSR 阶段直接访问 navigator） */
function canUseSendBeacon(): boolean {
    return typeof navigator !== "undefined" && typeof navigator.sendBeacon === "function";
}

/**
 * 立即上报：优先使用 sendBeacon（页面卸载时也能发出），降级为 Image 打点。
 */
export type ReportPayload = Record<string, unknown> | Record<string, unknown>[];

/**
 * 立即上报：优先使用 sendBeacon（页面卸载时也能发出），降级为 Image 打点。
 * 支持单条数据或批量数组（定时上报时会传入数组）。
 */
export default function defaultReport(params: ReportPayload, url?: string): void {
    const options = getOptions();
    const reportUrl = url ?? options?.requestUrl;

    if (!reportUrl) {
        debugLog("上报失败：未配置 requestUrl", params);
        return;
    }

    const data = Object.assign(
        params,
        { uuid: options?.uuid, sdkVersion: options?.sdkVersion },
        { reportTime: Date.now() }
    );

    debugLog(data);

    if (canUseSendBeacon()) {
        const blob = new Blob([JSON.stringify(data)], { type: "application/x-www-form-urlencoded" });
        navigator.sendBeacon(reportUrl, blob);
    } else if (typeof Image !== "undefined") {
        // 降级：使用 1x1 图片打点，兼容性最好
        const img = new Image();
        img.src = `${reportUrl}?data=${encodeURIComponent(JSON.stringify(data))}`;
    }
}
