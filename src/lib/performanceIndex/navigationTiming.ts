import reportTracker from "../../utils/reportTracker";
import { debugLog } from "../../utils/log";

function handleNavigationTiming(): void {
    const performance = window.performance;
    if (!performance || typeof performance.getEntriesByType !== "function") return;

    const perfEntries = performance.getEntriesByType("navigation");
    const timing: PerformanceNavigationTiming | undefined = perfEntries[0] as PerformanceNavigationTiming | undefined;
    if (!timing) return;

    const {
        fetchStart,
        connectStart,
        connectEnd,
        requestStart,
        responseStart,
        responseEnd,
        domInteractive,
        domComplete,
        redirectStart,
        redirectEnd,
        secureConnectionStart,
        domainLookupStart,
        domainLookupEnd,
    } = timing;

    const redirectTime: number = redirectEnd - redirectStart; // 重定向耗时
    const appCache: number = domainLookupStart - fetchStart; // 读取缓存耗时
    const DNSTime: number = domainLookupEnd - domainLookupStart; // DNS 解析耗时
    const connectTime: number = connectEnd - connectStart; // TCP 连接耗时
    const SSLTime: number = secureConnectionStart > 0 ? connectEnd - secureConnectionStart : 0; // SSL 安全连接耗时
    const ttfbTime: number = responseStart - requestStart; // 首字节耗时（原实现误写为 requestStart - requestStart 恒为 0）
    const responseTime: number = responseEnd - responseStart; // 响应接收耗时
    const parseDOMTime: number = domComplete - domInteractive; // DOM 解析耗时
    const timeToInteractive: number = domInteractive - fetchStart; // 首次可交互耗时
    const completeLoadTime: number = timing.loadEventStart - fetchStart; // 完整加载耗时
    const FP: number = responseEnd - fetchStart; // 白屏时间

    // memory 仅有部分浏览器（Chrome）支持
    const memory = (performance as unknown as { memory?: { usedJSHeapSize: number; jsHeapSizeLimit: number } }).memory;
    const memoryUsage: string = memory
        ? ((memory.usedJSHeapSize / memory.jsHeapSizeLimit) * 100).toFixed(2)
        : "unsupported";

    const logData = {
        name: "pagePerformance",
        redirectTime,
        appCache,
        DNSTime,
        connectTime,
        SSLTime,
        ttfbTime,
        responseTime,
        parseDOMTime,
        timeToInteractive,
        completeLoadTime,
        FP,
        memoryUsage,
    };

    // 延迟上报以确保 loadEventStart 等指标已就绪
    setTimeout(() => {
        debugLog("pagePerformance", logData);
        reportTracker(logData);
    }, 3000);
}

export default function performanceIndex(): void {
    if (typeof window === "undefined" || !window.performance) return;

    if (document.readyState === "complete") {
        handleNavigationTiming();
    } else {
        window.addEventListener("load", handleNavigationTiming);
    }
}
