import type { ReguardOptions, ResolvedReguardOptions, ReguardEvent, ClientApi } from "../type";
import type { UserInfo } from "../type/user";
import type { SessionInfo } from "../type/session";
import { resolveOptions } from "./config";
import { Context } from "./context";
import { SessionManager } from "./session";
import { BreadcrumbBuffer } from "./breadcrumbs";
import { Pipeline } from "../pipeline/pipeline";
import { EventQueue } from "../queue/eventQueue";
import { PluginRegistry } from "../plugins/registry";
import { defaultPlugins } from "../plugins";
import { EventType } from "../type";
import { logger } from "../utils/logger";
import { isBrowser } from "../utils/env";

/**
 * Reguard 客户端：企业级前端监控编排器。
 *
 * 数据流：
 *   插件捕获 -> captureEvent -> Pipeline(富化/采样/脱敏) -> EventQueue(批量/离线/重试) -> Transport
 */
export class ReguardClient implements ClientApi {
    public readonly options: ResolvedReguardOptions;
    private readonly context: Context;
    private readonly session: SessionManager;
    private readonly breadcrumbs: BreadcrumbBuffer;
    private readonly pipeline: Pipeline;
    private readonly queue: EventQueue;
    private readonly registry: PluginRegistry;

    constructor(options: ReguardOptions) {
        this.options = resolveOptions(options);
        logger.setDebug(this.options.debug);

        this.context = new Context();
        if (this.options.uuid) this.context.setUser({ id: this.options.uuid });
        if (this.options.release) this.context.setRelease(this.options.release);
        if (this.options.environment) this.context.setEnvironment(this.options.environment);

        this.session = new SessionManager(this.options.session);
        this.breadcrumbs = new BreadcrumbBuffer(this.options.maxBreadcrumbs);
        this.pipeline = new Pipeline(this.options, this.context, this.session, this.breadcrumbs);
        this.queue = new EventQueue(this.options);
        this.registry = new PluginRegistry();

        this.installPlugins();
        logger.log("Reguard 初始化完成", { plugins: this.registry.list() });
    }

    /** 投递事件到处理管道 */
    captureEvent(event: ReguardEvent): void {
        if (!isBrowser()) return;
        const processed = this.pipeline.process(event);
        if (processed) {
            this.queue.enqueue(processed);
        }
    }

    /** 手动上报一条消息 */
    captureMessage(message: string, level: "info" | "warning" | "error" = "info"): void {
        this.captureEvent({
            type: EventType.Custom,
            category: "system",
            level,
            message,
            timestamp: Date.now(),
        });
    }

    addBreadcrumb(crumb: Omit<import("../type/breadcrumb").Breadcrumb, "timestamp">): void {
        this.breadcrumbs.add(crumb);
    }

    setUser(user: UserInfo): void {
        this.context.setUser(user);
    }

    setTag(key: string, value: string): void {
        this.context.setTag(key, value);
    }

    setRelease(release: string): void {
        this.context.setRelease(release);
    }

    setEnvironment(env: string): void {
        this.context.setEnvironment(env);
    }

    /** 主动 flush 当前队列 */
    async flush(): Promise<void> {
        await this.queue.flush();
    }

    getSession(): SessionInfo | null {
        return this.session.getSession();
    }

    /** 重置会话（如用户切换） */
    resetSession(): void {
        this.session.reset();
    }

    /** 销毁：卸载插件、清理监听、销毁队列 */
    destroy(): void {
        this.registry.teardownAll();
        this.queue.destroy();
        logger.log("Reguard 已销毁");
    }

    private installPlugins(): void {
        const userPlugins = this.options.plugins;
        const plugins = userPlugins.length > 0 ? userPlugins : defaultPlugins;
        this.registry.registerAll(plugins, this as ClientApi);
    }
}
