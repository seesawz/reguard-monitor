import type { ClientApi, PluginFactory, ReguardPlugin } from "../type/plugin";
import { logger } from "../utils/logger";

/** 插件注册表：管理插件的实例化、安装与卸载 */
export class PluginRegistry {
    private plugins: ReguardPlugin[] = [];

    /** 注册并安装插件 */
    register(plugin: ReguardPlugin | PluginFactory, client: ClientApi): void {
        const instance = typeof plugin === "function" ? (plugin as PluginFactory)() : plugin;
        if (this.plugins.some((p) => p.name === instance.name)) {
            logger.warn(`插件 ${instance.name} 已注册，跳过重复注册`);
            return;
        }
        try {
            instance.setup(client);
            this.plugins.push(instance);
            logger.log(`插件已安装: ${instance.name}`);
        } catch (e) {
            logger.error(`插件 ${instance.name} 安装失败`, e);
        }
    }

    /** 批量注册 */
    registerAll(plugins: Array<ReguardPlugin | PluginFactory>, client: ClientApi): void {
        for (const p of plugins) this.register(p, client);
    }

    /** 卸载单个插件 */
    teardown(name: string): void {
        const idx = this.plugins.findIndex((p) => p.name === name);
        if (idx < 0) return;
        const plugin = this.plugins[idx];
        try {
            plugin.teardown?.();
        } catch (e) {
            logger.error(`插件 ${plugin.name} 卸载失败`, e);
        }
        this.plugins.splice(idx, 1);
    }

    /** 卸载全部 */
    teardownAll(): void {
        for (const plugin of this.plugins) {
            try {
                plugin.teardown?.();
            } catch (e) {
                logger.error(`插件 ${plugin.name} 卸载失败`, e);
            }
        }
        this.plugins = [];
    }

    list(): string[] {
        return this.plugins.map((p) => p.name);
    }
}
