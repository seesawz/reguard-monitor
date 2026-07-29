import { getOptions } from "./configStore";
import defaultReport from "./defaultReport";
import timedReport from "./timedReport";

/**
 * 上报入口：根据 options.reportType 决定立即上报还是定时批量上报。
 */
export default function reportTracker(params: Record<string, unknown>, url?: string): void {
    const options = getOptions();
    const reportUrl = url ?? options?.requestUrl;

    if (!reportUrl) return;

    if (options?.reportType === "timed") {
        timedReport(params, reportUrl);
    } else {
        defaultReport(params, reportUrl);
    }
}
