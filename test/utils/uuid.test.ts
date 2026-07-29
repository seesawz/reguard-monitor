import { describe, it, expect } from "vitest";
import { generateUUID } from "../../src/utils/uuid";

describe("generateUUID", () => {
    it("生成合法的 UUID 字符串", () => {
        const id = generateUUID();
        expect(typeof id).toBe("string");
        expect(id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/);
    });

    it("每次生成的 UUID 唯一", () => {
        const set = new Set<string>();
        for (let i = 0; i < 1000; i++) set.add(generateUUID());
        expect(set.size).toBe(1000);
    });

    it("version 字段为 4，variant 字段为 8/9/a/b", () => {
        const id = generateUUID();
        expect(id[14]).toBe("4"); // version 4
        expect(["8", "9", "a", "b"]).toContain(id[19]);
    });
});
