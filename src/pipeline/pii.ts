import type { PIIConfig } from "../type/options";
import { BUILTIN_PII_PATTERNS } from "../utils/constant";

/**
 * PII 脱敏器：
 *  - 字段名命中（password/token 等）整值替换；
 *  - 字符串值命中内置/自定义正则（邮箱/手机号/身份证/IP）局部替换；
 *  - 递归处理嵌套对象与数组。
 *
 * 返回脱敏后的深拷贝，不修改原始事件。
 */
export class PIIScrubber {
    private readonly fields: Set<string>;
    private readonly patterns: RegExp[];
    private readonly mask: string;

    constructor(config: Required<PIIConfig>) {
        this.fields = new Set(config.fields.map((f) => f.toLowerCase()));
        this.patterns = [
            ...(config.builtinPatterns ? BUILTIN_PII_PATTERNS : []),
            ...config.patterns,
        ];
        this.mask = config.mask;
    }

    scrub<T>(value: T): T {
        return this.process(value) as T;
    }

    private process(value: unknown): unknown {
        if (value === null || value === undefined) return value;
        if (typeof value === "string") return this.scrubString(value);
        if (Array.isArray(value)) return value.map((v) => this.process(v));
        if (typeof value === "object") {
            const result: Record<string, unknown> = {};
            for (const key of Object.keys(value as Record<string, unknown>)) {
                const k = key as keyof typeof value;
                if (this.fields.has(key.toLowerCase())) {
                    result[key] = this.mask;
                } else {
                    result[key] = this.process((value as Record<string, unknown>)[k as string]);
                }
            }
            return result;
        }
        return value;
    }

    private scrubString(str: string): string {
        let result = str;
        for (const pattern of this.patterns) {
            // 每次需要重新创建全局正则以重置 lastIndex
            const re = new RegExp(pattern.source, pattern.flags.includes("g") ? pattern.flags : pattern.flags + "g");
            result = result.replace(re, this.mask);
        }
        return result;
    }
}
