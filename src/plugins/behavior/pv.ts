import type { ReguardPlugin, ClientApi } from "../../type";
import { EventType } from "../../type";
import { Listeners } from "../listeners";
import { isBrowser } from "../../utils/env";

/** 劫持 history API 派发自定义事件 */
function createHistoryEvent(type: "pushState" | "replaceState"): (this: History, ...args: unknown[]) => void {
    const origin = window.history[type];
    return function (this: History, ...args: unknown[]): void {
        const res = origin.apply(this, args as never);
        window.dispatchEvent(new Event(type));
        return res;
    };
}

/** PV 插件：监听 history / hash 路由变化并上报 */
export function pvPlugin(options: { history?: boolean; hash?: boolean } = {}): ReguardPlugin {
    const { history = true, hash = false } = options;
    let listeners = new Listeners();
    let startTime = Date.now();
    let restored = false;

    return {
        name: "pv",
        setup(client: ClientApi) {
            if (!isBrowser()) return;

            if (history && !restored) {
                window.history.pushState = createHistoryEvent("pushState") as History["pushState"];
                window.history.replaceState = createHistoryEvent("replaceState") as History["replaceState"];
                restored = true;
            }

            if (history) {
                listeners.add(window, "pushState", () => report(client));
                listeners.add(window, "replaceState", () => report(client));
                listeners.add(window, "popstate", () => report(client));
            }
            if (hash) {
                listeners.add(window, "hashchange", () => report(client));
            }

            // 首次进入上报一次
            report(client);
        },
        teardown() {
            listeners.removeAll();
            listeners = new Listeners();
        },
    };

    function report(client: ClientApi) {
        const now = Date.now();
        const stayTime = now - startTime;
        startTime = now;
        client.captureEvent({
            type: EventType.PV,
            category: "behavior",
            level: "info",
            timestamp: now,
            data: { stayTime, pageUrl: window.location.href, referrer: document.referrer },
        });
    }
}
