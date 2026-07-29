import type { DefaultOptions, Options } from "../type/index";
import { TrackerConfig } from "../type/index";
import { createHistoryEvent, captureEvents } from "../lib/userBehavior/pv";
import FPTracker from "../lib/pageRender/FP";
import handleDOMContentLoaded from "../lib/handleDOM/handleDOMContentLoaded";
import handleTargetDOM from "../lib/handleDOM/handleTargetDOM";
import JsErrorTracker from "../lib/handleError/jsError";
import resourceErrorTracker from "../lib/handleError/resourceError";
import requestTracker from "../lib/handleRequest/handleRequest";
import blankScreen from "../lib/pageRender/blankScreen";
import performanceIndex from "../lib/performanceIndex/navigationTiming";
import { setOptions } from "../utils/configStore";
import reportTracker from "../utils/reportTracker";

export default class Tracker {
    public options: Options;

    constructor(options: Options) {
        this.options = Object.assign(this.initDef(), options);
        setOptions(this.options as DefaultOptions);
        this.installTracker();
    }

    /** 初始化默认配置，并劫持 history.pushState/replaceState 以支持 PV 监控 */
    private initDef(): DefaultOptions {
        // 仅在浏览器环境劫持 history
        if (typeof window !== "undefined" && window.history) {
            window.history["pushState"] = createHistoryEvent("pushState");
            window.history["replaceState"] = createHistoryEvent("replaceState");
        }

        return {
            sdkVersion: TrackerConfig.version,
            uuid: undefined,
            requestUrl: undefined,
            historyTracker: false,
            hashTracker: false,
            DOMTracker: false,
            jsError: false,
            requestTracker: false,
            screenTracker: false,
            resourceError: false,
            performanceIndex: false,
            FPTracker: false,
            FCPTracker: false,
            reportType: "immediate",
            debug: false,
            extra: undefined,
        };
    }

    /** 设置用户 id（运行时修改，上报时会读到最新值） */
    public setUserId(uuid: string): void {
        this.options.uuid = uuid;
    }

    /** 手动上报 */
    public sendReport<T>(data: T, url?: string): void {
        reportTracker(data as unknown as Record<string, unknown>, url);
    }

    private installTracker(): void {
        // history 模式 PV 监控
        if (this.options.historyTracker) {
            const startTime = Date.now();
            captureEvents(["pushState", "replaceState", "popstate"], "history-pv", { startTime, stayTime: 0 });
        }
        // hash 模式 PV 监控
        if (this.options.hashTracker) {
            captureEvents(["hashchange"], "hash-pv");
        }
        // FP/FCP 监控
        if (this.options.FPTracker) {
            FPTracker(this.options.FCPTracker);
        }
        // DOM 监控
        if (this.options.DOMTracker) {
            handleDOMContentLoaded();
            handleTargetDOM();
        }
        // JS 异常监控
        if (this.options.jsError) {
            JsErrorTracker();
        }
        // 请求监控
        if (this.options.requestTracker) {
            requestTracker("open", "send");
        }
        // 资源加载错误监控
        if (this.options.resourceError) {
            resourceErrorTracker();
        }
        // 白屏监控
        if (this.options.screenTracker) {
            blankScreen();
        }
        // 性能指标
        if (this.options.performanceIndex) {
            performanceIndex();
        }
    }
}
