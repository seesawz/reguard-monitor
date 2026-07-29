import { describe, it, expect, vi, afterEach } from "vitest";
import { TransportManager } from "../../src/transport/manager";
import { BeaconTransport } from "../../src/transport/beacon";

describe("TransportManager", () => {
    const url = "https://c.test/r";
    const payload = { type: "test", timestamp: 1 };

    afterEach(() => {
        vi.unstubAllGlobals();
        vi.useRealTimers();
        Object.defineProperty(navigator, "onLine", { value: true, configurable: true });
    });

    it("send() returns immediately on success with a single attempt", async () => {
        const fetchMock = vi.fn(() => Promise.resolve({ ok: true, status: 200 }));
        vi.stubGlobal("fetch", fetchMock);

        const manager = new TransportManager(url, 3, 1000);
        const result = await manager.send(payload);

        expect(result).toEqual({ success: true, retryable: false, status: 200 });
        expect(fetchMock).toHaveBeenCalledTimes(1);
    });

    it("send() retries retryable failure up to maxRetries with exponential backoff", async () => {
        vi.useFakeTimers();
        const fetchMock = vi.fn(() => Promise.resolve({ ok: false, status: 500 }));
        vi.stubGlobal("fetch", fetchMock);

        const manager = new TransportManager(url, 2, 1000);
        const p = manager.send(payload);

        await vi.advanceTimersByTimeAsync(10000);
        const result = await p;

        expect(result).toEqual({ success: false, retryable: true, status: 500 });
        expect(fetchMock).toHaveBeenCalledTimes(3);
    });

    it("send() does NOT retry on non-retryable failure (400)", async () => {
        const fetchMock = vi.fn(() => Promise.resolve({ ok: false, status: 400 }));
        vi.stubGlobal("fetch", fetchMock);

        const manager = new TransportManager(url, 3, 1000);
        const result = await manager.send(payload);

        expect(result).toEqual({ success: false, retryable: false, status: 400 });
        expect(fetchMock).toHaveBeenCalledTimes(1);
    });

    it("send() with maxRetries=0 does not retry retryable failures", async () => {
        vi.useFakeTimers();
        const fetchMock = vi.fn(() => Promise.resolve({ ok: false, status: 500 }));
        vi.stubGlobal("fetch", fetchMock);

        const manager = new TransportManager(url, 0, 1000);
        const p = manager.send(payload);

        await vi.advanceTimersByTimeAsync(10000);
        const result = await p;

        expect(result).toEqual({ success: false, retryable: true, status: 500 });
        expect(fetchMock).toHaveBeenCalledTimes(1);
    });

    it("send() returns retryable failure without calling transport when offline", async () => {
        Object.defineProperty(navigator, "onLine", { value: false, configurable: true });
        const fetchMock = vi.fn(() => Promise.resolve({ ok: true, status: 200 }));
        vi.stubGlobal("fetch", fetchMock);

        const manager = new TransportManager(url, 3, 1000);
        const result = await manager.send(payload);

        expect(result).toEqual({ success: false, retryable: true });
        expect(fetchMock).not.toHaveBeenCalled();
    });

    it("sendOnUnload() calls the beacon transport's send", () => {
        const sendSpy = vi.spyOn(BeaconTransport.prototype, "send").mockResolvedValue({
            success: true,
            retryable: false,
        });

        const manager = new TransportManager(url, 3, 1000);
        manager.sendOnUnload(payload);

        expect(sendSpy).toHaveBeenCalledWith(url, payload);
    });

    it("sendOnUnload() falls back to a supported transport when beacon unsupported", () => {
        Object.defineProperty(navigator, "sendBeacon", { value: undefined, configurable: true });
        const fetchMock = vi.fn(() => Promise.resolve({ ok: true, status: 200 }));
        vi.stubGlobal("fetch", fetchMock);

        const manager = new TransportManager(url, 3, 1000);
        manager.sendOnUnload(payload);

        expect(fetchMock).toHaveBeenCalledTimes(1);
    });
});
