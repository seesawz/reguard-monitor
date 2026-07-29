import { describe, it, expect } from "vitest";
import { BreadcrumbBuffer } from "../../src/core/breadcrumbs";

describe("BreadcrumbBuffer", () => {
    it("add 推入面包屑并附带 timestamp", () => {
        const buf = new BreadcrumbBuffer(10);
        buf.add({ type: "click", message: "clicked" });
        const snap = buf.snapshot();
        expect(snap).toHaveLength(1);
        expect(snap[0].type).toBe("click");
        expect(snap[0].message).toBe("clicked");
        expect(typeof snap[0].timestamp).toBe("number");
    });

    it("add 携带 data 与 level", () => {
        const buf = new BreadcrumbBuffer(10);
        buf.add({ type: "http", message: "GET /api", data: { status: 200 }, level: "info" });
        const snap = buf.snapshot();
        expect(snap[0].data).toEqual({ status: 200 });
        expect(snap[0].level).toBe("info");
    });

    it("buffer 达到 max 上限后丢弃最旧（FIFO）", () => {
        const buf = new BreadcrumbBuffer(2);
        buf.add({ type: "custom", message: "first" });
        buf.add({ type: "custom", message: "second" });
        buf.add({ type: "custom", message: "third" });
        const snap = buf.snapshot();
        expect(snap).toHaveLength(2);
        expect(snap[0].message).toBe("second");
        expect(snap[1].message).toBe("third");
    });

    it("snapshot 返回拷贝，修改快照不影响内部缓冲", () => {
        const buf = new BreadcrumbBuffer(10);
        buf.add({ type: "click", message: "x" });
        const snap = buf.snapshot();
        snap.pop();
        snap.push({ type: "custom", message: "injected", timestamp: 0 });

        const again = buf.snapshot();
        expect(again).toHaveLength(1);
        expect(again[0].message).toBe("x");
    });

    it("clear 清空缓冲", () => {
        const buf = new BreadcrumbBuffer(10);
        buf.add({ type: "click", message: "x" });
        buf.add({ type: "click", message: "y" });
        buf.clear();
        expect(buf.snapshot()).toHaveLength(0);
    });

    it("clear 后可继续添加", () => {
        const buf = new BreadcrumbBuffer(10);
        buf.add({ type: "click", message: "x" });
        buf.clear();
        buf.add({ type: "navigation", message: "nav" });
        const snap = buf.snapshot();
        expect(snap).toHaveLength(1);
        expect(snap[0].message).toBe("nav");
    });
});
