import type { DefaultOptions } from "../type";

/**
 * SDK 运行时配置的内存存储。
 *
 * 早期实现将完整 options 写入 localStorage 再在每次上报时 JSON.parse 读回，
 * 存在三个问题：
 *  1. 非浏览器环境（SSR）没有 localStorage，会直接抛错；
 *  2. setUserId 只更新了实例上的 options，localStorage 中的副本不会同步，
 *     导致后续上报仍使用旧 uuid；
 *  3. 每次上报都做一次 JSON 序列化/反序列化，存在不必要的开销。
 *
 * 这里改为持有 options 引用：setUserId 修改的是同一对象，上报时即可读到最新值。
 */
let currentOptions: DefaultOptions | null = null;

export function setOptions(options: DefaultOptions): void {
    currentOptions = options;
}

export function getOptions(): DefaultOptions | null {
    return currentOptions;
}
