import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { XhrTransport } from "../../src/transport/xhr";

class MockXHR {
    readyState = 0;
    status = 0;
    onreadystatechange: ((ev: Event) => void) | null = null;
    onerror: ((ev: Event) => void) | null = null;
    ontimeout: ((ev: Event) => void) | null = null;
    open: ReturnType<typeof vi.fn>;
    setRequestHeader: ReturnType<typeof vi.fn>;
    send: ReturnType<typeof vi.fn>;

    constructor() {
        this.open = vi.fn();
        this.setRequestHeader = vi.fn();
        this.send = vi.fn();
        (globalThis as { __lastMockXHR?: MockXHR }).__lastMockXHR = this;
    }
}

function getLastXHR(): MockXHR {
    const xhr = (globalThis as { __lastMockXHR?: MockXHR }).__lastMockXHR;
    if (!xhr) throw new Error("No MockXHR instance created");
    return xhr;
}

function respond(status: number): void {
    const xhr = getLastXHR();
    xhr.status = status;
    xhr.readyState = 4;
    xhr.onreadystatechange?.(new Event("readystatechange"));
}

function errorOut(): void {
    getLastXHR().onerror?.(new Event("error"));
}

function timeOut(): void {
    getLastXHR().ontimeout?.(new Event("timeout"));
}

describe("XhrTransport", () => {
    let transport: XhrTransport;
    const url = "https://c.test/r";
    const payload = { type: "test", timestamp: 1 };

    beforeEach(() => {
        transport = new XhrTransport();
        vi.stubGlobal("XMLHttpRequest", MockXHR);
    });

    afterEach(() => {
        vi.unstubAllGlobals();
    });

    it("name === 'xhr'", () => {
        expect(transport.name).toBe("xhr");
    });

    it("isSupported() returns true", () => {
        expect(transport.isSupported()).toBe(true);
    });

    it("send() opens a POST request and sets the Content-Type header", async () => {
        const p = transport.send(url, payload);
        const xhr = getLastXHR();

        expect(xhr.open).toHaveBeenCalledWith("POST", url, true);
        expect(xhr.setRequestHeader).toHaveBeenCalledWith("Content-Type", "application/json");
        respond(200);
        await p;
    });

    it("send() resolves success for readyState 4 + 2xx", async () => {
        const p = transport.send(url, payload);
        respond(200);
        const result = await p;
        expect(result).toEqual({ success: true, retryable: false, status: 200 });
    });

    it("send() resolves retryable failure for 5xx", async () => {
        const p = transport.send(url, payload);
        respond(500);
        const result = await p;
        expect(result).toEqual({ success: false, retryable: true, status: 500 });
    });

    it("send() resolves retryable failure for 429", async () => {
        const p = transport.send(url, payload);
        respond(429);
        const result = await p;
        expect(result).toEqual({ success: false, retryable: true, status: 429 });
    });

    it("send() resolves non-retryable failure for 400", async () => {
        const p = transport.send(url, payload);
        respond(400);
        const result = await p;
        expect(result).toEqual({ success: false, retryable: false, status: 400 });
    });

    it("send() resolves retryable failure on error", async () => {
        const p = transport.send(url, payload);
        errorOut();
        const result = await p;
        expect(result).toEqual({ success: false, retryable: true });
    });

    it("send() resolves retryable failure on timeout", async () => {
        const p = transport.send(url, payload);
        timeOut();
        const result = await p;
        expect(result).toEqual({ success: false, retryable: true });
    });
});
