import { describe, it, expect, vi, afterEach } from "vitest";
import {
    isBrowser,
    getWindow,
    getDocument,
    getNavigator,
    getLocation,
    isOnline,
} from "../../src/utils/env";

describe("env", () => {
    afterEach(() => {
        vi.unstubAllGlobals();
    });

    it("isBrowser 在 jsdom 环境返回 true", () => {
        expect(isBrowser()).toBe(true);
    });

    it("getWindow 返回当前 window", () => {
        expect(getWindow()).toBe(window);
    });

    it("getDocument 返回当前 document", () => {
        expect(getDocument()).toBe(document);
    });

    it("getNavigator 返回当前 navigator", () => {
        expect(getNavigator()).toBe(navigator);
    });

    it("getLocation 返回当前 location", () => {
        expect(getLocation()).toBe(location);
    });

    it("isOnline 默认反映 navigator.onLine (true)", () => {
        expect(navigator.onLine).toBe(true);
        expect(isOnline()).toBe(true);
    });

    it("isOnline 反映 navigator.onLine (false)", () => {
        vi.stubGlobal("navigator", { onLine: false });
        expect(isOnline()).toBe(false);
    });
});
