import reportTracker from "../../utils/reportTracker";
import { debugLog } from "../../utils/log";

export default function injectHandleJsError(): void {
    // 监听语法、引用等 JS 错误
    window.addEventListener("error", (event: ErrorEvent) => {
        const reportData = {
            name: "JsError",
            kind: "stability",
            type: "error",
            errorType: "jsError",
            message: event.message,
            fileName: event.filename,
            position: `${event.lineno || 0}:${event.colno || 0}`,
        };
        debugLog("jsError", reportData);
        reportTracker(reportData);
    });

    // 监听未被 catch 的 Promise 错误
    window.addEventListener("unhandledrejection", (event: PromiseRejectionEvent) => {
        const reportData: Record<string, unknown> = {
            name: "JsError",
            kind: "stability",
            type: "error",
            errorType: "promiseError",
            message: "",
            fileName: "",
            position: "",
        };

        const reason = event.reason;
        if (reason instanceof Error) {
            reportData.message = reason.message;
            // fileName/lineNumber/columnNumber 为 Firefox 特有非标准属性
            const firefoxError = reason as Error & {
                fileName?: string;
                lineNumber?: number;
                columnNumber?: number;
            };
            reportData.fileName = firefoxError.fileName || "";
            reportData.position = `${firefoxError.lineNumber || 0}:${firefoxError.columnNumber || 0}`;
        } else {
            reportData.message = typeof reason === "string" ? reason : JSON.stringify(reason);
        }

        debugLog("promiseError", reportData);
        reportTracker(reportData);
    });
}
