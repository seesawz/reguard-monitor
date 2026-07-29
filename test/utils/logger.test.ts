import { describe, it, expect, vi } from "vitest";
import { Logger, logger } from "../../src/utils/logger";

describe("Logger", () => {
    it("debug=false 时 log/warn 不输出", () => {
        const logSpy = vi.spyOn(console, "log");
        const warnSpy = vi.spyOn(console, "warn");
        const l = new Logger(false);
        l.log("a");
        l.warn("b");
        expect(logSpy).not.toHaveBeenCalled();
        expect(warnSpy).not.toHaveBeenCalled();
    });

    it("debug=true 时 log/warn 输出", () => {
        const logSpy = vi.spyOn(console, "log");
        const warnSpy = vi.spyOn(console, "warn");
        const l = new Logger(true);
        l.log("a");
        l.warn("b");
        expect(logSpy).toHaveBeenCalled();
        expect(warnSpy).toHaveBeenCalled();
    });

    it("setDebug 切换 debug 模式", () => {
        const logSpy = vi.spyOn(console, "log");
        const l = new Logger(false);
        l.log("first");
        expect(logSpy).not.toHaveBeenCalled();
        l.setDebug(true);
        l.log("second");
        expect(logSpy).toHaveBeenCalledTimes(1);
        l.setDebug(false);
        l.log("third");
        expect(logSpy).toHaveBeenCalledTimes(1);
    });

    it("error 在浏览器中始终输出", () => {
        const errSpy = vi.spyOn(console, "error");
        const l = new Logger(false);
        l.error("boom");
        expect(errSpy).toHaveBeenCalled();
    });

    it("error 输出包含 [Reguard] 前缀", () => {
        const errSpy = vi.spyOn(console, "error");
        const l = new Logger(false);
        l.error("boom");
        expect(errSpy).toHaveBeenCalledWith("[Reguard]", "boom");
    });
});

describe("logger 单例", () => {
    it("默认 debug=false，不输出 log", () => {
        const logSpy = vi.spyOn(console, "log");
        logger.log("x");
        expect(logSpy).not.toHaveBeenCalled();
    });

    it("setDebug 可切换单例 debug 状态并恢复", () => {
        const logSpy = vi.spyOn(console, "log");
        logger.setDebug(true);
        logger.log("y");
        expect(logSpy).toHaveBeenCalled();
        logger.setDebug(false);
        logger.log("z");
        expect(logSpy).toHaveBeenCalledTimes(1);
    });

    it("单例 error 始终输出", () => {
        const errSpy = vi.spyOn(console, "error");
        logger.error("err");
        expect(errSpy).toHaveBeenCalled();
    });
});
