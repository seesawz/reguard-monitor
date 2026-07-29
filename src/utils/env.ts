/** 运行时环境检测，所有对 window/document/navigator 的访问都应经此封装，保证 SSR 安全 */

export function isBrowser(): boolean {
    return typeof window !== "undefined" && typeof document !== "undefined";
}

export function getWindow(): Window | undefined {
    return typeof window !== "undefined" ? window : undefined;
}

export function getDocument(): Document | undefined {
    return typeof document !== "undefined" ? document : undefined;
}

export function getNavigator(): Navigator | undefined {
    return typeof navigator !== "undefined" ? navigator : undefined;
}

export function getLocation(): Location | undefined {
    return typeof location !== "undefined" ? location : undefined;
}

export function isOnline(): boolean {
    const nav = getNavigator();
    return nav ? nav.onLine : true;
}
