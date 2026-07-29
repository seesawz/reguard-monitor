import type { ReguardPlugin, PluginFactory } from "./plugin";

/** 上报方式 */
export type ReportType = "immediate" | "batch";

/** 采样与限流配置 */
export interface SamplingConfig {
    /** 通用采样率 0~1，默认 1（全量） */
    sampleRate?: number;
    /** 错误事件采样率 0~1，默认 1（错误尽量全采） */
    errorSampleRate?: number;
    /** 同一错误（type+message+source）去重窗口（ms），默认 5min */
    dedupeWindow?: number;
    /** 节流窗口（ms），默认 60s */
    throttleWindow?: number;
    /** 单类型事件在节流窗口内最大条数，超出丢弃，默认 50 */
    maxEventsPerWindow?: number;
}

/** PII 脱敏配置 */
export interface PIIConfig {
    /** 需要脱敏的字段名（不区分大小写），如 password/token/authorization */
    fields?: string[];
    /** 自定义脱敏正则 */
    patterns?: RegExp[];
    /** 是否启用内置敏感模式（邮箱/手机号/身份证/IP），默认 true */
    builtinPatterns?: boolean;
    /** 脱敏替换符，默认 ****** */
    mask?: string;
}

/** 会话配置 */
export interface SessionConfig {
    /** 会话空闲超时（ms），默认 30min */
    idleTimeout?: number;
    /** 是否用 sessionStorage 持久化会话，默认 true */
    persist?: boolean;
}

/** 用户可配置项 */
export interface ReguardOptions {
    /** 上报地址（必填） */
    url: string;
    /** 应用 release 版本，用于 release 追踪 / source map 关联 */
    release?: string;
    /** 环境，如 production / staging / development */
    environment?: string;
    /** 用户标识（兼容旧字段） */
    uuid?: string;
    /** 调试模式，开启后输出详细日志 */
    debug?: boolean;
    /** 上报方式，默认 batch */
    reportType?: ReportType;
    /** 自定义/追加插件；不传则启用全部默认插件 */
    plugins?: Array<ReguardPlugin | PluginFactory>;
    /** 采样与限流 */
    sampling?: SamplingConfig;
    /** PII 脱敏 */
    pii?: PIIConfig;
    /** 会话 */
    session?: Partial<SessionConfig>;
    /** 单次批量上报最大条数，默认 10 */
    batchSize?: number;
    /** 批量上报等待时间（ms），默认 5000 */
    batchInterval?: number;
    /** 失败最大重试次数，默认 3 */
    maxRetries?: number;
    /** 重试初始退避（ms），默认 1000 */
    retryDelay?: number;
    /** 是否启用 IndexedDB 离线持久化，默认 true */
    offline?: boolean;
    /** 离线存储最大条数，默认 500 */
    offlineLimit?: number;
    /** 面包屑最大缓存数，默认 30 */
    maxBreadcrumbs?: number;
    /** 额外自定义字段，附加到每个事件 */
    extra?: Record<string, unknown>;
}

/** 合并默认值后的解析配置（内部使用） */
export interface ResolvedReguardOptions
    extends Required<
        Omit<
            ReguardOptions,
            "plugins" | "extra" | "uuid" | "release" | "environment" | "sampling" | "pii" | "session"
        >
    > {
    plugins: Array<ReguardPlugin | PluginFactory>;
    uuid?: string;
    release?: string;
    environment?: string;
    extra?: Record<string, unknown>;
    sampling: Required<SamplingConfig>;
    pii: Required<PIIConfig>;
    session: Required<SessionConfig>;
}
