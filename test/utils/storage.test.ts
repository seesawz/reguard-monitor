import { describe, it, expect, vi } from "vitest";
import { getSessionStorage, getLocalStorage } from "../../src/utils/storage";

describe("storage", () => {
    it("getSessionStorage 在 jsdom 返回 Storage", () => {
        const s = getSessionStorage();
        expect(s).toBeDefined();
        expect(s).toBe(sessionStorage);
    });

    it("getLocalStorage 在 jsdom 返回 Storage", () => {
        const s = getLocalStorage();
        expect(s).toBeDefined();
        expect(s).toBe(localStorage);
    });

    it("返回的 Storage 可正常读写", () => {
        const s = getSessionStorage();
        s!.setItem("k", "v");
        expect(s!.getItem("k")).toBe("v");
        s!.removeItem("k");
        expect(s!.getItem("k")).toBeNull();
    });

    it("getSessionStorage 在 setItem 抛错时返回 undefined（隐私模式）", () => {
        const proto = Object.getPrototypeOf(sessionStorage);
        const spy = vi.spyOn(proto, "setItem").mockImplementation(() => {
            throw new Error("privacy mode");
        });
        expect(getSessionStorage()).toBeUndefined();
        spy.mockRestore();
    });

    it("getLocalStorage 在 setItem 抛错时返回 undefined（隐私模式）", () => {
        const proto = Object.getPrototypeOf(localStorage);
        const spy = vi.spyOn(proto, "setItem").mockImplementation(() => {
            throw new Error("privacy mode");
        });
        expect(getLocalStorage()).toBeUndefined();
        spy.mockRestore();
    });

    it("隐私模式抛错不会向外传播", () => {
        const proto = Object.getPrototypeOf(sessionStorage);
        const spy = vi.spyOn(proto, "setItem").mockImplementation(() => {
            throw new Error("privacy mode");
        });
        expect(() => getSessionStorage()).not.toThrow();
        spy.mockRestore();
    });
});
