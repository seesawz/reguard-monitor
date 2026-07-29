import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { SessionManager } from "../../src/core/session";
import { SESSION_DEFAULTS } from "../../src/utils/constant";

describe("SessionManager", () => {
    beforeEach(() => {
        vi.useFakeTimers();
        vi.setSystemTime(new Date("2024-01-01T00:00:00Z"));
    });

    afterEach(() => {
        vi.useRealTimers();
    });

    it("构造器创建包含 id/startedAt/sequence 的会话", () => {
        const sm = new SessionManager({ idleTimeout: 1000, persist: true });
        const session = sm.getSession();
        expect(typeof session.id).toBe("string");
        expect(session.id.length).toBeGreaterThan(0);
        expect(typeof session.startedAt).toBe("number");
        expect(session.sequence).toBe(1);
        expect(session.crashed).toBe(false);
    });

    it("getSession 在空闲超时内返回同一会话并更新 lastActivityAt", () => {
        const sm = new SessionManager({ idleTimeout: 1000, persist: true });
        const s1 = sm.getSession();
        const firstActivity = s1.lastActivityAt;

        vi.advanceTimersByTime(500);
        const s2 = sm.getSession();

        expect(s2.id).toBe(s1.id);
        expect(s2.lastActivityAt).toBeGreaterThan(firstActivity);
        expect(s2.sequence).toBe(1);
    });

    it("空闲超时后返回新会话且 sequence 自增", () => {
        const sm = new SessionManager({ idleTimeout: 1000, persist: true });
        const s1 = sm.getSession();
        expect(s1.sequence).toBe(1);

        vi.advanceTimersByTime(1001);
        const s2 = sm.getSession();

        expect(s2.id).not.toBe(s1.id);
        expect(s2.sequence).toBe(2);
        expect(s2.crashed).toBe(false);
    });

    it("markCrashed 设置 crashed=true 并持久化到 sessionStorage", () => {
        const sm = new SessionManager({ idleTimeout: 1000, persist: true });
        const session = sm.getSession();
        expect(session.crashed).toBe(false);

        sm.markCrashed();

        const raw = sessionStorage.getItem(SESSION_DEFAULTS.storageKey);
        expect(raw).toBeTruthy();
        const stored = JSON.parse(raw!);
        expect(stored.crashed).toBe(true);
        expect(stored.id).toBe(session.id);
    });

    it("reset 创建新会话", () => {
        const sm = new SessionManager({ idleTimeout: 1000, persist: true });
        const s1 = sm.getSession();

        sm.reset();
        const s2 = sm.getSession();

        expect(s2.id).not.toBe(s1.id);
        expect(s2.sequence).toBe(s1.sequence + 1);
        expect(s2.crashed).toBe(false);
    });

    it("reset 持久化新会话到 sessionStorage", () => {
        const sm = new SessionManager({ idleTimeout: 1000, persist: true });
        sm.getSession();
        sm.reset();

        const raw = sessionStorage.getItem(SESSION_DEFAULTS.storageKey);
        expect(raw).toBeTruthy();
        const stored = JSON.parse(raw!);
        expect(stored.sequence).toBe(2);
    });

    it("persist:true 时刷新后新 SessionManager 读取已存储会话", () => {
        const sm1 = new SessionManager({ idleTimeout: 100000, persist: true });
        const s1 = sm1.getSession();

        // 模拟刷新：新建 SessionManager 应读取 sessionStorage 中的会话
        const sm2 = new SessionManager({ idleTimeout: 100000, persist: true });
        const s2 = sm2.getSession();

        expect(s2.id).toBe(s1.id);
        expect(s2.sequence).toBe(s1.sequence);
    });

    it("已存储会话超过空闲超时后刷新会创建新会话", () => {
        const sm1 = new SessionManager({ idleTimeout: 1000, persist: true });
        const s1 = sm1.getSession();

        vi.advanceTimersByTime(1001);

        const sm2 = new SessionManager({ idleTimeout: 1000, persist: true });
        const s2 = sm2.getSession();

        expect(s2.id).not.toBe(s1.id);
        expect(s2.sequence).toBe(s1.sequence + 1);
    });

    it("persist:false 不写入 sessionStorage", () => {
        const sm = new SessionManager({ idleTimeout: 1000, persist: false });
        sm.getSession();
        expect(sessionStorage.getItem(SESSION_DEFAULTS.storageKey)).toBeNull();
    });
});
