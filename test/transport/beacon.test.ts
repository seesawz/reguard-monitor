import { describe, it, expect, vi, beforeEach } from "vitest";
import { BeaconTransport } from "../../src/transport/beacon";

describe("BeaconTransport", () => {
    let transport: BeaconTransport;
    const url = "https://c.test/r";
    const payload = { type: "test", timestamp: 1 };

    beforeEach(() => {
        transport = new BeaconTransport();
        // fresh stub each test so call history never accumulates
        navigator.sendBeacon = vi.fn(() => true);
    });

    it("name === 'beacon'", () => {
        expect(transport.name).toBe("beacon");
    });

    it("isSupported() returns true when navigator.sendBeacon is a function", () => {
        expect(transport.isSupported()).toBe(true);
    });

    it("isSupported() returns false when navigator.sendBeacon is missing", () => {
        const original = navigator.sendBeacon;
        navigator.sendBeacon = undefined as unknown as Navigator["sendBeacon"];
        expect(transport.isSupported()).toBe(false);
        navigator.sendBeacon = original;
    });

    it("send() queues via sendBeacon with an application/json Blob and returns success", async () => {
        const sendBeacon = vi.fn(() => true);
        navigator.sendBeacon = sendBeacon;

        const result = await transport.send(url, payload);

        expect(result).toEqual({ success: true, retryable: false });
        expect(sendBeacon).toHaveBeenCalledTimes(1);
        expect(sendBeacon).toHaveBeenCalledWith(url, expect.any(Blob));

        const blob = sendBeacon.mock.calls[0][1] as Blob;
        expect(blob.type).toBe("application/json");
        expect(await blob.text()).toBe(JSON.stringify(payload));
    });

    it("send() returns retryable failure when sendBeacon returns false", async () => {
        const sendBeacon = vi.fn(() => false);
        navigator.sendBeacon = sendBeacon;

        const result = await transport.send(url, payload);

        expect(result).toEqual({ success: false, retryable: true });
        expect(sendBeacon).toHaveBeenCalledTimes(1);
    });

    it("send() returns retryable failure when sendBeacon throws", async () => {
        const sendBeacon = vi.fn(() => {
            throw new Error("boom");
        });
        navigator.sendBeacon = sendBeacon;

        const result = await transport.send(url, payload);

        expect(result).toMatchObject({ success: false, retryable: true });
        expect(result.error).toBeInstanceOf(Error);
        expect(sendBeacon).toHaveBeenCalledTimes(1);
    });

    it("send() returns non-retryable failure when sendBeacon is unsupported", async () => {
        navigator.sendBeacon = undefined as unknown as Navigator["sendBeacon"];

        const result = await transport.send(url, payload);

        expect(result).toEqual({ success: false, retryable: false });
    });
});
