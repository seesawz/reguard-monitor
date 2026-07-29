import { describe, it, expect, vi } from "vitest";
import { installVueErrorHandler, reportReactError, setRelease } from "../../src/plugins/frameworks";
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

describe("installVueErrorHandler", () => {
    it("sets app.config.errorHandler and captures vue errors with framework tag", () => {
        const client = createMockClient();
        const prevHandler = vi.fn();
        const app = { config: { errorHandler: prevHandler } };

        const restore = installVueErrorHandler(client, app as any);

        expect(typeof app.config.errorHandler).toBe("function");
        expect(app.config.errorHandler).not.toBe(prevHandler);

        const err = new Error("vue boom");
        app.config.errorHandler!(err, null, "render error");

        expect(client._events).toHaveLength(1);
        const ev = client._events[0];
        expect(ev.type).toBe(EventType.JsError);
        expect(ev.category).toBe("error");
        expect(ev.level).toBe("error");
        expect(ev.message).toBe("vue boom");
        expect(ev.data.framework).toBe("vue");
        expect(ev.data.stack).toBe(err.stack);
        expect(ev.data.info).toBe("render error");

        // previously registered handler still invoked (passthrough)
        expect(prevHandler).toHaveBeenCalledWith(err, null, "render error");

        restore();
        expect(app.config.errorHandler).toBe(prevHandler);
    });

    it("coerces non-Error thrown values into an Error", () => {
        const client = createMockClient();
        const app = { config: {} };

        installVueErrorHandler(client, app as any);

        app.config.errorHandler!("string failure", null, "x");

        expect(client._events).toHaveLength(1);
        const ev = client._events[0];
        expect(ev.message).toBe("string failure");
        expect(ev.data.framework).toBe("vue");
    });

    it("extracts vue component name from vm.$options", () => {
        const client = createMockClient();
        const app = { config: {} };

        installVueErrorHandler(client, app as any);

        const vm = { $options: { name: "MyComponent" } };
        app.config.errorHandler!(new Error("e"), vm, "info");

        expect(client._events[0].data.componentName).toBe("MyComponent");
    });
});

describe("reportReactError", () => {
    it("captures react error with framework tag and componentStack", () => {
        const client = createMockClient();
        const err = new Error("react boom");
        const info = { componentStack: "\n  in Button\n  in App" };

        reportReactError(client, err, info);

        expect(client._events).toHaveLength(1);
        const ev = client._events[0];
        expect(ev.type).toBe(EventType.JsError);
        expect(ev.category).toBe("error");
        expect(ev.level).toBe("error");
        expect(ev.message).toBe("react boom");
        expect(ev.data.framework).toBe("react");
        expect(ev.data.stack).toBe(err.stack);
        expect(ev.data.componentStack).toBe("\n  in Button\n  in App");
    });
});

describe("setRelease", () => {
    it("calls client.setRelease with the given release", () => {
        const client = createMockClient();
        setRelease(client, "app@1.2.3");
        expect(client.setRelease).toHaveBeenCalledWith("app@1.2.3");
    });
});
