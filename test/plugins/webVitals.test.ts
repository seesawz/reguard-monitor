import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { webVitalsPlugin } from "../../src/plugins/performance/webVitals";
import { resolveOptions } from "../../src/core/config";
import { EventType } from "../../src/type";

function createMockClient() {
    const events: any[] = [];
    const crumbs: any[] = [];
    const client = {
        captureEvent: (e: any) => { events.push(e); },
        captureMessage: (m: string, l?: any) => { events.push({ type: "custom", category: "system", level: l ?? "info", message: m, timestamp: Date.now() }); },
        addBreadcrumb: (c: any) => { crumbs.push(c); },
        setUser: vi.fn(), setTag: vi.fn(), setRelease: vi.fn(),
        getSession: () => null,
        options: resolveOptions({ url: "x" }),
    };
    return Object.assign(client, { _events: events, _crumbs: crumbs });
}

/** Controllable PerformanceObserver: stores callbacks so tests can trigger entries. */
class ControllablePO {
    static instances: ControllablePO[] = [];
    cb: (list: PerformanceObserverEntryList) => void;
    type = "";
    disconnected = false;
    constructor(cb: (list: PerformanceObserverEntryList) => void) {
        this.cb = cb;
        ControllablePO.instances.push(this);
    }
    observe(options: PerformanceObserverInit): void {
        this.type = (options as any).type ?? "";
    }
    disconnect(): void {
        this.disconnected = true;
    }
    takeRecords(): PerformanceEntry[] {
        return [];
    }
    static reset(): void {
        ControllablePO.instances = [];
    }
}

function triggerEntries(type: string, entries: any[]): void {
    for (const inst of ControllablePO.instances) {
        if (inst.type === type) {
            inst.cb({ getEntries: () => entries } as any);
        }
    }
}

describe("webVitalsPlugin", () => {
    let client: any;

    beforeEach(() => {
        client = createMockClient();
        ControllablePO.reset();
    });

    afterEach(() => {
        vi.unstubAllGlobals();
        ControllablePO.reset();
    });

    it("setup does not throw", () => {
        vi.spyOn(performance, "getEntriesByType").mockReturnValue([] as any);
        const plugin = webVitalsPlugin();
        expect(() => plugin.setup(client)).not.toThrow();
        plugin.teardown();
    });

    it("TTFB: reported immediately from navigation timing entry", () => {
        vi.spyOn(performance, "getEntriesByType").mockReturnValue([
            { requestStart: 100, responseStart: 300 } as any,
        ]);
        const plugin = webVitalsPlugin();
        plugin.setup(client);

        expect(client._events).toHaveLength(1);
        const ev = client._events[0];
        expect(ev.type).toBe(EventType.WebVital);
        expect(ev.category).toBe("performance");
        expect(ev.data.name).toBe("TTFB");
        expect(ev.data.value).toBe(200);
        expect(ev.data.rating).toBe("good");
        plugin.teardown();
    });

    it("LCP: reported on visibilitychange with rating", () => {
        vi.spyOn(performance, "getEntriesByType").mockReturnValue([] as any);
        vi.stubGlobal("PerformanceObserver", ControllablePO);

        const plugin = webVitalsPlugin();
        plugin.setup(client);

        triggerEntries("largest-contentful-paint", [{ startTime: 2500 }]);
        window.dispatchEvent(new Event("visibilitychange"));

        const lcp = client._events.find((e: any) => e.data.name === "LCP");
        expect(lcp).toBeDefined();
        expect(lcp.type).toBe(EventType.WebVital);
        expect(lcp.data.value).toBe(2500);
        expect(lcp.data.rating).toBe("good");
        plugin.teardown();
    });

    it("LCP: poor rating when value exceeds threshold", () => {
        vi.spyOn(performance, "getEntriesByType").mockReturnValue([] as any);
        vi.stubGlobal("PerformanceObserver", ControllablePO);

        const plugin = webVitalsPlugin();
        plugin.setup(client);

        triggerEntries("largest-contentful-paint", [{ startTime: 5000 }]);
        window.dispatchEvent(new Event("visibilitychange"));

        const lcp = client._events.find((e: any) => e.data.name === "LCP");
        expect(lcp.data.rating).toBe("poor");
        expect(lcp.level).toBe("warning");
        plugin.teardown();
    });

    it("CLS: reported on visibilitychange with rating", () => {
        vi.spyOn(performance, "getEntriesByType").mockReturnValue([] as any);
        vi.stubGlobal("PerformanceObserver", ControllablePO);

        const plugin = webVitalsPlugin();
        plugin.setup(client);

        triggerEntries("layout-shift", [
            { value: 0.15, hadRecentInput: false } as any,
        ]);
        window.dispatchEvent(new Event("visibilitychange"));

        const cls = client._events.find((e: any) => e.data.name === "CLS");
        expect(cls).toBeDefined();
        expect(cls.type).toBe(EventType.WebVital);
        expect(cls.data.value).toBe(0.15);
        expect(cls.data.rating).toBe("needs-improvement");
        plugin.teardown();
    });

    it("INP: reported on visibilitychange with rating", () => {
        vi.spyOn(performance, "getEntriesByType").mockReturnValue([] as any);
        vi.stubGlobal("PerformanceObserver", ControllablePO);

        const plugin = webVitalsPlugin();
        plugin.setup(client);

        triggerEntries("event", [
            { interactionId: 1, duration: 300, startTime: 0, processingStart: 0 } as any,
        ]);
        window.dispatchEvent(new Event("visibilitychange"));

        const inp = client._events.find((e: any) => e.data.name === "INP");
        expect(inp).toBeDefined();
        expect(inp.type).toBe(EventType.WebVital);
        expect(inp.data.value).toBe(300);
        expect(inp.data.rating).toBe("needs-improvement");
        plugin.teardown();
    });

    it("FID: reported immediately on first-input entry", () => {
        vi.spyOn(performance, "getEntriesByType").mockReturnValue([] as any);
        vi.stubGlobal("PerformanceObserver", ControllablePO);

        const plugin = webVitalsPlugin();
        plugin.setup(client);

        triggerEntries("first-input", [
            { startTime: 0, processingStart: 50 } as any,
        ]);

        const fid = client._events.find((e: any) => e.data.name === "FID");
        expect(fid).toBeDefined();
        expect(fid.type).toBe(EventType.WebVital);
        expect(fid.data.value).toBe(50);
        expect(fid.data.rating).toBe("good");
        plugin.teardown();
    });

    it("teardown disconnects all observers", () => {
        vi.spyOn(performance, "getEntriesByType").mockReturnValue([] as any);
        vi.stubGlobal("PerformanceObserver", ControllablePO);

        const plugin = webVitalsPlugin();
        plugin.setup(client);

        expect(ControllablePO.instances.length).toBeGreaterThan(0);
        plugin.teardown();

        for (const inst of ControllablePO.instances) {
            expect(inst.disconnected).toBe(true);
        }
    });
});
