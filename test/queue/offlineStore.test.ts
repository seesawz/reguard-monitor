import { describe, it, expect, beforeEach } from "vitest";
import { OfflineStore } from "../../src/queue/offlineStore";
import { DB_NAME, DB_STORE } from "../../src/utils/constant";
import type { ReguardEvent } from "../../src/type";

function ev(i: number): ReguardEvent {
    return { type: "x", category: "system", level: "info", timestamp: i, data: { i } };
}

/** 清空离线库，避免用例间数据串扰（IndexedDB 在文件内持久存在） */
async function clearDB(): Promise<void> {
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

beforeEach(async () => {
    await clearDB();
});

describe("OfflineStore", () => {
    it("isSupported() 在浏览器+indexedDB 环境下返回 true", () => {
        const store = new OfflineStore(100);
        expect(store.isSupported()).toBe(true);
    });

    it("add() 写入后 count() 返回存储条数", async () => {
        const store = new OfflineStore(100);
        await store.add([ev(0), ev(1), ev(2)]);
        expect(await store.count()).toBe(3);
    });

    it("drain() 按 FIFO 返回最早的 count 条并删除", async () => {
        const store = new OfflineStore(100);
        await store.add([ev(0), ev(1), ev(2), ev(3)]);

        const first = await store.drain(2);
        expect(first).toHaveLength(2);
        expect(first[0].timestamp).toBe(0);
        expect(first[1].timestamp).toBe(1);
        expect(await store.count()).toBe(2);

        const rest = await store.drain(2);
        expect(rest).toHaveLength(2);
        expect(rest[0].timestamp).toBe(2);
        expect(rest[1].timestamp).toBe(3);
        expect(await store.count()).toBe(0);
    });

    it("drain() 请求数量大于存量时返回全部", async () => {
        const store = new OfflineStore(100);
        await store.add([ev(0), ev(1)]);
        const drained = await store.drain(10);
        expect(drained).toHaveLength(2);
        expect(await store.count()).toBe(0);
    });

    it("limit 限制：超过容量丢弃最旧数据", async () => {
        const store = new OfflineStore(3);
        await store.add([ev(0), ev(1), ev(2), ev(3), ev(4)]);
        expect(await store.count()).toBe(3);
        const drained = await store.drain(3);
        expect(drained.map((e) => e.timestamp)).toEqual([2, 3, 4]);
    });

    it("add([]) 为空数组时是 no-op", async () => {
        const store = new OfflineStore(100);
        await store.add([]);
        expect(await store.count()).toBe(0);
    });

    it("多次 add 累积存储", async () => {
        const store = new OfflineStore(100);
        await store.add([ev(0)]);
        await store.add([ev(1), ev(2)]);
        expect(await store.count()).toBe(3);
        const drained = await store.drain(3);
        expect(drained.map((e) => e.timestamp)).toEqual([0, 1, 2]);
    });
});
