import reportTracker from "../../utils/reportTracker";
import { debugLog } from "../../utils/log";

type ResourceTarget = HTMLScriptElement | HTMLLinkElement | HTMLImageElement;

function isResourceTarget(target: unknown): target is ResourceTarget {
    return (
        target instanceof HTMLScriptElement ||
        target instanceof HTMLLinkElement ||
        target instanceof HTMLImageElement
    );
}

/** 监听静态资源（script/link/img）加载失败。需在捕获阶段监听 error 事件。 */
export default function injectHandleResourceError(): void {
    window.addEventListener(
        "error",
        (event: Event) => {
            const target = (event as Event & { target: EventTarget | null }).target;
            if (!target || !isResourceTarget(target)) return;

            const src = (target as HTMLScriptElement & { href?: string }).src || (target as HTMLLinkElement).href;
            const reportData = {
                name: "resourceError",
                type: "error",
                errorType: "resourceError",
                message: `加载 ${target.tagName} 资源失败`,
                url: src,
            };
            debugLog("resourceError", reportData);
            reportTracker(reportData);
        },
        true
    );
}
