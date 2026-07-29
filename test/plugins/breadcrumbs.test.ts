import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { breadcrumbsPlugin } from "../../src/plugins/behavior/breadcrumbs";
import { resolveOptions } from "../../src/core/config";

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

describe("breadcrumbsPlugin", () => {
    let client: any;
    let plugin: any;

    beforeEach(() => {
        client = createMockClient();
    });

    afterEach(() => {
        if (plugin?.teardown) plugin.teardown();
        plugin = undefined;
    });

    it("console.error adds an error-level breadcrumb and calls through", () => {
        const spy = vi.spyOn(console, "error");
        plugin = breadcrumbsPlugin();
        plugin.setup(client);

        console.error("boom");

        expect(spy).toHaveBeenCalledWith("boom");
        const crumb = client._crumbs.find((c: any) => c.type === "console");
        expect(crumb).toBeDefined();
        expect(crumb.level).toBe("error");
        expect(crumb.message).toContain("boom");
    });

    it("console.warn adds a warning-level breadcrumb and calls through", () => {
        const spy = vi.spyOn(console, "warn");
        plugin = breadcrumbsPlugin();
        plugin.setup(client);

        console.warn("careful");

        expect(spy).toHaveBeenCalledWith("careful");
        const crumb = client._crumbs.find((c: any) => c.type === "console");
        expect(crumb).toBeDefined();
        expect(crumb.level).toBe("warning");
        expect(crumb.message).toContain("careful");
    });

    it("console.log adds an info-level breadcrumb and calls through", () => {
        const spy = vi.spyOn(console, "log");
        plugin = breadcrumbsPlugin();
        plugin.setup(client);

        console.log("hello");

        expect(spy).toHaveBeenCalledWith("hello");
        const crumb = client._crumbs.find((c: any) => c.type === "console");
        expect(crumb).toBeDefined();
        expect(crumb.level).toBe("info");
        expect(crumb.message).toContain("hello");
    });

    it("click on an element adds a click breadcrumb", () => {
        plugin = breadcrumbsPlugin();
        plugin.setup(client);

        const div = document.createElement("div");
        div.id = "btn";
        document.body.appendChild(div);

        div.dispatchEvent(new MouseEvent("click", { bubbles: true }));

        const crumb = client._crumbs.find((c: any) => c.type === "click");
        expect(crumb).toBeDefined();
        expect(crumb.level).toBe("info");
        expect(crumb.message).toBe(div.outerHTML.slice(0, 200));
        expect(crumb.data.selector).toBe("#btn");

        document.body.removeChild(div);
    });

    it("click selector falls back to class name when no id", () => {
        plugin = breadcrumbsPlugin();
        plugin.setup(client);

        const div = document.createElement("div");
        div.className = "foo bar";
        document.body.appendChild(div);

        div.dispatchEvent(new MouseEvent("click", { bubbles: true }));

        const crumb = client._crumbs.find((c: any) => c.type === "click");
        expect(crumb.data.selector).toBe(".foo.bar");

        document.body.removeChild(div);
    });

    it("popstate and hashchange add navigation breadcrumbs", () => {
        plugin = breadcrumbsPlugin();
        plugin.setup(client);

        window.dispatchEvent(new Event("popstate"));
        window.dispatchEvent(new Event("hashchange"));

        const navCrumbs = client._crumbs.filter((c: any) => c.type === "navigation");
        expect(navCrumbs).toHaveLength(2);
        expect(navCrumbs[0].level).toBe("info");
        expect(navCrumbs[0].message).toBe(window.location.href);
        expect(navCrumbs[1].message).toBe(window.location.href);
    });

    it("teardown restores original console methods", () => {
        const originalError = console.error;
        const originalWarn = console.warn;
        const originalLog = console.log;

        plugin = breadcrumbsPlugin();
        plugin.setup(client);

        // plugin has wrapped the console methods
        expect(console.error).not.toBe(originalError);
        expect(console.warn).not.toBe(originalWarn);
        expect(console.log).not.toBe(originalLog);

        plugin.teardown();
        // avoid double teardown in afterEach
        plugin = undefined;

        expect(console.error).toBe(originalError);
        expect(console.warn).toBe(originalWarn);
        expect(console.log).toBe(originalLog);
    });

    it("teardown stops collecting click/navigation breadcrumbs", () => {
        plugin = breadcrumbsPlugin();
        plugin.setup(client);
        plugin.teardown();
        plugin = undefined;

        const div = document.createElement("div");
        document.body.appendChild(div);
        div.dispatchEvent(new MouseEvent("click", { bubbles: true }));
        window.dispatchEvent(new Event("popstate"));
        document.body.removeChild(div);

        expect(client._crumbs).toHaveLength(0);
    });
});
