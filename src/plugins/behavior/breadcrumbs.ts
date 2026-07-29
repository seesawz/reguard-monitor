import type { ReguardPlugin, ClientApi } from "../../type";
import { Listeners } from "../listeners";
import { isBrowser } from "../../utils/env";

const CONSOLE_METHODS: Array<keyof Console> = ["error", "warn", "log"];
const CLICK_EVENTS = ["click"];

/** 面包屑插件：自动采集控制台、点击、路由变化，错误发生时附加现场 */
export function breadcrumbsPlugin(): ReguardPlugin {
    let listeners = new Listeners();
    const originalConsole: Record<string, (...args: unknown[]) => void> = {};
    let restored = false;

    return {
        name: "breadcrumbs",
        setup(client: ClientApi) {
            if (!isBrowser() || restored) return;
            restored = true;

            // 控制台
            const consoleRecord = console as unknown as Record<string, (...args: unknown[]) => void>;
            for (const method of CONSOLE_METHODS) {
                originalConsole[method] = consoleRecord[method];
                consoleRecord[method] = (...args: unknown[]): void => {
                    addConsoleBreadcrumb(client, method, args);
                    originalConsole[method].apply(console, args);
                };
            }

            // 点击
            for (const ev of CLICK_EVENTS) {
                listeners.add(document, ev, (event: Event) => {
                    const target = event.target;
                    if (!(target instanceof HTMLElement)) return;
                    client.addBreadcrumb({
                        type: "click",
                        message: target.outerHTML.slice(0, 200),
                        level: "info",
                        data: { selector: describe(target) },
                    });
                });
            }

            // 路由变化
            listeners.add(window, "popstate", () => {
                client.addBreadcrumb({ type: "navigation", message: window.location.href, level: "info" });
            });
            listeners.add(window, "hashchange", () => {
                client.addBreadcrumb({ type: "navigation", message: window.location.href, level: "info" });
            });
        },
        teardown() {
            listeners.removeAll();
            listeners = new Listeners();
            if (restored) {
                const consoleRecord = console as unknown as Record<string, (...args: unknown[]) => void>;
                for (const method of CONSOLE_METHODS) {
                    consoleRecord[method] = originalConsole[method];
                }
                restored = false;
            }
        },
    };
}

function addConsoleBreadcrumb(client: ClientApi, method: string, args: unknown[]): void {
    const level = method === "error" ? "error" : method === "warn" ? "warning" : "info";
    client.addBreadcrumb({
        type: "console",
        message: args.map((a) => safeStringify(a)).join(" ").slice(0, 500),
        level: level as "info" | "warning" | "error",
    });
}

function describe(el: HTMLElement): string {
    if (el.id) return `#${el.id}`;
    if (el.className && typeof el.className === "string") {
        const cls = el.className.split(" ").filter(Boolean).join(".");
        if (cls) return `.${cls}`;
    }
    return el.tagName.toLowerCase();
}

function safeStringify(value: unknown): string {
    if (typeof value === "string") return value;
    try {
        return JSON.stringify(value);
    } catch {
        return String(value);
    }
}
