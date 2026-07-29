import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { Reguard, ReguardClient, EventType } from "../src";

let client: ReguardClient | null = null;

beforeEach(() => {
    // setup.ts 通过 vi.stubGlobal 把 fetch 设为 vi.fn；restoreMocks 不会清理 vi.fn 的调用历史，
    // 这里手动清理，保证每个用例从 0 次调用开始计数。
    vi.mocked(fetch).mockClear();
});

afterEach(() => {
    if (client) {
        client.destroy();
        client = null;
    }
});

/** 让 immediate 模式下的异步 flush / fetch 微任务链充分沉淀 */
async function settle(): Promise<void> {
    await new Promise((r) => setTimeout(r, 0));
    await new Promise((r) => setTimeout(r, 0));
}

/** 汇总所有 fetch 调用 body 中上报的事件（body 为事件数组） */
function reportedEvents(fetchMock: ReturnType<typeof vi.mocked>): any[] {
    const events: any[] = [];
    for (const call of fetchMock.mock.calls) {
        const init = call[1] as RequestInit | undefined;
        if (init && typeof init.body === "string") {
            const parsed = JSON.parse(init.body);
            if (Array.isArray(parsed)) events.push(...parsed);
            else events.push(parsed);
        }
    }
    return events;
}

function eventsOfType(fetchMock: ReturnType<typeof vi.mocked>, type: string): any[] {
    return reportedEvents(fetchMock).filter((e) => e.type === type);
}

/** 派发 window error 事件但阻止 jsdom 默认行为（避免被当作未捕获异常上报） */
function dispatchWindowError(message: string): void {
    const swallow = (e: Event): void => e.preventDefault();
    window.addEventListener("error", swallow, { once: true });
    window.dispatchEvent(new ErrorEvent("error", { message }));
}

describe("ReguardClient integration", () => {
    it("captureMessage 上报 custom 事件，含 sdkVersion 与 session", async () => {
        const fetchMock = vi.mocked(fetch);
        const c = new Reguard({ url: "https://c.test/r", reportType: "immediate" });
        client = c;
        await settle();

        c.captureMessage("hi");
        await settle();

        const customs = eventsOfType(fetchMock, EventType.Custom);
        expect(customs.length).toBeGreaterThanOrEqual(1);
        const ev = customs[customs.length - 1];
        expect(ev.type).toBe(EventType.Custom);
        expect(typeof ev.sdkVersion).toBe("string");
        expect(ev.sdkVersion.length).toBeGreaterThan(0);
        expect(ev.session).toBeTruthy();
        expect(typeof ev.session.id).toBe("string");
        expect(ev.session.id.length).toBeGreaterThan(0);
    });

    it("user/tags/release/environment 上下文反映到上报事件", async () => {
        const fetchMock = vi.mocked(fetch);
        const c = new Reguard({ url: "https://c.test/r", reportType: "immediate" });
        client = c;
        await settle();

        c.setUser({ id: "u1" });
        c.setTag("k", "v");
        c.setRelease("rel");
        c.setEnvironment("env");
        c.captureMessage("ctx");
        await settle();

        const customs = eventsOfType(fetchMock, EventType.Custom);
        expect(customs.length).toBeGreaterThanOrEqual(1);
        const ev = customs[customs.length - 1];
        expect(ev.user).toBeDefined();
        expect(ev.user.id).toBe("u1");
        expect(ev.tags).toBeDefined();
        expect(ev.tags.k).toBe("v");
        expect(ev.release).toBe("rel");
        expect(ev.environment).toBe("env");
    });

    it("error 事件将会话标记为 crashed", async () => {
        const fetchMock = vi.mocked(fetch);
        const c = new Reguard({ url: "https://c.test/r", reportType: "immediate" });
        client = c;
        await settle();

        c.captureEvent({
            type: EventType.JsError,
            category: "error",
            level: "error",
            message: "m",
            timestamp: Date.now(),
        });
        await settle();

        const errors = eventsOfType(fetchMock, EventType.JsError);
        expect(errors.length).toBeGreaterThanOrEqual(1);
        expect(errors[errors.length - 1].session.crashed).toBe(true);
    });

    it("默认 PII 配置对 password 字段脱敏", async () => {
        const fetchMock = vi.mocked(fetch);
        const c = new Reguard({ url: "https://c.test/r", reportType: "immediate" });
        client = c;
        await settle();

        c.captureEvent({
            type: EventType.Custom,
            category: "system",
            level: "info",
            message: "m",
            timestamp: Date.now(),
            data: { password: "secret" },
        });
        await settle();

        const customs = eventsOfType(fetchMock, EventType.Custom);
        expect(customs.length).toBeGreaterThanOrEqual(1);
        const ev = customs[customs.length - 1];
        expect(ev.data).toBeDefined();
        expect(ev.data.password).toBe("******");
    });

    it("sampleRate 0 丢弃非错误事件，但错误事件仍上报", async () => {
        const fetchMock = vi.mocked(fetch);
        const c = new Reguard({
            url: "x",
            reportType: "immediate",
            sampling: { sampleRate: 0 },
        });
        client = c;
        await settle();
        const before = fetchMock.mock.calls.length;

        c.captureMessage("dropped");
        await settle();
        expect(fetchMock.mock.calls.length).toBe(before);
        expect(eventsOfType(fetchMock, EventType.Custom).length).toBe(0);

        c.captureEvent({
            type: EventType.JsError,
            category: "error",
            level: "error",
            message: "m",
            timestamp: Date.now(),
        });
        await settle();

        const errors = eventsOfType(fetchMock, EventType.JsError);
        expect(errors.length).toBeGreaterThanOrEqual(1);
        expect(fetchMock.mock.calls.length).toBe(before + 1);
        expect(errors[errors.length - 1].session.crashed).toBe(true);
    });

    it("仅安装自定义插件，默认插件不采集事件", async () => {
        const fetchMock = vi.mocked(fetch);
        const c = new Reguard({
            url: "x",
            reportType: "immediate",
            plugins: [{ name: "p", setup() {} }],
        });
        client = c;
        await settle();
        expect(fetchMock.mock.calls.length).toBe(0);
        expect(reportedEvents(fetchMock).length).toBe(0);

        dispatchWindowError("boom");
        await settle();
        expect(fetchMock.mock.calls.length).toBe(0);
    });

    it("缺少 url 时构造抛错", () => {
        expect(() => new Reguard({ url: "" })).toThrow();
        // @ts-expect-error url 必填
        expect(() => new Reguard({})).toThrow();
    });

    it("destroy() 后不再上报且监听已移除", async () => {
        const fetchMock = vi.mocked(fetch);
        const c = new Reguard({ url: "https://c.test/r", reportType: "immediate" });
        client = c;
        await settle();
        const before = fetchMock.mock.calls.length;

        c.destroy();
        client = null;

        dispatchWindowError("after-destroy");
        await settle();
        expect(fetchMock.mock.calls.length).toBe(before);
    });
});
