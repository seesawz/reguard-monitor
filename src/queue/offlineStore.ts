import type { ReguardEvent } from "../type";
import { DB_NAME, DB_STORE } from "../utils/constant";
import { isBrowser } from "../utils/env";
import { logger } from "../utils/logger";

/**
 * IndexedDB 离线持久化：
 *  - 网络中断或上报失败时，事件落盘；
 *  - 网络恢复后批量补传；
 *  - 超过容量上限时丢弃最旧数据。
 *
 * 不支持 IndexedDB 的环境（如隐私模式/旧浏览器）静默降级为纯内存。
 */
export class OfflineStore {
    private dbPromise: Promise<IDBDatabase | null> | null = null;
    private supported = false;
    private readonly limit: number;

    constructor(limit: number) {
        this.limit = limit;
        this.supported = isBrowser() && typeof indexedDB !== "undefined";
        if (this.supported) {
            this.dbPromise = this.open();
        }
    }

    isSupported(): boolean {
        return this.supported;
    }

    async add(events: ReguardEvent[]): Promise<void> {
        if (!this.supported || events.length === 0) return;
        const db = await this.dbPromise;
        if (!db) return;
        try {
            const tx = db.transaction(DB_STORE, "readwrite");
            const store = tx.objectStore(DB_STORE);
            for (const ev of events) {
                store.add(ev);
            }
            await this.promisifyTx(tx);
            await this.enforceLimit();
        } catch (e) {
            logger.warn("离线写入失败", e);
        }
    }

    /** 取出最早的 count 条并从库中删除 */
    async drain(count: number): Promise<ReguardEvent[]> {
        if (!this.supported) return [];
        const db = await this.dbPromise;
        if (!db) return [];
        try {
            const tx = db.transaction(DB_STORE, "readwrite");
            const store = tx.objectStore(DB_STORE);
            const result: ReguardEvent[] = [];
            const cursorReq = store.openCursor();
            const collected = await new Promise<ReguardEvent[]>((resolve) => {
                cursorReq.onsuccess = () => {
                    const cursor = cursorReq.result;
                    if (cursor && result.length < count) {
                        result.push(cursor.value as ReguardEvent);
                        cursor.delete();
                        cursor.continue();
                    } else {
                        resolve(result);
                    }
                };
                cursorReq.onerror = () => resolve(result);
            });
            await this.promisifyTx(tx);
            return collected;
        } catch (e) {
            logger.warn("离线读取失败", e);
            return [];
        }
    }

    async count(): Promise<number> {
        if (!this.supported) return 0;
        const db = await this.dbPromise;
        if (!db) return 0;
        try {
            const tx = db.transaction(DB_STORE, "readonly");
            const store = tx.objectStore(DB_STORE);
            return await this.promisifyReq<number>(store.count());
        } catch {
            return 0;
        }
    }

    private open(): Promise<IDBDatabase | null> {
        return new Promise((resolve) => {
            try {
                const req = indexedDB.open(DB_NAME, 1);
                req.onupgradeneeded = () => {
                    const db = req.result;
                    if (!db.objectStoreNames.contains(DB_STORE)) {
                        db.createObjectStore(DB_STORE, { autoIncrement: true });
                    }
                };
                req.onsuccess = () => resolve(req.result);
                req.onerror = () => resolve(null);
            } catch {
                resolve(null);
            }
        });
    }

    private enforceLimit(): Promise<void> {
        return this.count().then((total) => {
            if (total > this.limit) {
                return this.drain(total - this.limit).then(() => undefined);
            }
            return undefined;
        });
    }

    private promisifyTx(tx: IDBTransaction): Promise<void> {
        return new Promise((resolve) => {
            tx.oncomplete = () => resolve();
            tx.onerror = () => resolve();
            tx.onabort = () => resolve();
        });
    }

    private promisifyReq<T>(req: IDBRequest<T>): Promise<T> {
        return new Promise((resolve, reject) => {
            req.onsuccess = () => resolve(req.result);
            req.onerror = () => reject(req.error);
        });
    }
}
