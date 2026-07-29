/** 全局默认常量 */
export const DEFAULTS = {
    batchSize: 10,
    batchInterval: 5000,
    maxRetries: 3,
    retryDelay: 1000,
    retryMaxDelay: 30000,
    offlineLimit: 500,
    maxBreadcrumbs: 30,
    /** 离线重连后批量补传的单批大小 */
    offlineFlushBatch: 20,
} as const;

export const SESSION_DEFAULTS = {
    idleTimeout: 30 * 60 * 1000, // 30 分钟
    persist: true,
    storageKey: "__reguard_session__",
} as const;

export const SAMPLING_DEFAULTS = {
    sampleRate: 1,
    errorSampleRate: 1,
    dedupeWindow: 5 * 60 * 1000, // 5 分钟
    throttleWindow: 60 * 1000, // 60 秒
    maxEventsPerWindow: 50,
} as const;

export const PII_DEFAULTS = {
    fields: ["password", "passwd", "token", "authorization", "secret", "creditcard", "ssn"],
    patterns: [] as RegExp[],
    builtinPatterns: true,
    mask: "******",
} as const;

/** 内置 PII 正则（邮箱/手机号/身份证/IP） */
export const BUILTIN_PII_PATTERNS: RegExp[] = [
    /[\w.+-]+@[\w-]+\.[\w.-]+/g, // 邮箱
    /(?:\+?86)?1[3-9]\d{9}/g, // 中国手机号
    /\b\d{15}(\d{2}[\dXx])?\b/g, // 身份证
    /\b(?:\d{1,3}\.){3}\d{1,3}\b/g, // IPv4
];

export const DB_NAME = "__reguard_offline__";
export const DB_STORE = "events";
