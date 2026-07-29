import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { pvPlugin } from "../../src/plugins/behavior/pv";
import { EventType } from "../../src/type";
import { resolveOptions } from "../../src/core/config";
import type { ClientApi } from "../../src/type";

function createMockClient() {
    const events: Array<Record<string, unknown>> = [];
    const client = {
        captureEvent: (e: Record<string, unknown>) => {
            events.push(e);
        },
        captureMessage: (m: string, l?: "info" | "warning" | "error") =>
            void events.push({ type: EventType.Custom, message: m, level: l ?? "info" }),
        addBreadcrumb: vi.fn(),
        setUser: vi.fn(),
        setTag: vi.fn(),
        setRelease: vi.fn(),
        getSession: () => null,
        options: resolveOptions({ url: "x" }),
    };
    return Object.assign(client as unknown as ClientApi, { _events: events });
}

describe("pvPlugin", () => {
    let client: ReturnType<typeof createMockClient>;

    beforeEach(() => {
        client = createMockClient();
    });

    it("setup 立即上报一次初始 PV", () => {
        const plugin = pvPlugin();
        plugin.setup(client);
        const pv = (client._events as Array<Record<string, unknown>>).filter((e) => e.type === EventType.PV);
        expect(pv.length).toBe(1);
        expect(pv[0].category).toBe("behavior");
        expect((pv[0].data as Record<string, unknown>).pageUrl).toBe(window.location.href);
    });

    it("history 模式：pushState 事件触发 PV 上报", () => {
        const plugin = pvPlugin({ history: true, hash: false });
        plugin.setup(client);
        const before = (client._events as unknown[]).length;
        // 直接派生插件监听的自定义事件（jsdom about:blank 基址下原生 pushState 会抛错）
        window.dispatchEvent(new Event("pushState"));
        expect((client._events as unknown[]).length).toBe(before + 1);
    });

    it("history 模式：popstate 事件触发 PV 上报", () => {
        const plugin = pvPlugin();
        plugin.setup(client);
        const before = (client._events as unknown[]).length;
        window.dispatchEvent(new Event("popstate"));
        expect((client._events as unknown[]).length).toBe(before + 1);
    });

    it("hash 模式：hashchange 触发，pushState 不触发", () => {
        const plugin = pvPlugin({ history: false, hash: true });
        plugin.setup(client);
        const before = (client._events as unknown[]).length;
        window.dispatchEvent(new Event("hashchange"));
        expect((client._events as unknown[]).length).toBe(before + 1);
        // history:false 不劫持 pushState，调用原生 pushState 不应派发自定义事件
        const before2 = (client._events as unknown[]).length;
        history.pushState({}, "", "/no-report");
        expect((client._events as unknown[]).length).toBe(before2);
    });

    it("stayTime 为两次上报间隔", () => {
        vi.useFakeTimers();
        const start = Date.now();
        vi.setSystemTime(start);
        const plugin = pvPlugin();
        plugin.setup(client); // 初始上报，stayTime ≈ 0
        vi.setSystemTime(start + 2000);
        window.dispatchEvent(new Event("popstate"));
        const events = (client._events as Array<Record<string, unknown>>).filter(
            (e) => e.type === EventType.PV
        );
        const stayTime = (events[1].data as Record<string, number>).stayTime;
        expect(stayTime).toBeGreaterThanOrEqual(1900);
        vi.useRealTimers();
    });

    it("teardown 后不再上报", () => {
        const plugin = pvPlugin();
        plugin.setup(client);
        plugin.teardown?.();
        const before = (client._events as unknown[]).length;
        window.dispatchEvent(new Event("popstate"));
        history.pushState({}, "", "/after-teardown");
        expect((client._events as unknown[]).length).toBe(before);
    });
});
