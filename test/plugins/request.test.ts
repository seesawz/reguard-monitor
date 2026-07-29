import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { requestPlugin } from "../../src/plugins/behavior/request";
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

/** 可控的 XHR mock：支持手动触发 load/error 事件 */
class MockXHR {
    status = 200;
    statusText = "OK";
    private handlers: Record<string, Array<() => void>> = {};
    open(_method: string, _url: string): void {}
    send(_body?: unknown): void {}
    setRequestHeader(): void {}
    addEventListener(type: string, handler: () => void): void {
        (this.handlers[type] ||= []).push(handler);
    }
    removeEventListener(): void {}
    trigger(type: string): void {
        (this.handlers[type] || []).forEach((h) => h.call(this));
    }
}

describe("requestPlugin", () => {
    let client: ReturnType<typeof createMockClient>;
    let plugin: ReturnType<typeof requestPlugin> | null = null;
    let savedFetch: typeof fetch;
    let savedXHR: typeof XMLHttpRequest;

    beforeEach(() => {
        client = createMockClient();
        savedFetch = window.fetch;
        savedXHR = globalThis.XMLHttpRequest;
    });

    afterEach(() => {
        plugin?.teardown?.();
        plugin = null;
        globalThis.XMLHttpRequest = savedXHR;
        window.fetch = savedFetch;
    });

    it("XHR load 上报 xhr 事件，含 method/url/status/duration", () => {
        globalThis.XMLHttpRequest = MockXHR as unknown as typeof XMLHttpRequest;
        plugin = requestPlugin();
        plugin.setup(client);

        const xhr = new XMLHttpRequest();
        xhr.open("GET", "/api/data");
        xhr.send();
        (xhr as unknown as MockXHR).status = 200;
        (xhr as unknown as MockXHR).statusText = "OK";
        (xhr as unknown as MockXHR).trigger("load");

        const ev = (client._events as Array<Record<string, unknown>>).find(
            (e) => e.type === EventType.Xhr
        );
        expect(ev).toBeDefined();
        expect(ev!.level).toBe("info");
        const data = ev!.data as Record<string, unknown>;
        expect(data.method).toBe("GET");
        expect(data.url).toBe("/api/data");
        expect(data.status).toBe(200);
        expect(data.eventType).toBe("load");
        expect(typeof data.duration).toBe("number");
    });

    it("XHR 5xx 上报为 error 级别", () => {
        globalThis.XMLHttpRequest = MockXHR as unknown as typeof XMLHttpRequest;
        plugin = requestPlugin();
        plugin.setup(client);

        const xhr = new XMLHttpRequest();
        xhr.open("POST", "/api/fail");
        xhr.send();
        (xhr as unknown as MockXHR).status = 500;
        (xhr as unknown as MockXHR).statusText = "Server Error";
        (xhr as unknown as MockXHR).trigger("load");

        const ev = (client._events as Array<Record<string, unknown>>).find(
            (e) => e.type === EventType.Xhr
        );
        expect(ev).toBeDefined();
        expect(ev!.level).toBe("error");
        expect((ev!.data as Record<string, unknown>).status).toBe(500);
    });

    it("fetch 成功上报 fetch 事件", async () => {
        window.fetch = vi.fn(() => Promise.resolve({ ok: true, status: 200 } as Response)) as typeof fetch;
        plugin = requestPlugin();
        plugin.setup(client);

        await window.fetch("/api/fetch");

        const ev = (client._events as Array<Record<string, unknown>>).find(
            (e) => e.type === EventType.Fetch
        );
        expect(ev).toBeDefined();
        expect(ev!.level).toBe("info");
        const data = ev!.data as Record<string, unknown>;
        expect(data.method).toBe("GET");
        expect(data.url).toBe("/api/fetch");
        expect(data.status).toBe(200);
    });

    it("fetch 失败上报 error 级别并抛出", async () => {
        window.fetch = vi.fn(() => Promise.reject(new Error("network"))) as typeof fetch;
        plugin = requestPlugin();
        plugin.setup(client);

        await expect(window.fetch("/api/down")).rejects.toThrow("network");

        const ev = (client._events as Array<Record<string, unknown>>).find(
            (e) => e.type === EventType.Fetch && (e.data as Record<string, unknown>).url === "/api/down"
        );
        expect(ev).toBeDefined();
        expect(ev!.level).toBe("error");
        expect((ev!.data as Record<string, unknown>).error).toContain("network");
    });

    it("fetch 4xx 上报为 error", async () => {
        window.fetch = vi.fn(() => Promise.resolve({ ok: false, status: 404 } as Response)) as typeof fetch;
        plugin = requestPlugin();
        plugin.setup(client);

        await window.fetch("/api/missing");

        const ev = (client._events as Array<Record<string, unknown>>).find(
            (e) => e.type === EventType.Fetch
        );
        expect(ev).toBeDefined();
        expect(ev!.level).toBe("error");
        expect((ev!.data as Record<string, unknown>).status).toBe(404);
    });

    it("ignoreUrls 忽略匹配的 XHR 与 fetch", async () => {
        globalThis.XMLHttpRequest = MockXHR as unknown as typeof XMLHttpRequest;
        window.fetch = vi.fn(() => Promise.resolve({ ok: true, status: 200 } as Response)) as typeof fetch;
        plugin = requestPlugin({ ignoreUrls: ["/ignore"] });
        plugin.setup(client);

        const xhr = new XMLHttpRequest();
        xhr.open("GET", "/ignore/me");
        xhr.send();
        (xhr as unknown as MockXHR).trigger("load");

        await window.fetch("/ignore/again");

        const reported = (client._events as Array<Record<string, unknown>>).filter(
            (e) => e.type === EventType.Xhr || e.type === EventType.Fetch
        );
        expect(reported.length).toBe(0);
    });

    it("teardown 还原原始 open/send/fetch", () => {
        globalThis.XMLHttpRequest = MockXHR as unknown as typeof XMLHttpRequest;
        const mockOpen = MockXHR.prototype.open;
        const mockSend = MockXHR.prototype.send;
        const myFetch = vi.fn();
        window.fetch = myFetch as unknown as typeof fetch;
        plugin = requestPlugin();
        plugin.setup(client);

        expect(XMLHttpRequest.prototype.open).not.toBe(mockOpen); // 已被包装
        expect(window.fetch).not.toBe(myFetch); // 已被包装

        plugin.teardown?.();
        // teardown 后 prototype/fetch 恢复为 setup 时捕获的原始值
        expect(XMLHttpRequest.prototype.open).toBe(mockOpen);
        expect(XMLHttpRequest.prototype.send).toBe(mockSend);
        expect(window.fetch).toBe(myFetch);
    });
});
