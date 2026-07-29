import type { ReguardEvent } from "./event";

/** 单次发送的结果 */
export interface SendResult {
    success: boolean;
    /** 失败时是否可重试（如网络错误可重试，4xx 不可重试） */
    retryable: boolean;
    /** HTTP 状态码（fetch/xhr 通道可用） */
    status?: number;
    error?: unknown;
}

/**
 * 传输层抽象：负责把一批事件真正发往服务端。
 * 不同实现（beacon/fetch/xhr）在离线/重试策略上各有取舍。
 */
export interface Transport {
    name: string;
    /** 是否可用（如 sendBeacon 不存在则不可用） */
    isSupported(): boolean;
    /** 发送一批事件，返回结果 */
    send(url: string, payload: ReguardEvent[] | Record<string, unknown>): Promise<SendResult>;
}
