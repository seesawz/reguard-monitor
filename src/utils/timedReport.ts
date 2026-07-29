import { MAX_CACHE_COUNT, MAX_WAITING_TIME } from "./constant";
import defaultReport from "./defaultReport";

let reportDatas: Record<string, unknown>[] = [];
let timer: ReturnType<typeof setTimeout> | null = null;

/**
 * 选择下一个可用的执行时机：
 *  - requestIdleCallback：浏览器空闲时执行，不抢占主线程；
 *  - requestAnimationFrame：下一次重绘前执行；
 *  - setTimeout：兜底。
 */
function nextTime(callback: () => void): void {
    const idle = (window as unknown as { requestIdleCallback?: (cb: () => void) => void }).requestIdleCallback;
    const raf = window.requestAnimationFrame;
    if (typeof idle === "function") {
        idle(callback);
    } else if (typeof raf === "function") {
        raf(callback);
    } else {
        setTimeout(callback, 17);
    }
}

function send(url: string): void {
    if (reportDatas.length === 0) return;

    const datas = reportDatas.slice(0, MAX_CACHE_COUNT); // 本批次上报数据
    reportDatas = reportDatas.slice(MAX_CACHE_COUNT); // 剩余待上报数据
    defaultReport(datas, url);

    if (reportDatas.length) {
        nextTime(() => send(url)); // 继续上报剩余内容
    }
}

/**
 * 定时/批量上报：数据先入队列，达到 MAX_CACHE_COUNT 立即 flush，
 * 否则等待 MAX_WAITING_TIME 后统一 flush。
 */
export default function timedReport(params: Record<string, unknown>, url: string): void {
    reportDatas.push(params);

    if (timer) {
        clearTimeout(timer);
        timer = null;
    }

    if (reportDatas.length >= MAX_CACHE_COUNT) {
        send(url);
    } else {
        timer = setTimeout(() => send(url), MAX_WAITING_TIME);
    }
}
