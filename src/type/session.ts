/** 会话信息，附加到每个事件用于关联同一会话内的行为 */
export interface SessionInfo {
    /** 会话唯一标识 */
    id: string;
    /** 会话开始时间戳 */
    startedAt: number;
    /** 最近一次活动时间戳 */
    lastActivityAt: number;
    /** 该会话是否已发生错误（用于 crash-free 会话率统计） */
    crashed: boolean;
    /** 会话序号（同一浏览器内第几次会话） */
    sequence: number;
}
