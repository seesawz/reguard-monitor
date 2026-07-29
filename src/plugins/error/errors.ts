import type { ReguardPlugin, ClientApi } from "../../type";
import { EventType } from "../../type";
import { Listeners } from "../listeners";
import { isBrowser } from "../../utils/env";

/** 错误插件：监听 JS 语法/运行时错误、未捕获 Promise、静态资源加载错误 */
export function errorPlugin(): ReguardPlugin {
    let listeners = new Listeners();

    return {
        name: "errors",
        setup(client: ClientApi) {
            if (!isBrowser()) return;

            // JS 错误
            listeners.add(window, "error", (e: Event) => {
                const ev = e as ErrorEvent;
                // 资源加载错误（target 为元素）交给资源逻辑处理
                if (ev.message && ev.target === window) {
                    client.captureEvent({
                        type: EventType.JsError,
                        category: "error",
                        level: "error",
                        message: ev.message,
                        timestamp: Date.now(),
                        data: {
                            fileName: ev.filename,
                            position: `${ev.lineno || 0}:${ev.colno || 0}`,
                            stack: ev.error instanceof Error ? ev.error.stack : undefined,
                        },
                    });
                }
            });

            // Promise 错误
            listeners.add(window, "unhandledrejection", (e: Event) => {
                const ev = e as PromiseRejectionEvent;
                const reason = ev.reason;
                const message = reason instanceof Error ? reason.message : typeof reason === "string" ? reason : JSON.stringify(reason);
                client.captureEvent({
                    type: EventType.PromiseError,
                    category: "error",
                    level: "error",
                    message,
                    timestamp: Date.now(),
                    data: {
                        stack: reason instanceof Error ? reason.stack : undefined,
                    },
                });
            });

            // 资源加载错误（捕获阶段）
            listeners.add(
                window,
                "error",
                (e: Event) => {
                    const target = (e as Event & { target: EventTarget | null }).target;
                    if (!target || target === window) return;
                    if (!(target instanceof HTMLScriptElement || target instanceof HTMLLinkElement || target instanceof HTMLImageElement)) return;
                    const src = (target as HTMLScriptElement & { href?: string }).src || (target as HTMLLinkElement).href;
                    client.captureEvent({
                        type: EventType.ResourceError,
                        category: "error",
                        level: "warning",
                        message: `加载 ${target.tagName} 资源失败`,
                        timestamp: Date.now(),
                        data: { url: src, tagName: target.tagName },
                    });
                },
                true
            );
        },
        teardown() {
            listeners.removeAll();
            listeners = new Listeners();
        },
    };
}
