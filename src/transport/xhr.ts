import type { ReguardEvent } from "../type";
import type { SendResult, Transport } from "../type/transport";

/** XMLHttpRequest 通道：最广兼容的降级方案 */
export class XhrTransport implements Transport {
    name = "xhr";

    isSupported(): boolean {
        return typeof XMLHttpRequest !== "undefined";
    }

    send(url: string, payload: ReguardEvent[] | Record<string, unknown>): Promise<SendResult> {
        if (typeof XMLHttpRequest === "undefined") {
            return Promise.resolve({ success: false, retryable: false });
        }
        return new Promise((resolve) => {
            const xhr = new XMLHttpRequest();
            xhr.open("POST", url, true);
            xhr.setRequestHeader("Content-Type", "application/json");
            xhr.onreadystatechange = () => {
                if (xhr.readyState !== 4) return;
                const status = xhr.status;
                const success = status >= 200 && status < 300;
                const retryable = status === 0 || status >= 500 || status === 429;
                resolve({ success, retryable, status });
            };
            xhr.onerror = () => resolve({ success: false, retryable: true });
            xhr.ontimeout = () => resolve({ success: false, retryable: true });
            try {
                xhr.send(JSON.stringify(payload));
            } catch (error) {
                resolve({ success: false, retryable: true, error });
            }
        });
    }
}
