/** 面包屑类型 */
export type BreadcrumbType =
    | "click"
    | "navigation"
    | "http"
    | "console"
    | "error"
    | "custom"
    | string;

/** 面包屑：错误发生前的用户操作轨迹，用于还原现场 */
export interface Breadcrumb {
    type: BreadcrumbType;
    /** 展示用的简短描述 */
    message: string;
    timestamp: number;
    /** 分类型附加数据，会经过 PII 脱敏 */
    data?: Record<string, unknown>;
    level?: "info" | "warning" | "error";
}
