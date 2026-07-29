/** 用户信息，用于事件富化与用户关联 */
export interface UserInfo {
    id?: string;
    username?: string;
    email?: string;
    ip?: string;
    /** 其他自定义字段 */
    [key: string]: unknown;
}
