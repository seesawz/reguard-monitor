/** 插件事件监听器管理：集中注册/移除，便于 teardown 还原 */
export class Listeners {
    private list: Array<{ target: EventTarget; type: string; handler: EventListenerOrEventListenerObject; options?: boolean | AddEventListenerOptions }> = [];

    add(target: EventTarget, type: string, handler: EventListenerOrEventListenerObject, options?: boolean | AddEventListenerOptions): void {
        target.addEventListener(type, handler, options);
        this.list.push({ target, type, handler, options });
    }

    removeAll(): void {
        for (const { target, type, handler, options } of this.list) {
            target.removeEventListener(type, handler, options);
        }
        this.list = [];
    }
}
