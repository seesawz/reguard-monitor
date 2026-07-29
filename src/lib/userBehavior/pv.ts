import type { UserBehavior } from "../../type/index";
import reportTracker from "../../utils/reportTracker";

/**
 * 劫持 history 的 pushState/replaceState，使其执行后派发自定义事件，
 * 从而能通过 addEventListener 监听到路由变化。
 */
export const createHistoryEvent = <T extends keyof History>(type: T) => {
    const origin = window.history[type];

    return function (this: unknown, ...args: unknown[]) {
        const res = origin.apply(this, args as never);
        const e = new Event(type);
        window.dispatchEvent(e);
        return res;
    };
};

/**
 * 监听指定事件并上报 PV。
 * @param mouseEventList 监听的事件列表
 * @param targetKey 上报标识，例如 history-pv / hash-pv
 * @param data 用户行为信息（history 模式下用于计算停留时长；hash 模式可省略）
 */
export function captureEvents<T extends UserBehavior>(mouseEventList: string[], targetKey: string, data?: T): void {
    mouseEventList.forEach((eventName) => {
        window.addEventListener(eventName, () => {
            let stayTime = 0;
            if (data) {
                stayTime = Date.now() - data.startTime;
                data.startTime = Date.now();
            }
            const reportData = {
                name: "PV",
                targetKey,
                stayTime,
                time: Date.now(),
                pageUrl: window.location.href,
            };
            reportTracker(reportData);
        });
    });
}
