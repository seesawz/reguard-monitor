import type { ReguardPlugin, ClientApi } from "../../type";
import { EventType } from "../../type";
import { Listeners } from "../listeners";
import { isBrowser } from "../../utils/env";

const WRAPPER_SELECTORS = ["body", "html", "#container", "#root", ".content"];
const BLANK_THRESHOLD = 16;

function getSelector(element: Element): string {
    if (element.id) return `#${element.id}`;
    if (element.className && typeof element.className === "string") {
        const cls = element.className.split(" ").filter(Boolean).join(".");
        return cls ? `.${cls}` : element.nodeName.toLowerCase();
    }
    return element.nodeName.toLowerCase();
}

/** 白屏检测插件：页面加载后采样采样点，命中空容器过多则判定白屏 */
export function blankScreenPlugin(): ReguardPlugin {
    let listeners = new Listeners();

    return {
        name: "blankScreen",
        setup(client: ClientApi) {
            if (!isBrowser()) return;
            const check = () => detect(client);
            if (document.readyState === "complete") {
                check();
            } else {
                listeners.add(window, "load", check);
            }
        },
        teardown() {
            listeners.removeAll();
            listeners = new Listeners();
        },
    };

    function detect(client: ClientApi) {
        let emptyPoints = 0;
        for (let i = 1; i <= 9; i++) {
            const x = document.elementsFromPoint((window.innerWidth * i) / 10, window.innerHeight / 2)[0];
            const y = document.elementsFromPoint(window.innerWidth / 2, (window.innerHeight * i) / 10)[0];
            if (x && WRAPPER_SELECTORS.includes(getSelector(x))) emptyPoints++;
            if (y && WRAPPER_SELECTORS.includes(getSelector(y))) emptyPoints++;
        }
        if (emptyPoints >= BLANK_THRESHOLD) {
            const center = document.elementsFromPoint(window.innerWidth / 2, window.innerHeight / 2)[0];
            client.captureEvent({
                type: EventType.BlankScreen,
                category: "error",
                level: "fatal",
                message: "页面白屏",
                timestamp: Date.now(),
                data: {
                    emptyPoints,
                    screen: `${window.screen.width}x${window.screen.height}`,
                    viewPoint: `${window.innerWidth}x${window.innerHeight}`,
                    selector: center ? getSelector(center) : "",
                },
            });
        }
    }
}
