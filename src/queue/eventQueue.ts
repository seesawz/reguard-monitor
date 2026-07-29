import type { ReguardEvent, ResolvedReguardOptions } from "../type";
import { TransportManager } from "../transport/manager";
import { OfflineStore } from "./offlineStore";
import { DEFAULTS } from "../utils/constant";
import { isBrowser, isOnline } from "../utils/env";
import { logger } from "../utils/logger";

/**
 * 事件队列与上报调度：
 *  - 内存队列按 batchSize / batchInterval 批量上报；
 *  - immediate 模式立即上报；
 *  - 上报失败写入 IndexedDB 离线存储，网络恢复后补传；
 *  - 页面卸载时用 beacon 兜底发送。
 */
export class EventQueue {
    private queue: ReguardEvent[] = [];
    private timer: ReturnType<typeof setTimeout> | null = null;
    private flushing = false;
    private readonly transport: TransportManager;
    private readonly offline: OfflineStore;
    private readonly options: ResolvedReguardOptions;
    private readonly unloadHandler: () => void;
    private readonly onlineHandler: () => void;

    constructor(options: ResolvedReguardOptions) {
        this.options = options;
        this.transport = new TransportManager(options.url, options.maxRetries, options.retryDelay);
        this.offline = new OfflineStore(options.offlineLimit);
        this.unloadHandler = () => this.handleUnload();
        this.onlineHandler = () => this.flushOffline();

        if (isBrowser()) {
            window.addEventListener("pagehide", this.unloadHandler);
            window.addEventListener("online", this.onlineHandler);
            // 首次启动若有离线积压，尝试补传
            if (isOnline()) {
                void this.flushOffline();
            }
        }
    }

    enqueue(event: ReguardEvent): void {
        this.queue.push(event);

        if (this.options.reportType === "immediate") {
            void this.flush();
            return;
        }
        if (this.queue.length >= this.options.batchSize) {
            void this.flush();
        } else {
            this.scheduleFlush();
        }
    }

    /** 立即触发一次批量上报 */
    async flush(): Promise<void> {
        if (this.flushing || this.queue.length === 0) return;
        this.flushing = true;
        if (this.timer) {
            clearTimeout(this.timer);
            this.timer = null;
        }
        const batch = this.queue.splice(0, this.options.batchSize);
        const result = await this.transport.send(batch);
        if (!result.success) {
            // 失败落盘，等待网络恢复补传
            if (this.options.offline && this.offline.isSupported()) {
                await this.offline.add(batch);
            } else {
                // 不支持离线则放回队列头部，下次重试
                this.queue.unshift(...batch);
            }
        }
        this.flushing = false;

        // 若仍有积压，按模式继续 flush
        if (this.queue.length > 0) {
            if (
                this.options.reportType === "immediate" ||
                this.queue.length >= this.options.batchSize
            ) {
                void this.flush();
            } else {
                this.scheduleFlush();
            }
        }
    }

    /** 补传离线积压数据 */
    async flushOffline(): Promise<void> {
        if (!this.options.offline || !this.offline.isSupported() || !isOnline()) return;
        let drained = await this.offline.drain(DEFAULTS.offlineFlushBatch);
        while (drained.length > 0) {
            const result = await this.transport.send(drained);
            if (!result.success) {
                // 仍失败，放回离线库停止本轮补传
                await this.offline.add(drained);
                break;
            }
            drained = await this.offline.drain(DEFAULTS.offlineFlushBatch);
        }
        logger.log("离线补传完成");
    }

    /** 页面卸载：把内存队列用 beacon 兜底发出 */
    private handleUnload(): void {
        if (this.queue.length === 0) return;
        const batch = this.queue.splice(0, this.queue.length);
        this.transport.sendOnUnload(batch);
    }

    private scheduleFlush(): void {
        if (this.timer) return;
        this.timer = setTimeout(() => {
            this.timer = null;
            void this.flush();
        }, this.options.batchInterval);
    }

    destroy(): void {
        if (this.timer) clearTimeout(this.timer);
        if (isBrowser()) {
            window.removeEventListener("pagehide", this.unloadHandler);
            window.removeEventListener("online", this.onlineHandler);
        }
    }
}
