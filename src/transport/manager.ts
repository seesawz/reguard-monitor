import type { ReguardEvent } from "../type";
import type { SendResult, Transport } from "../type/transport";
import { BeaconTransport } from "./beacon";
import { FetchTransport } from "./fetch";
import { XhrTransport } from "./xhr";
import { DEFAULTS } from "../utils/constant";
import { isBrowser, isOnline } from "../utils/env";
import { logger } from "../utils/logger";

/**
 * 传输管理器：
 *  - 维护多个通道（fetch 优先，beacon 卸载场景，xhr 兜底）；
 *  - 选择首个可用通道发送；
 *  - 可重试失败按指数退避重试。
 */
export class TransportManager {
    private transports: Transport[];
    private readonly maxRetries: number;
    private readonly retryDelay: number;
    private readonly url: string;

    constructor(url: string, maxRetries: number = DEFAULTS.maxRetries, retryDelay: number = DEFAULTS.retryDelay) {
        this.url = url;
        this.maxRetries = maxRetries;
        this.retryDelay = retryDelay;
        // 顺序：fetch（有状态码）-> beacon -> xhr
        this.transports = [new FetchTransport(), new BeaconTransport(), new XhrTransport()];
    }

    /** 普通发送：选择最佳通道，失败可重试时退避重试 */
    async send(payload: ReguardEvent[] | Record<string, unknown>): Promise<SendResult> {
        if (!isBrowser() || !isOnline()) {
            return { success: false, retryable: true };
        }
        const transport = this.pick();
        if (!transport) return { success: false, retryable: false };

        let lastResult: SendResult = { success: false, retryable: false };
        for (let attempt = 0; attempt <= this.maxRetries; attempt++) {
            lastResult = await transport.send(this.url, payload);
            if (lastResult.success) {
                logger.log(`上报成功 via ${transport.name}`, Array.isArray(payload) ? payload.length : 1);
                return lastResult;
            }
            if (!lastResult.retryable) {
                logger.warn(`上报失败(不可重试) via ${transport.name}`, lastResult.status);
                return lastResult;
            }
            if (attempt < this.maxRetries) {
                const delay = Math.min(this.retryDelay * 2 ** attempt, DEFAULTS.retryMaxDelay);
                logger.warn(`上报失败(重试 ${attempt + 1}/${this.maxRetries}) ${delay}ms 后重试`, lastResult.status);
                await this.sleep(delay);
            }
        }
        return lastResult;
    }

    /** 页面卸载场景：优先 beacon（不阻塞），不重试 */
    sendOnUnload(payload: ReguardEvent[] | Record<string, unknown>): void {
        if (!isBrowser()) return;
        const beacon = this.transports.find((t) => t.name === "beacon");
        const transport = beacon?.isSupported() ? beacon : this.pick();
        if (transport) {
            void transport.send(this.url, payload);
        }
    }

    private pick(): Transport | undefined {
        return this.transports.find((t) => t.isSupported());
    }

    private sleep(ms: number): Promise<void> {
        return new Promise((resolve) => setTimeout(resolve, ms));
    }
}
