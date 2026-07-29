/** 事件大类 */
export type EventCategory = "error" | "performance" | "behavior" | "system";

/** 事件级别 */
export type EventLevel = "info" | "warning" | "error" | "fatal";

/** 内置事件类型 */
export enum EventType {
    PV = "pv",
    DomClick = "dom_click",
    JsError = "js_error",
    PromiseError = "promise_error",
    ResourceError = "resource_error",
    Xhr = "xhr",
    Fetch = "fetch",
    WebVital = "web_vital",
    BlankScreen = "blank_screen",
    Performance = "performance",
    Custom = "custom",
}

/** SDK 上下游流转的最小事件单元 */
export interface ReguardEvent {
    /** 事件类型（内置枚举或自定义字符串） */
    type: EventType | string;
    category: EventCategory;
    level: EventLevel;
    message?: string;
    timestamp: number;
    data?: Record<string, unknown>;
    tags?: Record<string, string>;

    /** ===== 以下字段由 pipeline 富化阶段填充，调用方无需提供 ===== */
    sdkVersion?: string;
    session?: import("./session").SessionInfo;
    user?: import("./user").UserInfo;
    release?: string;
    environment?: string;
    breadcrumbs?: import("./breadcrumb").Breadcrumb[];
}
