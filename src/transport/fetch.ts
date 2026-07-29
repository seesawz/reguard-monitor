import type { ReguardEvent } from "../type";
import type { SendResult, Transport } from "../type/transport";
import { getWindow } from "../utils/env";

/** fetch 通道：支持响应码判断，用于区分可重试/不可重试错误 */
export class FetchTransport implements Transport {
    name = "fetch";

    isSupported(): boolean {
        const win = getWindow();
        return !!win && typeof win.fetch === "function";
    }

    async send(url: string, payload: ReguardEvent[] | Record<string, unknown>): Promise<SendResult> {
        const win = getWindow();
        if (!win || typeof win.fetch !== "function") {
            return { success: false, retryable: false };
        }
        try {
            const res = await win.fetch(url, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(payload),
                keepalive: true,
                credentials: "include",
            });
            // 2xx 视为成功；5xx / 429 可重试；4xx 不可重试
            const retryable = res.status >= 500 || res.status === 429;
            return { success: res.ok, retryable, status: res.status };
        } catch (error) {
            // 网络错误可重试
            return { success: false, retryable: true, error };
        }
    }
}
