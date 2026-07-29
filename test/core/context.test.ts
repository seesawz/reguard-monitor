import { describe, it, expect } from "vitest";
import { Context } from "../../src/core/context";

describe("Context", () => {
    it("setUser 多次调用字段合并", () => {
        const ctx = new Context();
        ctx.setUser({ id: "1" });
        ctx.setUser({ email: "a@b.com" });
        ctx.setUser({ username: "alice" });
        expect(ctx.getUser()).toEqual({ id: "1", email: "a@b.com", username: "alice" });
    });

    it("setUser 同名字段后值覆盖前值", () => {
        const ctx = new Context();
        ctx.setUser({ id: "1" });
        ctx.setUser({ id: "2" });
        expect(ctx.getUser()).toEqual({ id: "2" });
    });

    it("getUser 初始返回空对象", () => {
        const ctx = new Context();
        expect(ctx.getUser()).toEqual({});
    });

    it("setTag/getTags 设置并读取标签", () => {
        const ctx = new Context();
        ctx.setTag("env", "prod");
        ctx.setTag("region", "us");
        expect(ctx.getTags()).toEqual({ env: "prod", region: "us" });
    });

    it("getTags 返回拷贝，修改返回值不影响内部状态", () => {
        const ctx = new Context();
        ctx.setTag("env", "prod");
        const tags = ctx.getTags();
        tags.env = "changed";
        tags.injected = "x";
        expect(ctx.getTags()).toEqual({ env: "prod" });
    });

    it("setRelease/getRelease", () => {
        const ctx = new Context();
        expect(ctx.getRelease()).toBeUndefined();
        ctx.setRelease("app@1.0.0");
        expect(ctx.getRelease()).toBe("app@1.0.0");
    });

    it("setEnvironment/getEnvironment", () => {
        const ctx = new Context();
        expect(ctx.getEnvironment()).toBeUndefined();
        ctx.setEnvironment("staging");
        expect(ctx.getEnvironment()).toBe("staging");
    });

    it("clear 重置全部上下文", () => {
        const ctx = new Context();
        ctx.setUser({ id: "1" });
        ctx.setTag("a", "b");
        ctx.setRelease("r");
        ctx.setEnvironment("e");

        ctx.clear();

        expect(ctx.getUser()).toEqual({});
        expect(ctx.getTags()).toEqual({});
        expect(ctx.getRelease()).toBeUndefined();
        expect(ctx.getEnvironment()).toBeUndefined();
    });
});
