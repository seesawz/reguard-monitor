import type { ReguardEvent } from "../type";
import type { SendResult, Transport } from "../type/transport";
import { getNavigator } from "../utils/env";

/** sendBeacon 通道：页面卸载时也能可靠发出，但仅支持 POST 且无响应码 */
export class BeaconTransport implements Transport {
    name = "beacon";

    isSupported(): boolean {
        const nav = getNavigator();
        return !!nav && typeof nav.sendBeacon === "function";
    }

    async send(url: string, payload: ReguardEvent[] | Record<string, unknown>): Promise<SendResult> {
        const nav = getNavigator();
        if (!nav || typeof nav.sendBeacon !== "function") {
            return { success: false, retryable: false };
        }
        try {
            const blob = new Blob([JSON.stringify(payload)], {
                type: "application/json",
            });
            const queued = nav.sendBeacon(url, blob);
            // sendBeacon 仅返回是否加入队列，无状态码；视为成功
            return { success: queued, retryable: !queued };
        } catch (error) {
            return { success: false, retryable: true, error };
        }
    }
}
