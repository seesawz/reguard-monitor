export { ReguardClient } from "./core/client";
export type { ClientApi } from "./type/plugin";

// 插件
export {
    defaultPlugins,
    pvPlugin,
    domClickPlugin,
    requestPlugin,
    breadcrumbsPlugin,
    errorPlugin,
    blankScreenPlugin,
    webVitalsPlugin,
    installVueErrorHandler,
    reportReactError,
    setRelease,
} from "./plugins";

// 类型
export type {
    ReguardOptions,
    ResolvedReguardOptions,
    SamplingConfig,
    PIIConfig,
    SessionConfig,
    ReportType,
} from "./type/options";
export type { ReguardEvent, EventCategory, EventLevel } from "./type/event";
export { EventType, SdkInfo } from "./type";
export type { ReguardPlugin, PluginFactory } from "./type/plugin";
export type { UserInfo } from "./type/user";
export type { SessionInfo } from "./type/session";
export type { Breadcrumb, BreadcrumbType } from "./type/breadcrumb";
export type { Transport, SendResult } from "./type/transport";

/**
 * 兼容旧版 API：导出 Reguard 作为默认类名。
 * `new Reguard({ url, ... })` 即可启用全部企业级监控。
 */
import { ReguardClient } from "./core/client";
export default ReguardClient;
export const Reguard = ReguardClient;
