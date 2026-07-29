// 接口异常采集（XHR + Fetch）
import reportTracker from "../../utils/reportTracker";
import { debugLog } from "../../utils/log";

interface RequestMeta {
    method: string;
    url: string;
    startTime: number;
}

/** 每个 XHR 请求独立保存元数据，避免并发请求互相覆盖（原实现使用模块级共享变量） */
const xhrMeta = new WeakMap<XMLHttpRequest, RequestMeta>();

function requestCatch<T extends keyof XMLHttpRequest>(type1: T, type2: T): void {
    // 同时开启 fetch 监控
    fetchCatch();

    const oldOpen = XMLHttpRequest.prototype[type1] as unknown as (
        this: XMLHttpRequest,
        ...args: unknown[]
    ) => void;
    const oldSend = XMLHttpRequest.prototype[type2] as unknown as (
        this: XMLHttpRequest,
        ...args: unknown[]
    ) => void;

    XMLHttpRequest.prototype.open = function (this: XMLHttpRequest, method: string, url: string): void {
        xhrMeta.set(this, { method, url, startTime: 0 });
        oldOpen.apply(this, arguments as unknown as unknown[]);
    } as XMLHttpRequest["open"];

    XMLHttpRequest.prototype.send = function (this: XMLHttpRequest, body?: Document | XMLHttpRequestBodyInit | null): void {
        const meta = xhrMeta.get(this);
        if (meta) {
            meta.startTime = Date.now();

            const handler = (eventType: string) => (): void => {
                const duration = Date.now() - meta.startTime;
                const requestInfo = {
                    name: "request",
                    type: "xhr",
                    eventType,
                    pathName: meta.url,
                    method: meta.method,
                    status: `${this.status}-${this.statusText}`,
                    duration,
                    response: this.response ? JSON.stringify(this.response) : "",
                    params: body || "",
                };
                debugLog(requestInfo);
                reportTracker(requestInfo);
            };

            this.addEventListener("load", handler("load"), false);
            this.addEventListener("error", handler("error"), false);
            this.addEventListener("abort", handler("abort"), false);
        }

        oldSend.apply(this, arguments as unknown as unknown[]);
    } as XMLHttpRequest["send"];
}

function fetchCatch(): void {
    if (typeof window === "undefined" || !window.fetch) return;

    const originFetch = window.fetch;
    window.fetch = function (input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
        const startTime = Date.now();

        let method = "GET";
        let url = "";

        if (typeof input === "string") {
            url = input;
        } else if (input instanceof Request) {
            url = input.url;
            if (input.method) method = input.method;
        } else {
            url = String(input);
        }

        if (init?.method) {
            method = init.method;
        }

        const fetchData: Record<string, unknown> = {
            name: "request",
            type: "fetch",
            method,
            pathName: url,
            status: 0,
            duration: 0,
            response: "null",
            params: init?.body || "",
        };

        return originFetch.apply(this, arguments as unknown as [RequestInfo | URL, RequestInit?]).then((response) => {
            fetchData.status = response.status;
            fetchData.duration = Date.now() - startTime;
            debugLog(fetchData);
            reportTracker(fetchData);
            return response;
        });
    };
}

export default requestCatch;
