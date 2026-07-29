/**
 * 上报方式
 * - immediate: 立即上报（默认）
 * - timed: 定时/批量上报，达到缓存上限或等待时间后统一上报
 */
export type ReportType = "immediate" | "timed";

/**
 * @requestUrl 上报地址
 * @sdkVersion sdk 版本
 * @uuid 用户标识
 * @historyTracker history 模式 PV 上报
 * @hashTracker hash 模式 PV 上报
 * @DOMTracker DOM 元素点击事件上报（携带 target-key）
 * @jsError JS 与 Promise 异常上报
 * @requestTracker 网络请求（XHR/Fetch）异常上报
 * @screenTracker 白屏检测上报
 * @resourceError 静态资源加载异常上报
 * @performanceIndex 页面性能指标上报
 * @FPTracker 首次绘制（FP）上报
 * @FCPTracker 首次内容绘制（FCP）上报
 * @reportType 上报方式
 * @debug 是否开启调试日志
 * @extra 用户自定义字段
 */
export interface DefaultOptions {
    uuid: string | undefined;
    requestUrl: string | undefined;
    sdkVersion: string | number;
    historyTracker: boolean;
    hashTracker: boolean;
    DOMTracker: boolean;
    jsError: boolean;
    requestTracker: boolean;
    screenTracker: boolean;
    resourceError: boolean;
    performanceIndex: boolean;
    FPTracker: boolean;
    FCPTracker: boolean;
    reportType: ReportType;
    debug: boolean;
    extra: Record<string, unknown> | undefined;
}

/**
 * 用户传入的配置：所有字段可选，仅 requestUrl 必填
 */
export interface Options extends Partial<DefaultOptions> {
    requestUrl: string;
}
