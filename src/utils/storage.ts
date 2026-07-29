/** 安全的 Web Storage 访问封装 */

function getStorage(type: "session" | "local"): Storage | undefined {
    try {
        const storage = type === "session" ? window.sessionStorage : window.localStorage;
        if (!storage) return undefined;
        // 隐私模式访问会抛错，探测一下
        const testKey = "__reguard_test__";
        storage.setItem(testKey, "1");
        storage.removeItem(testKey);
        return storage;
    } catch {
        return undefined;
    }
}

export function getSessionStorage(): Storage | undefined {
    if (typeof window === "undefined") return undefined;
    return getStorage("session");
}

export function getLocalStorage(): Storage | undefined {
    if (typeof window === "undefined") return undefined;
    return getStorage("local");
}
