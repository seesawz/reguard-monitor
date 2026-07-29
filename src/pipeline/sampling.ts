import type { ReguardEvent } from "../type";
import type { SamplingConfig } from "../type/options";
import type { SessionInfo } from "../type/session";
import { logger } from "../utils/logger";

/**
 * 采样与限流器：
 *  - 通用/错误采样率（基于事件哈希做确定性采样，保证同一事件结果稳定）；
 *  - 节流：单类型事件在窗口内最多 maxEventsPerWindow 条；
 *  - 去重：同一错误（type+message+source）在 dedupeWindow 内仅上报一次。
 */
export class Sampler {
    private readonly config: Required<SamplingConfig>;
    /** 节流计数：type -> { windowStart, count } */
    private throttleMap = new Map<string, { windowStart: number; count: number }>();
    /** 去重缓存：key -> 首次时间戳 */
    private dedupeMap = new Map<string, number>();

    constructor(config: Required<SamplingConfig>) {
        this.config = config;
    }

    /** 返回 true 表示放行，false 表示丢弃 */
    allow(event: ReguardEvent): boolean {
        // 1. 采样
        if (!this.sample(event)) {
            logger.log("事件被采样丢弃", event.type);
            return false;
        }

        // 2. 节流（错误事件不受节流限制，保证错误优先上报）
        if (event.category !== "error" && !this.throttle(event)) {
            return false;
        }

        // 3. 错误去重
        if (event.category === "error" && !this.dedupe(event)) {
            return false;
        }

        return true;
    }

    private sample(event: ReguardEvent): boolean {
        const rate = event.category === "error" ? this.config.errorSampleRate : this.config.sampleRate;
        if (rate >= 1) return true;
        if (rate <= 0) return false;
        // 确定性采样：同一事件哈希稳定映射到 0~1
        const hash = this.hash(this.eventKey(event));
        return hash % 1000 < rate * 1000;
    }

    private throttle(event: ReguardEvent): boolean {
        const now = Date.now();
        const entry = this.throttleMap.get(event.type);
        if (!entry || now - entry.windowStart >= this.config.throttleWindow) {
            this.throttleMap.set(event.type, { windowStart: now, count: 1 });
            return true;
        }
        entry.count++;
        return entry.count <= this.config.maxEventsPerWindow;
    }

    private dedupe(event: ReguardEvent): boolean {
        const key = this.dedupeKey(event);
        const now = Date.now();
        const firstSeen = this.dedupeMap.get(key);
        if (firstSeen && now - firstSeen < this.config.dedupeWindow) {
            return false;
        }
        this.dedupeMap.set(key, now);
        this.cleanupDedupe(now);
        return true;
    }

    private dedupeKey(event: ReguardEvent): string {
        const source =
            (event.data?.fileName as string | undefined) ??
            (event.data?.url as string | undefined) ??
            (event.data?.pathName as string | undefined) ??
            "";
        return `${event.type}:${event.message ?? ""}:${source}`;
    }

    private eventKey(event: ReguardEvent): string {
        return `${event.type}:${event.message ?? ""}:${JSON.stringify(event.data ?? {})}`;
    }

    private cleanupDedupe(now: number): void {
        if (this.dedupeMap.size < 200) return;
        for (const [k, t] of this.dedupeMap) {
            if (now - t >= this.config.dedupeWindow) this.dedupeMap.delete(k);
        }
    }

    /** 简单字符串哈希（djb2） */
    private hash(str: string): number {
        let h = 5381;
        for (let i = 0; i < str.length; i++) {
            h = ((h << 5) + h + str.charCodeAt(i)) | 0;
        }
        return Math.abs(h);
    }

    /** 标注会话用于采样记录（保留接口以便扩展） */
    noteSession(_session: SessionInfo): void {
        // 预留：可按会话维度采样
    }
}
