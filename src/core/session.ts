import type { SessionInfo } from "../type/session";
import type { SessionConfig } from "../type/options";
import { generateUUID } from "../utils/uuid";
import { getSessionStorage } from "../utils/storage";
import { SESSION_DEFAULTS } from "../utils/constant";
import { isBrowser } from "../utils/env";
import { logger } from "../utils/logger";

/**
 * 会话管理：
 *  - 生成 sessionId 并持久化到 sessionStorage（刷新不丢失）；
 *  - 空闲超时（默认 30min）后开启新会话；
 *  - 标记会话是否 crashed（用于 crash-free 会话率统计）。
 */
export class SessionManager {
    private session: SessionInfo | null = null;
    private readonly idleTimeout: number;
    private readonly persist: boolean;

    constructor(config: Required<SessionConfig>) {
        this.idleTimeout = config.idleTimeout;
        this.persist = config.persist;
        this.session = this.loadOrCreate();
    }

    /** 获取当前会话，若已空闲超时则新建 */
    getSession(): SessionInfo {
        const now = Date.now();
        if (this.session && now - this.session.lastActivityAt < this.idleTimeout) {
            this.session.lastActivityAt = now;
            this.persistSession();
            return this.session;
        }
        this.session = this.create();
        logger.log("新建会话", this.session.id);
        return this.session;
    }

    /** 标记当前会话发生错误（crash-free 统计用） */
    markCrashed(): void {
        if (this.session) {
            this.session.crashed = true;
            this.persistSession();
        }
    }

    /** 主动结束当前会话（如用户登出） */
    reset(): void {
        this.session = this.create();
        this.persistSession();
    }

    private create(): SessionInfo {
        const prevSeq = this.session?.sequence ?? this.loadPrevSequence();
        return {
            id: generateUUID(),
            startedAt: Date.now(),
            lastActivityAt: Date.now(),
            crashed: false,
            sequence: prevSeq + 1,
        };
    }

    private loadOrCreate(): SessionInfo | null {
        if (!isBrowser()) return null;
        const stored = this.loadStored();
        if (stored && Date.now() - stored.lastActivityAt < this.idleTimeout) {
            this.session = stored;
            return stored;
        }
        return this.create();
    }

    private loadStored(): SessionInfo | null {
        if (!this.persist) return null;
        const storage = getSessionStorage();
        if (!storage) return null;
        try {
            const raw = storage.getItem(SESSION_DEFAULTS.storageKey);
            return raw ? (JSON.parse(raw) as SessionInfo) : null;
        } catch {
            return null;
        }
    }

    private persistSession(): void {
        if (!this.persist || !this.session) return;
        const storage = getSessionStorage();
        if (!storage) return;
        try {
            storage.setItem(SESSION_DEFAULTS.storageKey, JSON.stringify(this.session));
        } catch {
            /* 忽略隐私模式等写入失败 */
        }
    }

    private loadPrevSequence(): number {
        const stored = this.loadStored();
        return stored?.sequence ?? 0;
    }
}
