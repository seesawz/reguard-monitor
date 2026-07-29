import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { blankScreenPlugin } from "../../src/plugins/performance/blankScreen";
import { EventType } from "../../src/type";
import { resolveOptions } from "../../src/core/config";
import type { ClientApi } from "../../src/type";

function createMockClient() {
    const events: Array<Record<string, unknown>> = [];
    const client = {
        captureEvent: (e: Record<string, unknown>) => {
            events.push(e);
        },
        captureMessage: vi.fn(),
        addBreadcrumb: vi.fn(),
        setUser: vi.fn(),
        setTag: vi.fn(),
        setRelease: vi.fn(),
        getSession: () => null,
        options: resolveOptions({ url: "x" }),
    };
    return Object.assign(client as unknown as ClientApi, { _events: events });
}

describe("blankScreenPlugin", () => {
    let client: ReturnType<typeof createMockClient>;
    let savedEFP: typeof document.elementsFromPoint;

    beforeEach(() => {
        client = createMockClient();
        savedEFP = document.elementsFromPoint;
    });

    afterEach(() => {
        document.elementsFromPoint = savedEFP;
    });

    it("readyState=complete 时 setup 立即检测", () => {
        // 全部采样点落在 #container -> 命中空容器 -> 白屏
        const wrapper = document.createElement("div");
        wrapper.id = "container";
        document.elementsFromPoint = vi.fn(() => [wrapper]) as typeof document.elementsFromPoint;

        const plugin = blankScreenPlugin();
        plugin.setup(client);

        const ev = (client._events as Array<Record<string, unknown>>).find(
            (e) => e.type === EventType.BlankScreen
        );
        expect(ev).toBeDefined();
        expect(ev!.level).toBe("fatal");
        const data = ev!.data as Record<string, unknown>;
        expect(data.emptyPoints).toBe(18); // 9 x + 9 y
        expect(data.selector).toBe("#container");
        expect(typeof data.screen).toBe("string");
        expect(typeof data.viewPoint).toBe("string");
    });

    it("采样点均为非空容器时不上报", () => {
        const section = document.createElement("section"); // getSelector -> 'section'，非 wrapper
        document.elementsFromPoint = vi.fn(() => [section]) as typeof document.elementsFromPoint;

        const plugin = blankScreenPlugin();
        plugin.setup(client);

        expect(
            (client._events as Array<Record<string, unknown>>).filter(
                (e) => e.type === EventType.BlankScreen
            ).length
        ).toBe(0);
    });

    it("部分采样点为空（未达阈值）不上报", () => {
        const wrapper = document.createElement("div");
        wrapper.id = "root";
        const content = document.createElement("div");
        content.className = "real-content";
        let call = 0;
        document.elementsFromPoint = vi.fn(() => {
            call++;
            // 仅前 4 次返回 wrapper，其余返回内容元素 -> emptyPoints=4 < 16
            return call <= 4 ? [wrapper] : [content];
        }) as typeof document.elementsFromPoint;

        const plugin = blankScreenPlugin();
        plugin.setup(client);

        expect(
            (client._events as Array<Record<string, unknown>>).filter(
                (e) => e.type === EventType.BlankScreen
            ).length
        ).toBe(0);
    });

    it("readyState 非 complete 时注册 load 监听", () => {
        // 用 defineProperty 临时改 readyState
        const desc = Object.getOwnPropertyDescriptor(document, "readyState");
        Object.defineProperty(document, "readyState", { value: "loading", configurable: true });

        const wrapper = document.createElement("div");
        wrapper.id = "container";
        document.elementsFromPoint = vi.fn(() => [wrapper]) as typeof document.elementsFromPoint;

        const plugin = blankScreenPlugin();
        plugin.setup(client);
        // 尚未 load，不应检测
        expect(
            (client._events as Array<Record<string, unknown>>).filter(
                (e) => e.type === EventType.BlankScreen
            ).length
        ).toBe(0);

        // 触发 load
        window.dispatchEvent(new Event("load"));
        expect(
            (client._events as Array<Record<string, unknown>>).filter(
                (e) => e.type === EventType.BlankScreen
            ).length
        ).toBe(1);

        // 还原 readyState
        if (desc) Object.defineProperty(document, "readyState", desc);
    });

    it("teardown 后 load 不再触发检测", () => {
        Object.defineProperty(document, "readyState", { value: "loading", configurable: true });
        const wrapper = document.createElement("div");
        wrapper.id = "container";
        document.elementsFromPoint = vi.fn(() => [wrapper]) as typeof document.elementsFromPoint;

        const plugin = blankScreenPlugin();
        plugin.setup(client);
        plugin.teardown?.();
        window.dispatchEvent(new Event("load"));

        expect(
            (client._events as Array<Record<string, unknown>>).filter(
                (e) => e.type === EventType.BlankScreen
            ).length
        ).toBe(0);
        Object.defineProperty(document, "readyState", { value: "complete", configurable: true });
    });
});
