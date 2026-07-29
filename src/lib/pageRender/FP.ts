import reportTracker from "../../utils/reportTracker";
import { debugLog } from "../../utils/log";

/** 监听首次绘制（FP），可选监听首次内容绘制（FCP） */
export default function FPTracker(FCP?: boolean): void {
    const observer = new PerformanceObserver((list) => {
        for (const entry of list.getEntries()) {
            if (entry.name === "first-paint") {
                debugLog("FPtime", entry.startTime);
                reportTracker({ name: "FP", FPtime: entry.startTime });
            }
            if (FCP === true && entry.name === "first-contentful-paint") {
                debugLog("FCPtime", entry.startTime);
                reportTracker({ name: "FCP", FCPtime: entry.startTime });
            }
        }
    });
    observer.observe({ type: "paint", buffered: true });
}
