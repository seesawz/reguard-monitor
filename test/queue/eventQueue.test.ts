import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { EventQueue } from "../../src/queue/eventQueue";
import { resolveOptions } from "../../src/core/config";
import { DB_NAME, DB_STORE } from "../../src/utils/constant";
import type { ReguardEvent } from "../../src/type";

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

function ev(i: number): ReguardEvent {
    return { type: "evt", category: "behavior", level: "info", timestamp: i, data: { i } };
}

/** 清空离线库，避免用例间离线积压串扰 */
async function clearOfflineDB(): Promise<void> {
    await new Promise<void>((resolve) => {
        const req = indexedDB.open(DB_NAME, 1);
        req.onupgradeneeded = () => {
            const db = req.result;
            if (!db.objectStoreNames.contains(DB_STORE)) {
                db.createObjectStore(DB_STORE, { autoIncrement: true });
            }
        };
        req.onsuccess = () => {
            const db = req.result;
            try {
                const tx = db.transaction(DB_STORE, "readwrite");
                tx.objectStore(DB_STORE).clear();
                tx.oncomplete = () => {
                    db.close();
                    resolve();
                };
                tx.onerror = () => {
                    db.close();
                    resolve();
                };
                tx.onabort = () => {
                    db.close();
                    resolve();
                };
            } catch {
                db.close();
                resolve();
            }
        };
        req.onerror = () => resolve();
    });
}

/** 直接查询离线库条数（EventQueue 内部 store 为私有） */
async function countOffline(): Promise<number> {
    return new Promise<number>((resolve) => {
        const req = indexedDB.open(DB_NAME, 1);
        req.onupgradeneeded = () => {
            const db = req.result;
            if (!db.objectStoreNames.contains(DB_STORE)) {
                db.createObjectStore(DB_STORE, { autoIncrement: true });
            }
        };
        req.onsuccess = () => {
            const db = req.result;
            if (!db.objectStoreNames.contains(DB_STORE)) {
                db.close();
                resolve(0);
                return;
            }
            try {
                const tx = db.transaction(DB_STORE, "readonly");
                const r = tx.objectStore(DB_STORE).count();
                r.onsuccess = () => {
                    db.close();
                    resolve(r.result as number);
                };
                r.onerror = () => {
                    db.close();
                    resolve(0);
                };
            } catch {
                db.close();
                resolve(0);
            }
        };
        req.onerror = () => resolve(0);
    });
}

function ok(): ReturnType<typeof vi.fn> {
    return vi.fn(async () => ({ ok: true, status: 200 }));
}

describe("EventQueue", () => {
    beforeEach(async () => {
        await clearOfflineDB();
    });
    afterEach(() => {
        vi.unstubAllGlobals();
    });

    it("batch 模式：不足 batchSize 不立即发送，到 batchInterval 后触发 flush", async () => {
        const fetchMock = ok();
        vi.stubGlobal("fetch", fetchMock);

        const opts = resolveOptions({
            url: "https://c.test/r",
            batchSize: 5,
            batchInterval: 50,
            maxRetries: 0,
            offlineLimit: 50,
        });
        const queue = new EventQueue(opts);

        queue.enqueue(ev(0));
        queue.enqueue(ev(1));
        await sleep(10);
        expect(fetchMock).not.toHaveBeenCalled();

        await sleep(60);
        expect(fetchMock).toHaveBeenCalledTimes(1);
        const body = JSON.parse(fetchMock.mock.calls[0][1].body);
        expect(body).toHaveLength(2);

        queue.destroy();
    });

    it("immediate 模式：enqueue 立即触发 flush", async () => {
        const fetchMock = ok();
        vi.stubGlobal("fetch", fetchMock);

        const opts = resolveOptions({
            url: "https://c.test/r",
            reportType: "immediate",
            batchSize: 5,
            batchInterval: 50,
            maxRetries: 0,
            offlineLimit: 50,
        });
        const queue = new EventQueue(opts);

        queue.enqueue(ev(0));
        await sleep(20);
        expect(fetchMock).toHaveBeenCalledTimes(1);
        const body = JSON.parse(fetchMock.mock.calls[0][1].body);
        expect(body).toHaveLength(1);
        expect(body[0].timestamp).toBe(0);

        queue.destroy();
    });

    it("发送失败且 offline:true 时事件写入离线存储", async () => {
        const fetchMock = vi.fn(async () => ({ ok: false, status: 500 }));
        vi.stubGlobal("fetch", fetchMock);

        const opts = resolveOptions({
            url: "https://c.test/r",
            reportType: "immediate",
            batchSize: 5,
            batchInterval: 50,
            maxRetries: 0,
            offlineLimit: 50,
            offline: true,
        });
        const queue = new EventQueue(opts);

        queue.enqueue(ev(0));
        await sleep(30);
        expect(fetchMock).toHaveBeenCalledTimes(1);
        expect(await countOffline()).toBe(1);

        queue.destroy();
    });

    it("发送失败且 offline:false 时事件被放回队列重试", async () => {
        let calls = 0;
        const fetchMock = vi.fn(async () => {
            calls++;
            return calls === 1 ? { ok: false, status: 500 } : { ok: true, status: 200 };
        });
        vi.stubGlobal("fetch", fetchMock);

        const opts = resolveOptions({
            url: "https://c.test/r",
            reportType: "immediate",
            batchSize: 5,
            batchInterval: 50,
            maxRetries: 0,
            offlineLimit: 50,
            offline: false,
        });
        const queue = new EventQueue(opts);

        queue.enqueue(ev(0));
        await sleep(40);
        expect(fetchMock).toHaveBeenCalledTimes(2);
        // 第二次（成功）应携带被放回的事件
        const body = JSON.parse(fetchMock.mock.calls[1][1].body);
        expect(body).toHaveLength(1);
        expect(body[0].timestamp).toBe(0);

        queue.destroy();
    });

    it("flush() 手动触发立即上报", async () => {
        const fetchMock = ok();
        vi.stubGlobal("fetch", fetchMock);

        const opts = resolveOptions({
            url: "https://c.test/r",
            batchSize: 5,
            batchInterval: 5000,
            maxRetries: 0,
            offlineLimit: 50,
        });
        const queue = new EventQueue(opts);

        queue.enqueue(ev(0));
        queue.enqueue(ev(1));
        await sleep(20);
        expect(fetchMock).not.toHaveBeenCalled();

        await queue.flush();
        expect(fetchMock).toHaveBeenCalledTimes(1);
        const body = JSON.parse(fetchMock.mock.calls[0][1].body);
        expect(body).toHaveLength(2);

        queue.destroy();
    });

    it("online 事件触发 flushOffline 补传离线积压", async () => {
        // 1. 先用失败 fetch 让事件落盘
        const failMock = vi.fn(async () => ({ ok: false, status: 500 }));
        vi.stubGlobal("fetch", failMock);

        const opts = resolveOptions({
            url: "https://c.test/r",
            reportType: "immediate",
            batchSize: 5,
            batchInterval: 50,
            maxRetries: 0,
            offlineLimit: 50,
            offline: true,
        });
        const queue = new EventQueue(opts);

        queue.enqueue(ev(0));
        await sleep(30);
        expect(await countOffline()).toBe(1);

        // 2. 切回成功 fetch，触发 online 补传
        const successMock = ok();
        vi.stubGlobal("fetch", successMock);
        window.dispatchEvent(new Event("online"));
        await sleep(40);

        expect(successMock).toHaveBeenCalledTimes(1);
        const body = JSON.parse(successMock.mock.calls[0][1].body);
        expect(body).toHaveLength(1);
        expect(body[0].timestamp).toBe(0);
        expect(await countOffline()).toBe(0);

        queue.destroy();
    });

    it("pagehide 事件用 beacon 兜底发送", async () => {
        const fetchMock = ok();
        vi.stubGlobal("fetch", fetchMock);
        const beaconMock = vi.fn(() => true);
        Object.defineProperty(navigator, "sendBeacon", {
            value: beaconMock,
            configurable: true,
            writable: true,
        });

        const opts = resolveOptions({
            url: "https://c.test/r",
            batchSize: 5,
            batchInterval: 5000,
            maxRetries: 0,
            offlineLimit: 50,
        });
        const queue = new EventQueue(opts);

        queue.enqueue(ev(0));
        queue.enqueue(ev(1));
        await sleep(10);
        expect(beaconMock).not.toHaveBeenCalled();

        window.dispatchEvent(new Event("pagehide"));
        expect(beaconMock).toHaveBeenCalledTimes(1);

        queue.destroy();
    });

    it("destroy() 移除事件监听，后续 online/pagehide 不再触发上报", async () => {
        const fetchMock = ok();
        vi.stubGlobal("fetch", fetchMock);
        const beaconMock = vi.fn(() => true);
        Object.defineProperty(navigator, "sendBeacon", {
            value: beaconMock,
            configurable: true,
            writable: true,
        });

        const opts = resolveOptions({
            url: "https://c.test/r",
            batchSize: 5,
            batchInterval: 5000,
            maxRetries: 0,
            offlineLimit: 50,
        });
        const queue = new EventQueue(opts);
        queue.destroy();

        window.dispatchEvent(new Event("pagehide"));
        window.dispatchEvent(new Event("online"));
        await sleep(20);

        expect(beaconMock).not.toHaveBeenCalled();
        expect(fetchMock).not.toHaveBeenCalled();
    });
});
