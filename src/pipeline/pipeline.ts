import type { ReguardEvent, ResolvedReguardOptions } from "../type";
import type { SessionInfo } from "../type/session";
import type { UserInfo } from "../type/user";
import type { Breadcrumb } from "../type/breadcrumb";
import { SdkInfo } from "../type";
import { Sampler } from "./sampling";
import { PIIScrubber } from "./pii";
import { Context } from "../core/context";
import { SessionManager } from "../core/session";
import { BreadcrumbBuffer } from "../core/breadcrumbs";
import { logger } from "../utils/logger";

/**
 * 事件处理管道：
 *  富化（session/user/release/breadcrumbs/sdkVersion/extra）
 *   -> 采样/节流/去重
 *   -> PII 脱敏
 *   -> 输出（交由队列上报）
 *
 * 任一阶段丢弃则返回 null。
 */
export class Pipeline {
    private readonly sampler: Sampler;
    private readonly scrubber: PIIScrubber;
    private readonly options: ResolvedReguardOptions;
    private readonly context: Context;
    private readonly session: SessionManager;
    private readonly breadcrumbs: BreadcrumbBuffer;

    constructor(
        options: ResolvedReguardOptions,
        context: Context,
        session: SessionManager,
        breadcrumbs: BreadcrumbBuffer
    ) {
        this.options = options;
        this.context = context;
        this.session = session;
        this.breadcrumbs = breadcrumbs;
        this.sampler = new Sampler(options.sampling);
        this.scrubber = new PIIScrubber(options.pii);
    }

    /** 处理一个事件，返回脱敏后待上报事件，或 null 表示被丢弃 */
    process(event: ReguardEvent): ReguardEvent | null {
        // 1. 富化
        const enriched = this.enrich(event);

        // 2. 采样/节流/去重
        if (!this.sampler.allow(enriched)) {
            return null;
        }

        // 错误事件标记会话 crashed
        if (enriched.category === "error") {
            this.session.markCrashed();
        }

        // 3. PII 脱敏：仅对业务数据 data 与 breadcrumbs 脱敏，
        //    不触碰 release/environment/session 等信封字段，避免误伤版本号等
        const scrubbed: ReguardEvent = { ...enriched };
        if (scrubbed.data) scrubbed.data = this.scrubber.scrub(scrubbed.data);
        if (scrubbed.breadcrumbs) scrubbed.breadcrumbs = this.scrubber.scrub(scrubbed.breadcrumbs);

        logger.log("事件处理完成", scrubbed.type);
        return scrubbed;
    }

    private enrich(event: ReguardEvent): ReguardEvent {
        const sessionInfo: SessionInfo | null = this.session.getSession();
        const user: UserInfo = this.context.getUser();
        const tags = this.context.getTags();
        const crumbs: Breadcrumb[] =
            event.category === "error" ? this.breadcrumbs.snapshot() : [];

        return {
            ...event,
            sdkVersion: SdkInfo.version,
            session: sessionInfo ?? undefined,
            user: Object.keys(user).length ? user : undefined,
            release: this.context.getRelease() ?? this.options.release,
            environment: this.context.getEnvironment() ?? this.options.environment,
            tags: { ...tags, ...(event.tags ?? {}) },
            breadcrumbs: crumbs.length ? crumbs : undefined,
            data: { ...(event.data ?? {}), ...(this.options.extra ?? {}) },
        };
    }
}
