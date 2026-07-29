import { describe, it, expect } from "vitest";
import { resolveOptions } from "../../src/core/config";
import { SAMPLING_DEFAULTS, PII_DEFAULTS, SESSION_DEFAULTS } from "../../src/utils/constant";

describe("resolveOptions", () => {
    it("缺少 url 抛错", () => {
        expect(() => resolveOptions({ url: "" })).toThrow();
        // @ts-expect-error 测试无 url
        expect(() => resolveOptions({})).toThrow();
    });

    it("合并默认值", () => {
        const o = resolveOptions({ url: "https://c.test/r" });
        expect(o.url).toBe("https://c.test/r");
        expect(o.reportType).toBe("batch");
        expect(o.batchSize).toBe(10);
        expect(o.batchInterval).toBe(5000);
        expect(o.maxRetries).toBe(3);
        expect(o.retryDelay).toBe(1000);
        expect(o.offline).toBe(true);
        expect(o.offlineLimit).toBe(500);
        expect(o.maxBreadcrumbs).toBe(30);
        expect(o.debug).toBe(false);
    });

    it("采样默认值正确", () => {
        const o = resolveOptions({ url: "x" });
        expect(o.sampling).toEqual({
            sampleRate: SAMPLING_DEFAULTS.sampleRate,
            errorSampleRate: SAMPLING_DEFAULTS.errorSampleRate,
            dedupeWindow: SAMPLING_DEFAULTS.dedupeWindow,
            throttleWindow: SAMPLING_DEFAULTS.throttleWindow,
            maxEventsPerWindow: SAMPLING_DEFAULTS.maxEventsPerWindow,
        });
    });

    it("PII 默认值正确", () => {
        const o = resolveOptions({ url: "x" });
        expect(o.pii.builtinPatterns).toBe(PII_DEFAULTS.builtinPatterns);
        expect(o.pii.mask).toBe(PII_DEFAULTS.mask);
        expect(o.pii.fields).toContain("password");
    });

    it("会话默认值正确", () => {
        const o = resolveOptions({ url: "x" });
        expect(o.session.idleTimeout).toBe(SESSION_DEFAULTS.idleTimeout);
        expect(o.session.persist).toBe(SESSION_DEFAULTS.persist);
    });

    it("采样率被 clamp 到 0~1", () => {
        const o = resolveOptions({ url: "x", sampling: { sampleRate: 1.5 } });
        expect(o.sampling.sampleRate).toBe(1);
        const o2 = resolveOptions({ url: "x", sampling: { sampleRate: -0.5 } });
        expect(o2.sampling.sampleRate).toBe(0);
    });

    it("自定义采样率透传", () => {
        const o = resolveOptions({
            url: "x",
            sampling: { sampleRate: 0.3, errorSampleRate: 0.5, dedupeWindow: 1000 },
        });
        expect(o.sampling.sampleRate).toBe(0.3);
        expect(o.sampling.errorSampleRate).toBe(0.5);
        expect(o.sampling.dedupeWindow).toBe(1000);
    });

    it("release/environment/uuid 透传", () => {
        const o = resolveOptions({
            url: "x",
            release: "app@1.0.0",
            environment: "staging",
            uuid: "u1",
        });
        expect(o.release).toBe("app@1.0.0");
        expect(o.environment).toBe("staging");
        expect(o.uuid).toBe("u1");
    });

    it("plugins 缺省为空数组", () => {
        const o = resolveOptions({ url: "x" });
        expect(o.plugins).toEqual([]);
    });
});
