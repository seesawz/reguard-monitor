import { describe, it, expect } from "vitest";
import { PIIScrubber } from "../../src/pipeline/pii";
import { PII_DEFAULTS } from "../../src/utils/constant";
import type { PIIConfig } from "../../src/type/options";

function makeConfig(over: Partial<Required<PIIConfig>> = {}): Required<PIIConfig> {
    return {
        fields: [...PII_DEFAULTS.fields],
        patterns: [],
        builtinPatterns: true,
        mask: "******",
        ...over,
    };
}

describe("PIIScrubber", () => {
    it("字段名命中时整值替换，其它字段保留", () => {
        const s = new PIIScrubber(makeConfig());
        const out = s.scrub({ password: "x", other: "y" });
        expect(out).toEqual({ password: "******", other: "y" });
    });

    it("字段名匹配不区分大小写", () => {
        const s = new PIIScrubber(makeConfig());
        const out = s.scrub({ Password: "secret", TOKEN: "t" });
        expect(out).toEqual({ Password: "******", TOKEN: "******" });
    });

    it("内置正则脱敏邮箱/手机号/IP", () => {
        const s = new PIIScrubber(makeConfig());
        const out = s.scrub("contact a@b.com or 13800138000 or 1.2.3.4");
        expect(out).toBe("contact ****** or ****** or ******");
    });

    it("单独邮箱被脱敏", () => {
        const s = new PIIScrubber(makeConfig());
        expect(s.scrub("email me at user@example.com")).toBe("email me at ******");
    });

    it("自定义正则生效", () => {
        const s = new PIIScrubber(makeConfig({ builtinPatterns: false, patterns: [/secret\d+/g] }));
        expect(s.scrub("secret42 is here")).toBe("****** is here");
    });

    it("递归处理嵌套对象与数组", () => {
        const s = new PIIScrubber(makeConfig());
        const out = s.scrub({
            obj: { password: "secret" },
            arr: [{ token: "t" }, { keep: "k" }],
        });
        expect(out).toEqual({
            obj: { password: "******" },
            arr: [{ token: "******" }, { keep: "k" }],
        });
    });

    it("非字符串值（number/boolean/null）原样保留", () => {
        const s = new PIIScrubber(makeConfig());
        const out = s.scrub({ n: 123, b: true, nil: null, arr: [1, true, null] });
        expect(out).toEqual({ n: 123, b: true, nil: null, arr: [1, true, null] });
    });

    it("顶层原始值保留类型", () => {
        const s = new PIIScrubber(makeConfig());
        expect(s.scrub(123)).toBe(123);
        expect(s.scrub(true)).toBe(true);
        expect(s.scrub(null)).toBe(null);
    });

    it("builtinPatterns:false 关闭内置正则", () => {
        const s = new PIIScrubber(makeConfig({ builtinPatterns: false, patterns: [] }));
        expect(s.scrub("a@b.com and 1.2.3.4")).toBe("a@b.com and 1.2.3.4");
    });

    it("自定义 mask 字符串", () => {
        const s = new PIIScrubber(makeConfig({ mask: "[REDACTED]" }));
        expect(s.scrub({ password: "x" })).toEqual({ password: "[REDACTED]" });
    });

    it("不修改原始对象", () => {
        const s = new PIIScrubber(makeConfig());
        const original = { password: "x", nested: { token: "t" } };
        s.scrub(original);
        expect(original).toEqual({ password: "x", nested: { token: "t" } });
    });
});
