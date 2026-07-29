import type { ReguardPlugin, ClientApi } from "../../type";
import { EventType } from "../../type";
import { Listeners } from "../listeners";
import { isBrowser } from "../../utils/env";

const MOUSE_EVENTS = ["click", "dblclick", "contextmenu", "mousedown"];

/** DOM 点击插件：对携带 target-key 属性的元素上报点击事件 */
export function domClickPlugin(): ReguardPlugin {
    let listeners = new Listeners();

    return {
        name: "domClick",
        setup(client: ClientApi) {
            if (!isBrowser()) return;
            for (const ev of MOUSE_EVENTS) {
                listeners.add(window, ev, (event: Event) => {
                    const target = event.target;
                    if (!(target instanceof HTMLElement)) return;
                    const targetKey = target.getAttribute("target-key");
                    if (!targetKey) return;
                    client.captureEvent({
                        type: EventType.DomClick,
                        category: "behavior",
                        level: "info",
                        timestamp: Date.now(),
                        data: { event: ev, target: targetKey, pageX: (event as MouseEvent).pageX, pageY: (event as MouseEvent).pageY },
                    });
                });
            }
        },
        teardown() {
            listeners.removeAll();
            listeners = new Listeners();
        },
    };
}
