import type { ReguardPlugin, ClientApi } from "../../type";
import { EventType } from "../../type";
import { isBrowser, getWindow } from "../../utils/env";
import { logger } from "../../utils/logger";

interface VitalPayload {
    name: string;
    value: number;
    rating: "good" | "needs-improvement" | "poor";
    id?: string;
}

/** 评级阈值（依据 web-vitals 官方建议） */
const THRESHOLDS: Record<string, [number, number]> = {
    LCP: [2500, 4000],
    FID: [100, 300],
    CLS: [0.1, 0.25],
    INP: [200, 500],
    TTFB: [800, 1800],
};

function rating(name: string, value: number): VitalPayload["rating"] {
    const [good, poor] = THRESHOLDS[name] ?? [Infinity, Infinity];
    if (value <= good) return "good";
    if (value <= poor) return "needs-improvement";
    return "poor";
}

/** Web Vitals 插件：采集 LCP / CLS / INP / FID / TTFB（零依赖，基于 PerformanceObserver） */
export function webVitalsPlugin(): ReguardPlugin {
    let observers: PerformanceObserver[] = [];
    let supported = false;

    return {
        name: "webVitals",
        setup(client: ClientApi) {
            const win = getWindow();
            if (!isBrowser() || !win || typeof PerformanceObserver === "undefined") return;
            supported = true;

            observeTTFB(client);
            observeFID(client);
            observeLCP(client);
            observeCLS(client);
            observeINP(client);
        },
        teardown() {
            if (!supported) return;
            observers.forEach((o) => o.disconnect());
            observers = [];
        },
    };

    function report(client: ClientApi, p: VitalPayload): void {
        client.captureEvent({
            type: EventType.WebVital,
            category: "performance",
            level: p.rating === "poor" ? "warning" : "info",
            message: `${p.name}=${p.value.toFixed(2)} (${p.rating})`,
            timestamp: Date.now(),
            data: { name: p.name, value: p.value, rating: p.rating, id: p.id },
        });
    }

    function safeObserve(
        callback: (list: PerformanceObserverEntryList) => void,
        type: string,
        buffered = true
    ): void {
        try {
            const o = new PerformanceObserver(callback);
            o.observe({ type, buffered });
            observers.push(o);
        } catch {
            logger.log(`PerformanceObserver type=${type} 不支持`);
        }
    }

    function observeTTFB(client: ClientApi): void {
        const nav = performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming | undefined;
        if (nav) {
            const value = nav.responseStart - nav.requestStart;
            report(client, { name: "TTFB", value, rating: rating("TTFB", value) });
        }
    }

    function observeFID(client: ClientApi): void {
        safeObserve((list) => {
            const entry = list.getEntries()[0] as PerformanceEventTiming;
            if (!entry) return;
            const value = entry.processingStart - entry.startTime;
            report(client, { name: "FID", value, rating: rating("FID", value) });
        }, "first-input");
    }

    function observeLCP(client: ClientApi): void {
        let lastValue = 0;
        safeObserve((list) => {
            for (const entry of list.getEntries()) {
                lastValue = entry.startTime;
            }
        }, "largest-contentful-paint");
        // 页面隐藏时上报最终 LCP
        const onHide = (): void => {
            if (lastValue > 0) {
                report(client, { name: "LCP", value: lastValue, rating: rating("LCP", lastValue) });
            }
            window.removeEventListener("visibilitychange", onHide);
        };
        window.addEventListener("visibilitychange", onHide, { once: true });
    }

    function observeCLS(client: ClientApi): void {
        let sessionValue = 0;
        let sessionEntries: PerformanceEntry[] = [];
        let lastEntry: PerformanceEntry | null = null;

        safeObserve((list) => {
            for (const entry of list.getEntries()) {
                if (!(entry as LayoutShift).hadRecentInput) {
                    sessionValue += (entry as LayoutShift).value;
                    sessionEntries.push(entry);
                    lastEntry = entry;
                }
            }
        }, "layout-shift");

        const reportCls = (): void => {
            if (sessionValue > 0) {
                report(client, {
                    name: "CLS",
                    value: sessionValue,
                    rating: rating("CLS", sessionValue),
                    id: lastEntry ? String((lastEntry as PerformanceEntry & { id?: string }).id ?? "") : undefined,
                });
            }
            window.removeEventListener("visibilitychange", reportCls);
        };
        window.addEventListener("visibilitychange", reportCls, { once: true });
    }

    function observeINP(client: ClientApi): void {
        let worst = 0;
        const interactions = new Map<number, number>();

        safeObserve((list) => {
            for (const entry of list.getEntries()) {
                const t = entry as PerformanceEventTiming;
                const id = t.interactionId;
                if (!id) continue;
                const duration = t.duration;
                const prev = interactions.get(id) ?? 0;
                interactions.set(id, Math.max(prev, duration));
            }
            // INP = 所有交互中最长的（简化：取最大交互时长）
            for (const d of interactions.values()) {
                if (d > worst) worst = d;
            }
        }, "event");

        const onHide = (): void => {
            if (worst > 0) {
                report(client, { name: "INP", value: worst, rating: rating("INP", worst) });
            }
            window.removeEventListener("visibilitychange", onHide);
        };
        window.addEventListener("visibilitychange", onHide, { once: true });
    }
}

/** 扩展 PerformanceEntry 类型（部分浏览器支持） */
interface LayoutShift extends PerformanceEntry {
    value: number;
    hadRecentInput: boolean;
}
interface PerformanceEventTiming extends PerformanceEntry {
    processingStart: number;
    duration: number;
    interactionId: number;
}
