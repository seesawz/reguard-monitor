import { describe, it, expect, vi, beforeEach } from "vitest";
import { domClickPlugin } from "../../src/plugins/behavior/domClick";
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

function clickEl(el: Element): void {
    el.dispatchEvent(new MouseEvent("click", { bubbles: true }));
}

describe("domClickPlugin", () => {
    let client: ReturnType<typeof createMockClient>;

    beforeEach(() => {
        document.body.innerHTML = "";
        client = createMockClient();
    });

    it("点击带 target-key 的元素上报 dom_click", () => {
        const btn = document.createElement("button");
        btn.setAttribute("target-key", "buy-btn");
        document.body.appendChild(btn);

        const plugin = domClickPlugin();
        plugin.setup(client);
        clickEl(btn);

        const clicks = (client._events as Array<Record<string, unknown>>).filter(
            (e) => e.type === EventType.DomClick
        );
        expect(clicks.length).toBe(1);
        expect((clicks[0].data as Record<string, unknown>).target).toBe("buy-btn");
        expect((clicks[0].data as Record<string, unknown>).event).toBe("click");
    });

    it("点击无 target-key 的元素不上报", () => {
        const btn = document.createElement("button");
        document.body.appendChild(btn);

        const plugin = domClickPlugin();
        plugin.setup(client);
        clickEl(btn);

        expect(
            (client._events as Array<Record<string, unknown>>).filter((e) => e.type === EventType.DomClick)
                .length
        ).toBe(0);
    });

    it("非 HTMLElement 目标不上报且不抛错", () => {
        const plugin = domClickPlugin();
        plugin.setup(client);
        // 直接在 window 上派发，target 为 window（非 HTMLElement）
        expect(() => window.dispatchEvent(new MouseEvent("click", { bubbles: true }))).not.toThrow();
        expect(
            (client._events as Array<Record<string, unknown>>).filter((e) => e.type === EventType.DomClick)
                .length
        ).toBe(0);
    });

    it("teardown 后点击不再上报", () => {
        const btn = document.createElement("button");
        btn.setAttribute("target-key", "x");
        document.body.appendChild(btn);

        const plugin = domClickPlugin();
        plugin.setup(client);
        plugin.teardown?.();
        clickEl(btn);

        expect(
            (client._events as Array<Record<string, unknown>>).filter((e) => e.type === EventType.DomClick)
                .length
        ).toBe(0);
    });
});
