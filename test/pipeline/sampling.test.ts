import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { Sampler } from "../../src/pipeline/sampling";
import type { ReguardEvent } from "../../src/type";
import type { SamplingConfig } from "../../src/type/options";

function cfg(over: Partial<Required<SamplingConfig>> = {}): Required<SamplingConfig> {
    return {
        sampleRate: 1,
        errorSampleRate: 1,
        dedupeWindow: 5000,
        throttleWindow: 60000,
        maxEventsPerWindow: 50,
        ...over,
    };
}

function ev(over: Partial<ReguardEvent> = {}): ReguardEvent {
    return { type: "pv", category: "behavior", level: "info", timestamp: 0, ...over };
}

function err(over: Partial<ReguardEvent> = {}): ReguardEvent {
    return {
        type: "js_error",
        category: "error",
        level: "error",
        message: "boom",
        data: { fileName: "a.js" },
        timestamp: 0,
        ...over,
    };
}

describe("Sampler", () => {
    beforeEach(() => {
        vi.useFakeTimers();
        // 使用非零起点：源码去重用 `if (firstSeen && ...)` 判断，时间戳为 0 会被视作 falsy
        vi.setSystemTime(1000);
    });
    afterEach(() => {
        vi.useRealTimers();
    });

    it("sampleRate=1 放行所有非错误事件；sampleRate=0 丢弃所有非错误事件", () => {
        const s1 = new Sampler(cfg({ sampleRate: 1 }));
        expect(s1.allow(ev())).toBe(true);

        const s0 = new Sampler(cfg({ sampleRate: 0 }));
        expect(s0.allow(ev())).toBe(false);
    });

    it("errorSampleRate=1 即便 sampleRate=0 也放行错误；errorSampleRate=0 丢弃错误", () => {
        const s = new Sampler(cfg({ sampleRate: 0, errorSampleRate: 1 }));
        expect(s.allow(err())).toBe(true);

        const s0 = new Sampler(cfg({ errorSampleRate: 0 }));
        expect(s0.allow(err())).toBe(false);
    });

    it("确定性采样：同一事件多次调用结果一致", () => {
        const s = new Sampler(cfg({ sampleRate: 0.5, maxEventsPerWindow: 100000 }));
        const e = ev({ type: "x1", data: { k: 1 } });
        const r1 = s.allow(e);
        const r2 = s.allow(e);
        expect(r1).toBe(r2);
    });

    it("确定性采样：大量不同事件约半数放行", () => {
        const s = new Sampler(cfg({ sampleRate: 0.5, maxEventsPerWindow: 100000 }));
        let pass = 0;
        const N = 1000;
        for (let i = 0; i < N; i++) {
            if (s.allow(ev({ type: `t${i}`, data: { i } }))) pass++;
        }
        expect(pass).toBeGreaterThan(N * 0.3);
        expect(pass).toBeLessThan(N * 0.7);
    });

    it("节流：窗口内超过 maxEventsPerWindow 的同类型事件被丢弃，窗口过期后重置", () => {
        const s = new Sampler(cfg({ throttleWindow: 1000, maxEventsPerWindow: 3 }));
        const e = ev({ type: "click" });
        expect(s.allow(e)).toBe(true);
        expect(s.allow(e)).toBe(true);
        expect(s.allow(e)).toBe(true);
        expect(s.allow(e)).toBe(false);

        vi.setSystemTime(2001);
        expect(s.allow(e)).toBe(true);
    });

    it("去重：相同错误（type+message+source）在窗口内仅放行一次，窗口过期后恢复", () => {
        const s = new Sampler(cfg({ dedupeWindow: 1000, maxEventsPerWindow: 100000 }));
        const e = err({ message: "boom", data: { fileName: "a.js" } });
        expect(s.allow(e)).toBe(true);
        expect(s.allow(e)).toBe(false);

        vi.setSystemTime(2001);
        expect(s.allow(e)).toBe(true);
    });

    it("错误事件绕过节流", () => {
        const s = new Sampler(cfg({ maxEventsPerWindow: 1, throttleWindow: 100000 }));
        const e1 = err({ message: "e1" });
        const e2 = err({ message: "e2" });
        expect(s.allow(e1)).toBe(true);
        expect(s.allow(e2)).toBe(true);
    });
});
