import { describe, it, expect } from "vitest";
import { Pipeline } from "../../src/pipeline/pipeline";
import { resolveOptions } from "../../src/core/config";
import { Context } from "../../src/core/context";
import { SessionManager } from "../../src/core/session";
import { BreadcrumbBuffer } from "../../src/core/breadcrumbs";
import { SdkInfo } from "../../src/type";
import type { ReguardEvent } from "../../src/type";

function makePipeline(over: Parameters<typeof resolveOptions>[0] = {}) {
    const options = resolveOptions({
        url: "https://c.test/r",
        release: "r",
        environment: "e",
        extra: { app: "demo" },
        ...over,
    });
    const context = new Context();
    const session = new SessionManager({ idleTimeout: 60000, persist: false });
    const breadcrumbs = new BreadcrumbBuffer(30);
    const pipeline = new Pipeline(options, context, session, breadcrumbs);
    return { options, context, session, breadcrumbs, pipeline };
}

describe("Pipeline", () => {
    it("enrich 注入 sdkVersion/session/release/environment，合并 tags 与 extra", () => {
        const { context, pipeline } = makePipeline();
        context.setTag("region", "us");

        const event: ReguardEvent = {
            type: "pv",
            category: "behavior",
            level: "info",
            timestamp: 1,
            data: { foo: 1 },
            tags: { t: "1" },
        };

        const out = pipeline.process(event);
        expect(out).not.toBeNull();
        expect(out!.sdkVersion).toBe(SdkInfo.version);
        expect(out!.session).not.toBeNull();
        expect(out!.session!.id).toBeTruthy();
        expect(out!.release).toBe("r");
        expect(out!.environment).toBe("e");
        expect(out!.tags).toEqual({ region: "us", t: "1" });
        expect(out!.data).toEqual({ foo: 1, app: "demo" });
    });

    it("context 的 release/environment 优先于 options", () => {
        const { context, pipeline } = makePipeline();
        context.setRelease("ctx-rel");
        context.setEnvironment("ctx-env");

        const out = pipeline.process({
            type: "pv",
            category: "behavior",
            level: "info",
            timestamp: 1,
        });
        expect(out!.release).toBe("ctx-rel");
        expect(out!.environment).toBe("ctx-env");
    });

    it("错误事件标记会话 crashed 并附加面包屑快照", () => {
        const { session, breadcrumbs, pipeline } = makePipeline();
        breadcrumbs.add({ type: "click", message: "clicked" });

        const out = pipeline.process({
            type: "js_error",
            category: "error",
            level: "error",
            message: "boom",
            timestamp: 2,
            data: { fileName: "a.js" },
        });

        expect(out).not.toBeNull();
        expect(session.getSession().crashed).toBe(true);
        expect(out!.breadcrumbs).toBeInstanceOf(Array);
        expect(out!.breadcrumbs).toHaveLength(1);
        expect(out!.breadcrumbs![0].message).toBe("clicked");
    });

    it("非错误事件不附加面包屑", () => {
        const { breadcrumbs, pipeline } = makePipeline();
        breadcrumbs.add({ type: "click", message: "clicked" });

        const out = pipeline.process({
            type: "pv",
            category: "behavior",
            level: "info",
            timestamp: 3,
        });

        expect(out).not.toBeNull();
        expect(out!.breadcrumbs).toBeUndefined();
    });

    it("PII 仅作用于 data，不影响 release 等信封字段", () => {
        const { pipeline } = makePipeline({ release: "secret@v.com", environment: "e" });

        const out = pipeline.process({
            type: "pv",
            category: "behavior",
            level: "info",
            timestamp: 4,
            data: { password: "p", note: "email me@x.com" },
        });

        expect(out).not.toBeNull();
        expect(out!.data!.password).toBe("******");
        expect(out!.data!.note).toBe("email ******");
        expect(out!.release).toBe("secret@v.com");
        expect(out!.environment).toBe("e");
    });

    it("sampleRate=0 时非错误事件被丢弃返回 null", () => {
        const { pipeline } = makePipeline({ sampling: { sampleRate: 0 } });

        const out = pipeline.process({
            type: "pv",
            category: "behavior",
            level: "info",
            timestamp: 5,
        });

        expect(out).toBeNull();
    });

    it("sampleRate=0 时错误事件仍可放行（errorSampleRate 默认 1）", () => {
        const { pipeline } = makePipeline({ sampling: { sampleRate: 0 } });

        const out = pipeline.process({
            type: "js_error",
            category: "error",
            level: "error",
            message: "unique-err",
            timestamp: 6,
            data: { fileName: "b.js" },
        });

        expect(out).not.toBeNull();
        expect(out!.category).toBe("error");
    });
});
