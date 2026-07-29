import type { ReguardPlugin, ClientApi } from "../../type";
import { EventType } from "../../type";
import { isBrowser } from "../../utils/env";

interface RequestMeta {
    method: string;
    url: string;
    startTime: number;
}

/** 请求插件：劫持 XHR.open/send 与 fetch，采集请求耗时与异常 */
export function requestPlugin(options: { ignoreUrls?: string[] } = {}): ReguardPlugin {
    const ignore = options.ignoreUrls ?? [];
    let originalOpen: XMLHttpRequest["open"] | null = null;
    let originalSend: XMLHttpRequest["send"] | null = null;
    let originalFetch: typeof fetch | null = null;
    const xhrMeta = new WeakMap<XMLHttpRequest, RequestMeta>();

    return {
        name: "request",
        setup(client: ClientApi) {
            if (!isBrowser()) return;
            if (typeof XMLHttpRequest === "undefined") return;

            originalOpen = XMLHttpRequest.prototype.open;
            originalSend = XMLHttpRequest.prototype.send;
            originalFetch = window.fetch;

            XMLHttpRequest.prototype.open = function (this: XMLHttpRequest, method: string, url: string): void {
                xhrMeta.set(this, { method, url, startTime: 0 });
                return (originalOpen as XMLHttpRequest["open"]).apply(this, arguments as unknown as Parameters<XMLHttpRequest["open"]>);
            } as XMLHttpRequest["open"];

            XMLHttpRequest.prototype.send = function (this: XMLHttpRequest, _body?: Document | XMLHttpRequestBodyInit | null): void {
                const meta = xhrMeta.get(this);
                if (meta && !shouldIgnore(meta.url)) {
                    meta.startTime = Date.now();
                    const handler = (eventType: string) => (): void => {
                        const level = this.status >= 400 || eventType === "error" || eventType === "abort" ? "error" : "info";
                        client.captureEvent({
                            type: EventType.Xhr,
                            category: "behavior",
                            level,
                            timestamp: Date.now(),
                            message: `${meta.method} ${meta.url} ${this.status}`,
                            data: {
                                eventType,
                                method: meta.method,
                                url: meta.url,
                                status: this.status,
                                statusText: this.statusText,
                                duration: Date.now() - meta.startTime,
                            },
                        });
                    };
                    this.addEventListener("load", handler("load"), false);
                    this.addEventListener("error", handler("error"), false);
                    this.addEventListener("abort", handler("abort"), false);
                }
                return (originalSend as XMLHttpRequest["send"]).apply(this, arguments as unknown as Parameters<XMLHttpRequest["send"]>);
            } as XMLHttpRequest["send"];

            // fetch 劫持
            const of = originalFetch;
            if (of) {
                window.fetch = function (this: Window, input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
                    const startTime = Date.now();
                    let method = "GET";
                    let url = "";
                    if (typeof input === "string") url = input;
                    else if (input instanceof Request) {
                        url = input.url;
                        if (input.method) method = input.method;
                    } else url = String(input);
                    if (init?.method) method = init.method;

                    if (shouldIgnore(url)) return of.apply(this, arguments as unknown as Parameters<typeof fetch>);

                    return of.apply(this, arguments as unknown as Parameters<typeof fetch>).then(
                        (response) => {
                            client.captureEvent({
                                type: EventType.Fetch,
                                category: "behavior",
                                level: response.ok ? "info" : "error",
                                timestamp: Date.now(),
                                message: `${method} ${url} ${response.status}`,
                                data: { method, url, status: response.status, duration: Date.now() - startTime },
                            });
                            return response;
                        },
                        (err) => {
                            client.captureEvent({
                                type: EventType.Fetch,
                                category: "behavior",
                                level: "error",
                                timestamp: Date.now(),
                                message: `${method} ${url} failed`,
                                data: { method, url, duration: Date.now() - startTime, error: String(err) },
                            });
                            throw err;
                        }
                    );
                } as typeof fetch;
            }
        },
        teardown() {
            if (originalOpen) XMLHttpRequest.prototype.open = originalOpen;
            if (originalSend) XMLHttpRequest.prototype.send = originalSend;
            if (originalFetch) window.fetch = originalFetch;
        },
    };

    function shouldIgnore(url: string): boolean {
        if (!ignore.length) return false;
        return ignore.some((pattern) => url.includes(pattern));
    }
}
