import { vi, beforeAll, beforeEach } from "vitest";
import "fake-indexeddb/auto";

/**
 * 全局测试环境 setup：
 * jsdom 提供 window/document/navigator/localStorage/sessionStorage/Event/XMLHttpRequest/Blob。
 * 以下补齐 SDK 依赖但 jsdom 缺失的浏览器 API。
 */

beforeAll(() => {
    // PerformanceObserver
    class MockPerformanceObserver {
        static supportedEntryTypes = [
            "element",
            "event",
            "first-input",
            "largest-contentful-paint",
            "layout-shift",
            "longtask",
            "navigation",
            "paint",
            "resource",
        ];
        private cb: (list: PerformanceObserverEntryList) => void;
        constructor(cb: (list: PerformanceObserverEntryList) => void) {
            this.cb = cb;
        }
        observe(_options: PerformanceObserverInit): void {}
        disconnect(): void {}
        takeRecords(): PerformanceEntry[] {
            return [];
        }
        // 测试中可通过此方法手动触发回调
        static trigger(_entries: PerformanceEntry[]): void {}
    }
    vi.stubGlobal("PerformanceObserver", MockPerformanceObserver);

    // sendBeacon
    if (!navigator.sendBeacon) {
        Object.defineProperty(navigator, "sendBeacon", {
            value: vi.fn(() => true),
            configurable: true,
            writable: true,
        });
    }

    // fetch
    vi.stubGlobal("fetch", vi.fn(() => Promise.resolve({ ok: true, status: 200 })));

    // performance.getEntriesByType 默认返回空（个别测试可覆盖）
    if (!performance.getEntriesByType) {
        performance.getEntriesByType = vi.fn(() => []) as never;
    }
});

beforeEach(() => {
    // 每个用例前清空 sessionStorage / localStorage，避免会话/缓存串扰
    sessionStorage.clear();
    localStorage.clear();
});
