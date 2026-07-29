import type { UserInfo } from "../type/user";

/**
 * 运行时上下文：用户信息、release、environment、自定义标签。
 * 所有事件在富化阶段会注入这些上下文。
 */
export class Context {
    private user: UserInfo = {};
    private release: string | undefined;
    private environment: string | undefined;
    private tags: Record<string, string> = {};

    setUser(user: UserInfo): void {
        this.user = { ...this.user, ...user };
    }

    getUser(): UserInfo {
        return this.user;
    }

    setTag(key: string, value: string): void {
        this.tags[key] = value;
    }

    getTags(): Record<string, string> {
        return { ...this.tags };
    }

    setRelease(release: string): void {
        this.release = release;
    }

    getRelease(): string | undefined {
        return this.release;
    }

    setEnvironment(env: string): void {
        this.environment = env;
    }

    getEnvironment(): string | undefined {
        return this.environment;
    }

    /** 清空上下文（如用户登出） */
    clear(): void {
        this.user = {};
        this.tags = {};
        this.release = undefined;
        this.environment = undefined;
    }
}
