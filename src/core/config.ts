import type { ReguardOptions, ResolvedReguardOptions } from "../type/options";
import type { PluginFactory, ReguardPlugin } from "../type/plugin";
import { DEFAULTS, PII_DEFAULTS, SAMPLING_DEFAULTS, SESSION_DEFAULTS } from "../utils/constant";
import { logger } from "../utils/logger";

/** 将用户配置与默认值合并，并做基本校验 */
export function resolveOptions(options: ReguardOptions): ResolvedReguardOptions {
    if (!options || !options.url) {
        throw new Error("[Reguard] options.url 为必填项");
    }

    const sampling = {
        sampleRate: clamp01(options.sampling?.sampleRate ?? SAMPLING_DEFAULTS.sampleRate),
        errorSampleRate: clamp01(options.sampling?.errorSampleRate ?? SAMPLING_DEFAULTS.errorSampleRate),
        dedupeWindow: options.sampling?.dedupeWindow ?? SAMPLING_DEFAULTS.dedupeWindow,
        throttleWindow: options.sampling?.throttleWindow ?? SAMPLING_DEFAULTS.throttleWindow,
        maxEventsPerWindow: options.sampling?.maxEventsPerWindow ?? SAMPLING_DEFAULTS.maxEventsPerWindow,
    };

    const pii = {
        fields: options.pii?.fields ?? [...PII_DEFAULTS.fields],
        patterns: options.pii?.patterns ?? [...PII_DEFAULTS.patterns],
        builtinPatterns: options.pii?.builtinPatterns ?? PII_DEFAULTS.builtinPatterns,
        mask: options.pii?.mask ?? PII_DEFAULTS.mask,
    };

    const session = {
        idleTimeout: options.session?.idleTimeout ?? SESSION_DEFAULTS.idleTimeout,
        persist: options.session?.persist ?? SESSION_DEFAULTS.persist,
    };

    if (sampling.sampleRate < 1) {
        logger.log(`通用采样率设为 ${sampling.sampleRate}`);
    }

    return {
        url: options.url,
        uuid: options.uuid,
        release: options.release,
        environment: options.environment,
        debug: options.debug ?? false,
        reportType: options.reportType ?? "batch",
        plugins: normalizePlugins(options.plugins),
        sampling,
        pii,
        session,
        batchSize: options.batchSize ?? DEFAULTS.batchSize,
        batchInterval: options.batchInterval ?? DEFAULTS.batchInterval,
        maxRetries: options.maxRetries ?? DEFAULTS.maxRetries,
        retryDelay: options.retryDelay ?? DEFAULTS.retryDelay,
        offline: options.offline ?? true,
        offlineLimit: options.offlineLimit ?? DEFAULTS.offlineLimit,
        maxBreadcrumbs: options.maxBreadcrumbs ?? DEFAULTS.maxBreadcrumbs,
        extra: options.extra,
    };
}

function clamp01(n: number): number {
    if (typeof n !== "number" || Number.isNaN(n)) return 1;
    return Math.min(1, Math.max(0, n));
}

function normalizePlugins(
    plugins?: Array<ReguardPlugin | PluginFactory>
): Array<ReguardPlugin | PluginFactory> {
    return Array.isArray(plugins) ? plugins : [];
}
