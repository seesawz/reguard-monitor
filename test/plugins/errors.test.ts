import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { errorPlugin } from "../../src/plugins/error/errors";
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

describe("errorPlugin", () => {
    let client: any;
    let plugin: any;
    let addSpy: any;

    beforeEach(() => {
        client = createMockClient();
        addSpy = vi.spyOn(window, "addEventListener");
    });

    afterEach(() => {
        if (plugin?.teardown) plugin.teardown();
        plugin = undefined;
    });

    it("registers error / unhandledrejection listeners on window", () => {
        plugin = errorPlugin();
        plugin.setup(client);

        const types = addSpy.mock.calls.map((c: any[]) => c[0]);
        expect(types).toContain("error");
        expect(types).toContain("unhandledrejection");
        // capture-phase error listener registered with options === true
        const captureError = addSpy.mock.calls.find(
            (c: any[]) => c[0] === "error" && c[2] === true
        );
        expect(captureError).toBeDefined();
    });

    it("js_error: window error event with Error -> captureEvent type js_error", () => {
        plugin = errorPlugin();
        plugin.setup(client);

        const errorCalls = addSpy.mock.calls.filter((c: any[]) => c[0] === "error");
        // bubble-phase handler (no capture option)
        const jsCall = errorCalls.find((c: any[]) => !c[2]);
        expect(jsCall).toBeDefined();
        const handler = jsCall![1];

        const err = new Error("boom");
        handler.call(window, {
            message: "boom",
            target: window,
            filename: "a.js",
            lineno: 1,
            colno: 2,
            error: err,
        });

        expect(client._events).toHaveLength(1);
        const ev = client._events[0];
        expect(ev.type).toBe(EventType.JsError);
        expect(ev.category).toBe("error");
        expect(ev.level).toBe("error");
        expect(ev.message).toBe("boom");
        expect(ev.data.fileName).toBe("a.js");
        expect(ev.data.position).toBe("1:2");
        expect(ev.data.stack).toBe(err.stack);
    });

    it("js_error: ignores error events whose target is not window", () => {
        plugin = errorPlugin();
        plugin.setup(client);

        const errorCalls = addSpy.mock.calls.filter((c: any[]) => c[0] === "error");
        const jsCall = errorCalls.find((c: any[]) => !c[2]);
        const handler = jsCall![1];

        handler.call(window, { message: "x", target: document.body });
        expect(client._events).toHaveLength(0);
    });

    it("promise_error: Error reason -> captureEvent type promise_error with reason.message", () => {
        plugin = errorPlugin();
        plugin.setup(client);

        const rejCall = addSpy.mock.calls.find((c: any[]) => c[0] === "unhandledrejection");
        expect(rejCall).toBeDefined();
        const handler = rejCall![1];

        const reason = new Error("rejected boom");
        handler.call(window, { reason });

        expect(client._events).toHaveLength(1);
        const ev = client._events[0];
        expect(ev.type).toBe(EventType.PromiseError);
        expect(ev.category).toBe("error");
        expect(ev.level).toBe("error");
        expect(ev.message).toBe("rejected boom");
        expect(ev.data.stack).toBe(reason.stack);
    });

    it("promise_error: string reason -> message is the string", () => {
        plugin = errorPlugin();
        plugin.setup(client);

        const rejCall = addSpy.mock.calls.find((c: any[]) => c[0] === "unhandledrejection");
        const handler = rejCall![1];

        handler.call(window, { reason: "string reason" });

        expect(client._events).toHaveLength(1);
        const ev = client._events[0];
        expect(ev.type).toBe(EventType.PromiseError);
        expect(ev.message).toBe("string reason");
        expect(ev.data.stack).toBeUndefined();
    });

    it("resource_error: img/script/link element errors captured", () => {
        plugin = errorPlugin();
        plugin.setup(client);

        const errorCalls = addSpy.mock.calls.filter((c: any[]) => c[0] === "error");
        const resourceCall = errorCalls.find((c: any[]) => c[2] === true);
        expect(resourceCall).toBeDefined();
        const handler = resourceCall![1];

        const img = document.createElement("img");
        img.src = "http://x/img.png";
        handler.call(window, { target: img });

        const script = document.createElement("script");
        script.src = "http://x/s.js";
        handler.call(window, { target: script });

        const link = document.createElement("link");
        link.href = "http://x/style.css";
        handler.call(window, { target: link });

        expect(client._events).toHaveLength(3);
        expect(client._events[0].type).toBe(EventType.ResourceError);
        expect(client._events[0].level).toBe("warning");
        expect(client._events[0].data.url).toBe("http://x/img.png");
        expect(client._events[0].data.tagName).toBe("IMG");

        expect(client._events[1].data.url).toBe("http://x/s.js");
        expect(client._events[1].data.tagName).toBe("SCRIPT");

        expect(client._events[2].data.url).toBe("http://x/style.css");
        expect(client._events[2].data.tagName).toBe("LINK");
    });

    it("resource_error: ignores window target", () => {
        plugin = errorPlugin();
        plugin.setup(client);

        const errorCalls = addSpy.mock.calls.filter((c: any[]) => c[0] === "error");
        const resourceCall = errorCalls.find((c: any[]) => c[2] === true);
        const handler = resourceCall![1];

        handler.call(window, { target: window });
        expect(client._events).toHaveLength(0);
    });

    it("teardown removes listeners so no further events are captured", () => {
        plugin = errorPlugin();
        plugin.setup(client);

        const removeSpy = vi.spyOn(window, "removeEventListener");
        plugin.teardown();

        // all three registered listeners removed
        expect(removeSpy.mock.calls.length).toBeGreaterThanOrEqual(3);

        const before = client._events.length;
        window.dispatchEvent(new ErrorEvent("error", { message: "after teardown" }));
        expect(client._events.length).toBe(before);
    });
});
