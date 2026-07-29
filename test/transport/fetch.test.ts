import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { FetchTransport } from "../../src/transport/fetch";

describe("FetchTransport", () => {
    let transport: FetchTransport;
    const url = "https://c.test/r";
    const payload = { type: "test", timestamp: 1 };

    beforeEach(() => {
        transport = new FetchTransport();
    });

    afterEach(() => {
        vi.unstubAllGlobals();
    });

    it("name === 'fetch'", () => {
        expect(transport.name).toBe("fetch");
    });

    it("isSupported() returns true when window.fetch is a function", () => {
        vi.stubGlobal("fetch", vi.fn());
        expect(transport.isSupported()).toBe(true);
    });

    it("isSupported() returns false when window.fetch is missing", () => {
        vi.stubGlobal("fetch", undefined);
        expect(transport.isSupported()).toBe(false);
    });

    it("send() returns success for ok 2xx response", async () => {
        const fetchMock = vi.fn(() => Promise.resolve({ ok: true, status: 200 }));
        vi.stubGlobal("fetch", fetchMock);

        const result = await transport.send(url, payload);

        expect(result).toEqual({ success: true, retryable: false, status: 200 });
        expect(fetchMock).toHaveBeenCalledTimes(1);
        expect(fetchMock).toHaveBeenCalledWith(
            url,
            expect.objectContaining({
                method: "POST",
                body: JSON.stringify(payload),
            }),
        );
    });

    it("send() returns retryable failure for 500", async () => {
        const fetchMock = vi.fn(() => Promise.resolve({ ok: false, status: 500 }));
        vi.stubGlobal("fetch", fetchMock);

        const result = await transport.send(url, payload);
        expect(result).toEqual({ success: false, retryable: true, status: 500 });
    });

    it("send() returns retryable failure for 429", async () => {
        const fetchMock = vi.fn(() => Promise.resolve({ ok: false, status: 429 }));
        vi.stubGlobal("fetch", fetchMock);

        const result = await transport.send(url, payload);
        expect(result).toEqual({ success: false, retryable: true, status: 429 });
    });

    it("send() returns non-retryable failure for 400", async () => {
        const fetchMock = vi.fn(() => Promise.resolve({ ok: false, status: 400 }));
        vi.stubGlobal("fetch", fetchMock);

        const result = await transport.send(url, payload);
        expect(result).toEqual({ success: false, retryable: false, status: 400 });
    });

    it("send() returns retryable failure on fetch rejection", async () => {
        const fetchMock = vi.fn(() => Promise.reject(new Error("network")));
        vi.stubGlobal("fetch", fetchMock);

        const result = await transport.send(url, payload);
        expect(result.success).toBe(false);
        expect(result.retryable).toBe(true);
        expect(result.error).toBeInstanceOf(Error);
    });

    it("send() returns non-retryable failure when fetch is unsupported", async () => {
        vi.stubGlobal("fetch", undefined);
        const result = await transport.send(url, payload);
        expect(result).toEqual({ success: false, retryable: false });
    });
});
