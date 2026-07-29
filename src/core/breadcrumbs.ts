import type { Breadcrumb } from "../type/breadcrumb";

/**
 * 面包屑缓冲：环形存储最近的用户操作轨迹。
 * 错误事件发生时，会把当前缓冲区快照附加到事件上，用于还原现场。
 */
export class BreadcrumbBuffer {
    private buffer: Breadcrumb[] = [];
    private readonly max: number;

    constructor(max: number) {
        this.max = max;
    }

    add(crumb: Omit<Breadcrumb, "timestamp">): void {
        const full: Breadcrumb = { ...crumb, timestamp: Date.now() };
        this.buffer.push(full);
        if (this.buffer.length > this.max) {
            this.buffer.shift();
        }
    }

    /** 取当前快照（浅拷贝），附加到错误事件 */
    snapshot(): Breadcrumb[] {
        return this.buffer.slice();
    }

    clear(): void {
        this.buffer = [];
    }
}
