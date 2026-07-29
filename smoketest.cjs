// 企业级特性冒烟测试
const fetchCalls = [];

function mockResponse(ok, status) {
    return Promise.resolve({ ok, status, json: () => Promise.resolve({}) });
}

global.window = {
    location: { href: "https://app.test/home", referrer: "" },
    history: { pushState: () => {}, replaceState: () => {} },
    addEventListener: () => {},
    removeEventListener: () => {},
    fetch: (url, init) => { fetchCalls.push({ url, body: init?.body }); return mockResponse(true, 200); },
    screen: { width: 1920, height: 1080 },
    innerWidth: 1280,
    innerHeight: 720,
    XMLHttpRequest: function () {
        this.open = () => {}; this.send = () => {}; this.setRequestHeader = () => {};
        this.addEventListener = () => {};
    },
};
global.document = {
    readyState: "complete",
    addEventListener: () => {},
    removeEventListener: () => {},
    elementsFromPoint: () => [null],
    referrer: "",
};
global.navigator = { sendBeacon: () => true, onLine: true };
global.performance = { getEntriesByType: () => [], timing: {} };
global.PerformanceObserver = function (cb) { this.observe = () => {}; this.disconnect = () => {}; };
global.localStorage = { getItem: () => null, setItem: () => {}, removeItem: () => {} };
global.sessionStorage = { getItem: () => null, setItem: () => {}, removeItem: () => {} };
global.Event = function (t) { this.type = t; };
global.Blob = function (parts) { this.text = () => Promise.resolve(parts[0]); };
global.requestIdleCallback = undefined;
global.requestAnimationFrame = undefined;

const mod = require("./dist/index.cjs.js");
const Reguard = mod.Reguard || mod.default || mod;

let passed = 0, failed = 0;
function assert(name, cond) {
    if (cond) { passed++; console.log("  ✓", name); }
    else { failed++; console.log("  ✗", name); }
}

async function lastPayload() {
    if (fetchCalls.length === 0) return null;
    const parsed = JSON.parse(fetchCalls[fetchCalls.length - 1].body);
    // 批量上报为数组，取首条
    return Array.isArray(parsed) ? parsed[0] : parsed;
}
const tick = () => new Promise((r) => setTimeout(r, 10));

(async () => {
    // ===== 1. 基础：captureMessage 经管道富化后上报 =====
    const r = new Reguard({
        url: "https://collector.test/report",
        release: "2.0.0",
        environment: "test",
        uuid: "u-001",
        debug: false,
        reportType: "immediate",
    });
    r.setTag("channel", "web");
    r.captureMessage("hello", "info");
    await tick();
    let p = await lastPayload();
    assert("事件携带 release", p && p.release === "2.0.0");
    assert("事件携带 environment", p && p.environment === "test");
    assert("事件携带 tag", p && p.tags && p.tags.channel === "web");
    assert("事件携带 sdkVersion", p && typeof p.sdkVersion === "string");
    assert("事件携带 session", p && p.session && typeof p.session.id === "string");
    assert("事件携带 user.id", p && p.user && p.user.id === "u-001");
    assert("事件类型为 custom", p && p.type === "custom");

    // ===== 2. PII 脱敏 =====
    r.captureEvent({
        type: "custom", category: "system", level: "info", timestamp: Date.now(),
        data: { password: "secret123", email: "a@b.com", safe: "ok" },
    });
    await tick();
    p = await lastPayload();
    assert("password 字段被脱敏", p && p.data.password === "******");
    assert("邮箱被脱敏", p && p.data.email === "******");
    assert("普通字段保留", p && p.data.safe === "ok");

    // ===== 3. 面包屑：错误事件携带现场 =====
    r.addBreadcrumb({ type: "click", message: "点击了按钮", level: "info" });
    r.captureEvent({ type: "js_error", category: "error", level: "error", message: "boom", timestamp: Date.now() });
    await tick();
    p = await lastPayload();
    assert("错误事件携带面包屑", p && Array.isArray(p.breadcrumbs) && p.breadcrumbs.some((c) => c.message === "点击了按钮"));
    assert("错误事件标记 session crashed", p && p.session && p.session.crashed === true);

    // ===== 4. 采样：sampleRate=0 丢弃非错误，errorSampleRate=1 保留错误 =====
    const r2 = new Reguard({
        url: "https://collector.test/report2",
        debug: false, reportType: "immediate",
        sampling: { sampleRate: 0, errorSampleRate: 1 },
    });
    const beforeErr = fetchCalls.length;
    r2.captureEvent({ type: "pv", category: "behavior", level: "info", timestamp: Date.now() }); // 被采样丢弃
    await tick();
    assert("behavior 事件被采样丢弃", fetchCalls.length === beforeErr);
    r2.captureEvent({ type: "js_error", category: "error", level: "error", message: "e", timestamp: Date.now() });
    await tick();
    assert("error 事件通过采样", fetchCalls.length === beforeErr + 1);

    // ===== 5. 错误去重 =====
    const beforeDedup = fetchCalls.length;
    r2.captureEvent({ type: "js_error", category: "error", level: "error", message: "dup", timestamp: Date.now(), data: { fileName: "a.js" } });
    r2.captureEvent({ type: "js_error", category: "error", level: "error", message: "dup", timestamp: Date.now(), data: { fileName: "a.js" } });
    await tick();
    assert("相同错误去重仅上报一次", fetchCalls.length === beforeDedup + 1);

    // ===== 6. 未配置 url 抛错 =====
    let threw = false;
    try { new Reguard({ url: "" }); } catch { threw = true; }
    assert("缺少 url 抛错", threw);

    console.log(`\n结果: ${passed} 通过, ${failed} 失败`);
    process.exit(failed ? 1 : 0);
})();
