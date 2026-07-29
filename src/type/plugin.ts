import type { ReguardEvent } from "./event";

/**
 * 客户端能力接口：插件通过该接口与核心交互。
 * 仅暴露插件所需能力，避免插件直接依赖完整客户端实现。
 */
export interface ClientApi {
    /** 向管道投递事件（经富化/采样/脱敏后入队上报） */
    captureEvent(event: ReguardEvent): void;
    /** 手动上报原始数据（跳过富化，直接入队） */
    captureMessage(message: string, level?: "info" | "warning" | "error"): void;
    /** 添加一条面包屑 */
    addBreadcrumb(crumb: Omit<import("./breadcrumb").Breadcrumb, "timestamp">): void;
    /** 设置用户信息 */
    setUser(user: import("./user").UserInfo): void;
    /** 设置标签 */
    setTag(key: string, value: string): void;
    /** 设置 release 版本 */
    setRelease(release: string): void;
    /** 当前会话信息 */
    getSession(): import("./session").SessionInfo | null;
    /** 只读配置 */
    readonly options: import("./options").ResolvedReguardOptions;
}

/** 插件接口 */
export interface ReguardPlugin {
    /** 插件名，需唯一 */
    name: string;
    /** 安装：注册监听、劫持 API 等 */
    setup(client: ClientApi): void;
    /** 卸载：移除监听、还原 API（用于热更新/测试） */
    teardown?: () => void;
}

/** 插件工厂：函数形式，便于延迟实例化 */
export type PluginFactory = () => ReguardPlugin;
