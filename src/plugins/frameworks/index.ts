import type { ClientApi } from "../../type";
import { EventType } from "../../type";

/**
 * 多框架错误集成（框架作为运行时入参传入，避免硬依赖 vue/react 包）：
 *  - Vue：通过 app.config.errorHandler 捕获组件内错误；
 *  - React：在 ErrorBoundary.componentDidCatch 中调用 reportReactError。
 *
 * Release 追踪：通过 client.setRelease(version) 设置版本号，
 * 事件会携带 release 字段，服务端据此关联 source map。
 */

/** Vue 应用最小接口（兼容 Vue2/Vue3） */
interface VueApp {
    config: {
        errorHandler?: (err: unknown, vm: unknown, info: string) => void;
    };
}

/** 安装 Vue 错误捕获（返回还原函数） */
export function installVueErrorHandler(client: ClientApi, app: VueApp): () => void {
    const prev = app.config.errorHandler;
    app.config.errorHandler = (err, vm, info) => {
        const error = err instanceof Error ? err : new Error(String(err));
        client.captureEvent({
            type: EventType.JsError,
            category: "error",
            level: "error",
            message: error.message,
            timestamp: Date.now(),
            data: {
                framework: "vue",
                stack: error.stack,
                info,
                componentName: getVueComponentName(vm),
            },
        });
        // 透传给用户已注册的 handler
        if (typeof prev === "function") {
            prev(err, vm, info);
        }
    };
    return () => {
        app.config.errorHandler = prev;
    };
}

/** React ErrorBoundary 在 componentDidCatch 中调用 */
export function reportReactError(client: ClientApi, error: Error, info: { componentStack: string }): void {
    client.captureEvent({
        type: EventType.JsError,
        category: "error",
        level: "error",
        message: error.message,
        timestamp: Date.now(),
        data: {
            framework: "react",
            stack: error.stack,
            componentStack: info.componentStack,
        },
    });
}

/** 设置 release 版本（source map 关联用） */
export function setRelease(client: ClientApi, release: string): void {
    client.setRelease(release);
}

function getVueComponentName(vm: unknown): string {
    if (!vm || typeof vm !== "object") return "";
    const options = (vm as { $options?: { name?: string; _componentTag?: string } }).$options;
    return options?.name ?? options?._componentTag ?? "";
}
