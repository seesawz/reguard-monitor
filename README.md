[![License: MITNC-1.0](https://img.shields.io/badge/License-MITNC--1.0-red.svg)](https://github.com/the-shop/mitnc/blob/main/LICENSE)

# @reguard/monitor

> 企业级前端监控 SDK —— PV / DOM / 异常 / 请求 / 白屏 / Web Vitals / 面包屑 / 采样限流 / 离线队列重试 / 会话管理 / PII 脱敏 / 多框架集成

`@reguard/monitor` 是一个零运行时依赖、分层插件化的前端监控 SDK。核心极小，所有监控能力以插件形式按需启用，事件经「富化 → 采样 → 脱敏 → 批量/离线/重试」管道后上报，适合在生产环境承载企业级监控需求。

- **零运行时依赖**：Web Vitals、IndexedDB、UUID 等全部自实现，单文件即可引入
- **SSR 安全**：全链路对 `window`/`navigator`/`document`/`indexedDB` 做环境探测，Node 环境不抛错
- **插件化**：内置 7 个监控插件，支持自定义插件与裁剪
- **可靠性**：失败重试、指数退避、IndexedDB 离线持久化、断网自动补传、页面卸载 beacon 兜底

---

## 目录

- [安装](#安装)
- [快速开始](#快速开始)
- [模块加载方式](#模块加载方式)
- [配置项](#配置项)
- [核心 API](#核心-api)
- [内置插件](#内置插件)
- [企业特性详解](#企业特性详解)
  - [采样与限流](#采样与限流)
  - [离线队列与重试](#离线队列与重试)
  - [会话管理](#会话管理)
  - [Web Vitals](#web-vitals)
  - [面包屑 Breadcrumbs](#面包屑-breadcrumbs)
  - [PII 隐私脱敏](#pii-隐私脱敏)
  - [插件化架构](#插件化架构)
  - [多框架与 Release 追踪](#多框架与-release-追踪)
- [事件数据结构](#事件数据结构)
- [自定义插件](#自定义插件)
- [高级用法](#高级用法)
- [构建产物](#构建产物)
- [FAQ](#faq)

---

## 安装

```bash
npm install @reguard/monitor
# 或
yarn add @reguard/monitor
# 或
pnpm add @reguard/monitor
```

---

## 快速开始

仅需配置 `url`，默认即启用全部监控能力：

```ts
import { Reguard } from "@reguard/monitor";

const reguard = new Reguard({
    url: "https://collector.example.com/report",
    release: "my-app@1.0.0",
    environment: "production",
    uuid: "user-123",
    debug: false,
});

// 手动埋点
reguard.captureMessage("页面初始化完成", "info");
reguard.setTag("channel", "web");
```

SDK 会自动采集：JS/Promise/资源异常、PV、DOM 点击、XHR/Fetch、白屏、Web Vitals，以及 console/点击/路由面包屑。

---

## 模块加载方式

### ES Module

```ts
import { Reguard, EventType } from "@reguard/monitor";
```

### CommonJS

```js
const { Reguard } = require("@reguard/monitor");
```

### UMD / CDN（浏览器直接引入）

```html
<script src="https://unpkg.com/@reguard/monitor/dist/index.js"></script>
<script>
    const reguard = new Reguard.Reguard({
        url: "https://collector.example.com/report",
    });
</script>
```

UMD 全局变量名为 `Reguard`，所有命名导出挂在其下（如 `Reguard.EventType`、`Reguard.pvPlugin`）。

---

## 配置项

| 选项 | 类型 | 默认值 | 说明 |
| --- | --- | --- | --- |
| `url` | `string` | **必填** | 上报地址 |
| `release` | `string` | - | 应用版本，用于 release 追踪 / source map 关联 |
| `environment` | `string` | - | 环境，如 `production` / `staging` / `development` |
| `uuid` | `string` | - | 用户标识（等价于 `setUser({ id })`） |
| `debug` | `boolean` | `false` | 调试模式，输出详细日志 |
| `reportType` | `"immediate" \| "batch"` | `"batch"` | 上报方式：立即 / 批量 |
| `plugins` | `Array<Plugin \| PluginFactory>` | 全部默认插件 | 自定义插件集合；传空数组则不启用任何插件 |
| `batchSize` | `number` | `10` | 单次批量上报最大条数 |
| `batchInterval` | `number` | `5000` | 批量上报等待时间（ms） |
| `maxRetries` | `number` | `3` | 失败最大重试次数 |
| `retryDelay` | `number` | `1000` | 重试初始退避（ms），指数增长，上限 30s |
| `offline` | `boolean` | `true` | 是否启用 IndexedDB 离线持久化 |
| `offlineLimit` | `number` | `500` | 离线存储最大条数，超出丢弃最旧 |
| `maxBreadcrumbs` | `number` | `30` | 面包屑最大缓存数 |
| `extra` | `Record<string, unknown>` | - | 附加到每个事件的自定义字段 |
| `sampling` | `SamplingConfig` | 见下 | 采样与限流配置 |
| `pii` | `PIIConfig` | 见下 | PII 脱敏配置 |
| `session` | `SessionConfig` | 见下 | 会话配置 |

### `sampling` 采样与限流

| 字段 | 默认值 | 说明 |
| --- | --- | --- |
| `sampleRate` | `1` | 通用采样率 0~1（全量=1） |
| `errorSampleRate` | `1` | 错误事件采样率 0~1（建议保持 1） |
| `dedupeWindow` | `300000` (5min) | 同一错误去重窗口（ms） |
| `throttleWindow` | `60000` (60s) | 节流窗口（ms） |
| `maxEventsPerWindow` | `50` | 单类型事件在节流窗口内最大条数 |

### `pii` 脱敏

| 字段 | 默认值 | 说明 |
| --- | --- | --- |
| `fields` | `["password","passwd","token","authorization","secret","creditcard","ssn"]` | 命中字段名（不区分大小写）整值替换 |
| `patterns` | `[]` | 自定义脱敏正则 |
| `builtinPatterns` | `true` | 启用内置正则（邮箱/手机号/身份证/IP） |
| `mask` | `"******"` | 替换符 |

### `session` 会话

| 字段 | 默认值 | 说明 |
| --- | --- | --- |
| `idleTimeout` | `1800000` (30min) | 会话空闲超时（ms） |
| `persist` | `true` | 是否用 sessionStorage 持久化会话 |

---

## 核心 API

### `captureEvent(event)`

向管道投递一个事件，经富化/采样/脱敏后入队上报。

```ts
reguard.captureEvent({
    type: EventType.Custom,
    category: "system",
    level: "info",
    message: "下单成功",
    timestamp: Date.now(),
    data: { orderId: "123", amount: 99.9 },
    tags: { biz: "trade" },
});
```

### `captureMessage(message, level?)`

快速上报一条文本消息（`type` 为 `custom`）。

```ts
reguard.captureMessage("用户完成支付", "info");
reguard.captureMessage("库存不足", "warning");
reguard.captureMessage("支付网关异常", "error");
```

### `addBreadcrumb(crumb)`

手动添加一条面包屑，错误事件发生时会一并上报。

```ts
reguard.addBreadcrumb({
    type: "custom",
    message: "进入结算页",
    level: "info",
    data: { from: "cart" },
});
```

### 上下文管理

```ts
// 用户信息，附加到每个事件
reguard.setUser({ id: "u-123", username: "alice", email: "alice@example.com" });

// 标签
reguard.setTag("channel", "web");
reguard.setTag("version", "1.0.0");

// release / 环境（也可在 options 中配置）
reguard.setRelease("my-app@1.2.3");
reguard.setEnvironment("production");
```

### 会话与队列

```ts
// 获取当前会话信息（id / startedAt / crashed 等）
const session = reguard.getSession();
console.log(session?.id);

// 主动 flush 当前内存队列
await reguard.flush();

// 重置会话（如用户切换账号）
reguard.resetSession();
```

### `destroy()`

卸载所有插件、移除监听、销毁队列。常用于 SPA 路由销毁或测试清理。

```ts
reguard.destroy();
```

---

## 内置插件

默认全部启用。若 `options.plugins` 传入数组，则**只启用传入的插件**。

| 插件 | 工厂函数 | 说明 |
| --- | --- | --- |
| 错误监控 | `errorPlugin()` | JS 错误 / 未捕获 Promise / 静态资源加载错误 |
| PV 监控 | `pvPlugin({ history?, hash? })` | history / hash 路由变化 + 首次进入 |
| DOM 点击 | `domClickPlugin()` | 携带 `target-key` 属性的元素点击 |
| 请求监控 | `requestPlugin({ ignoreUrls? })` | XHR / Fetch 耗时与异常 |
| 面包屑 | `breadcrumbsPlugin()` | 自动采集 console / 点击 / 路由 |
| 白屏检测 | `blankScreenPlugin()` | 网格采样判定白屏 |
| Web Vitals | `webVitalsPlugin()` | LCP / CLS / INP / TTFB / FID |

### 按需启用

```ts
import {
    Reguard, errorPlugin, pvPlugin, webVitalsPlugin,
} from "@reguard/monitor";

const reguard = new Reguard({
    url: "https://collector.example.com/report",
    plugins: [errorPlugin(), pvPlugin({ hash: true }), webVitalsPlugin()],
});
```

### 请求监控忽略特定 URL

避免把上报请求自身或第三方打点计入：

```ts
reguard = new Reguard({
    url: "https://collector.example.com/report",
    plugins: [requestPlugin({ ignoreUrls: ["collector.example.com", "google-analytics"] })],
});
```

---

## 企业特性详解

### 采样与限流

控制上报量与成本，同时保证错误优先：

```ts
new Reguard({
    url: "...",
    sampling: {
        sampleRate: 0.1,        // 仅采集 10% 的常规事件
        errorSampleRate: 1,     // 错误 100% 采集
        dedupeWindow: 5 * 60 * 1000,  // 相同错误 5 分钟内仅上报一次
        throttleWindow: 60 * 1000,    // 60 秒节流窗口
        maxEventsPerWindow: 50,       // 单类型每窗口最多 50 条
    },
});
```

- **确定性采样**：基于事件哈希稳定映射，同一事件结果一致，避免抖动
- **节流**：非错误事件按类型限流，错误事件不受节流限制
- **去重**：按 `type + message + source` 聚合，窗口内重复错误丢弃

### 离线队列与重试

保证弱网/断网下数据不丢：

- 事件先入内存队列，按 `batchSize` / `batchInterval` 批量上报
- 上报失败（网络错误 / 5xx / 429）写入 **IndexedDB**，监听 `online` 事件自动补传
- 重试采用**指数退避**（`retryDelay * 2^n`，上限 30s），4xx 不重试
- 页面卸载（`pagehide`）用 `sendBeacon` 兜底发送内存剩余数据

```ts
new Reguard({
    url: "...",
    reportType: "batch",   // 批量模式
    batchSize: 20,
    batchInterval: 3000,
    maxRetries: 5,
    retryDelay: 1000,
    offline: true,         // 启用 IndexedDB 离线
    offlineLimit: 1000,    // 最多缓存 1000 条
});
```

> 若需每条立即上报，设 `reportType: "immediate"`（仍受批量队列调度，但事件到达即触发 flush）。

### 会话管理

- 自动生成 `sessionId`，持久化到 `sessionStorage`，刷新不丢失
- 空闲超时（默认 30min）后自动开启新会话，序号递增
- 错误事件标记 `session.crashed = true`，服务端可据此计算 **crash-free 会话率**

每个事件自动携带 `session` 字段：

```json
{
    "session": {
        "id": "8f3b...-...-...",
        "startedAt": 1785329392887,
        "lastActivityAt": 1785329401234,
        "crashed": false,
        "sequence": 3
    }
}
```

### Web Vitals

零依赖自实现，基于 `PerformanceObserver` 采集核心性能指标并按官方阈值评级：

| 指标 | good | needs-improvement | poor | 说明 |
| --- | --- | --- | --- | --- |
| LCP | ≤2500ms | ≤4000ms | >4000ms | 最大内容绘制（页面隐藏时上报最终值） |
| CLS | ≤0.1 | ≤0.25 | >0.25 | 累积布局偏移 |
| INP | ≤200ms | ≤500ms | >500ms | 交互延迟（最差交互） |
| FID | ≤100ms | ≤300ms | >300ms | 首次输入延迟 |
| TTFB | ≤800ms | ≤1800ms | >1800ms | 首字节时间 |

每项指标就绪后作为 `web_vital` 事件上报：

```json
{
    "type": "web_vital",
    "category": "performance",
    "message": "LCP=2310.42 (good)",
    "data": { "name": "LCP", "value": 2310.42, "rating": "good" }
}
```

### 面包屑 Breadcrumbs

错误发生前的用户操作轨迹，帮助还原现场。`breadcrumbsPlugin` 自动采集：

- **console**：`error` / `warn` / `log` 调用
- **click**：元素点击（含选择器描述）
- **navigation**：路由变化（`popstate` / `hashchange`）

错误事件会自动附带最近 `maxBreadcrumbs`（默认 30）条面包屑：

```json
{
    "type": "js_error",
    "breadcrumbs": [
        { "type": "click", "message": "<button>立即购买</button>", "timestamp": 1785329392000 },
        { "type": "navigation", "message": "https://app.test/checkout", "timestamp": 1785329393000 },
        { "type": "console", "message": "Error: 余额不足", "level": "error", "timestamp": 1785329394000 }
    ]
}
```

### PII 隐私脱敏

满足合规要求，上报前自动脱敏。**仅作用于 `data` 与 `breadcrumbs`，不触碰 `release`/`environment`/`session` 等信封字段**。

```ts
new Reguard({
    url: "...",
    pii: {
        builtinPatterns: true,   // 内置：邮箱/手机号/身份证/IP
        fields: ["password", "idCard", "bankCard"],  // 追加字段名
        patterns: [/customer_id_\d+/],               // 追加自定义正则
        mask: "***",
    },
});
```

示例：`{ password: "123456", email: "a@b.com", note: "ok" }` → `{ password: "***", email: "***", note: "ok" }`

### 插件化架构

内置插件均实现 `ReguardPlugin` 接口：

```ts
interface ReguardPlugin {
    name: string;
    setup(client: ClientApi): void;   // 安装：注册监听、劫持 API
    teardown?(): void;                // 卸载：还原（热更新/测试/destroy）
}
```

- `new Reguard()` 时若未传 `plugins`，启用 `defaultPlugins` 全集
- 传入 `plugins` 则精确控制启用项
- `destroy()` 会依次调用各插件 `teardown`

### 多框架与 Release 追踪

框架错误处理函数以运行时入参传入，避免硬依赖 vue/react：

#### Vue

```ts
import { Reguard, installVueErrorHandler } from "@reguard/monitor";
import { createApp } from "vue";
import App from "./App.vue";

const reguard = new Reguard({ url: "...", release: "web@1.0.0" });
const app = createApp(App);

// 捕获 Vue 组件内错误
installVueErrorHandler(reguard, app);

app.mount("#app");
```

#### React

在 ErrorBoundary 的 `componentDidCatch` 中上报：

```tsx
import { Reguard, reportReactError } from "@reguard/monitor";

const reguard = new Reguard({ url: "...", release: "web@1.0.0" });

class ErrorBoundary extends React.Component {
    componentDidCatch(error: Error, info: React.ErrorInfo) {
        reportReactError(reguard, error, info);
    }
    render() { return this.props.children; }
}
```

#### Release 追踪 / Source Map

设置 `release` 后，每个事件携带该字段；服务端据此关联上传的 source map 进行堆栈还原：

```ts
new Reguard({ url: "...", release: "web@1.0.0" });
// 或运行时
reguard.setRelease("web@1.0.1");
```

---

## 事件数据结构

所有事件最终上报格式（信封字段由 pipeline 富化填充）：

```ts
interface ReguardEvent {
    // ===== 业务字段（插件/调用方提供）=====
    type: EventType | string;          // 事件类型
    category: "error" | "performance" | "behavior" | "system";
    level: "info" | "warning" | "error" | "fatal";
    message?: string;
    timestamp: number;                 // 毫秒时间戳
    data?: Record<string, unknown>;    // 业务数据（经 PII 脱敏）
    tags?: Record<string, string>;

    // ===== 信封字段（pipeline 富化）=====
    sdkVersion?: string;
    session?: SessionInfo;
    user?: UserInfo;
    release?: string;
    environment?: string;
    breadcrumbs?: Breadcrumb[];        // 仅错误事件附加
}
```

### 内置事件类型（`EventType`）

| 枚举 | 值 | 说明 |
| --- | --- | --- |
| `PV` | `pv` | 页面浏览 |
| `DomClick` | `dom_click` | DOM 点击 |
| `JsError` | `js_error` | JS 错误 |
| `PromiseError` | `promise_error` | 未捕获 Promise |
| `ResourceError` | `resource_error` | 资源加载错误 |
| `Xhr` | `xhr` | XHR 请求 |
| `Fetch` | `fetch` | Fetch 请求 |
| `WebVital` | `web_vital` | Web Vitals 指标 |
| `BlankScreen` | `blank_screen` | 白屏 |
| `Performance` | `performance` | 性能指标 |
| `Custom` | `custom` | 自定义事件 |

### 上报格式

服务端收到的请求体为 **事件数组**（批量上报）：

```json
[
    { "type": "pv", "category": "behavior", "level": "info", "timestamp": 1785329392887, "session": { "id": "..." }, "sdkVersion": "2.0.0", "..." : "..." },
    { "type": "js_error", "category": "error", "level": "error", "message": "...", "..." : "..." }
]
```

---

## 自定义插件

实现 `ReguardPlugin` 接口即可，通过 `client.captureEvent` 上报：

```ts
import { Reguard, type ReguardPlugin, type ClientApi, EventType } from "@reguard/monitor";

// 采集长任务
function longTaskPlugin(): ReguardPlugin {
    let observer: PerformanceObserver | null = null;
    return {
        name: "long-task",
        setup(client: ClientApi) {
            if (typeof PerformanceObserver === "undefined") return;
            observer = new PerformanceObserver((list) => {
                for (const entry of list.getEntries()) {
                    client.captureEvent({
                        type: EventType.Performance,
                        category: "performance",
                        level: "warning",
                        message: `长任务 ${entry.duration.toFixed(0)}ms`,
                        timestamp: Date.now(),
                        data: { duration: entry.duration, name: entry.name },
                    });
                }
            });
            observer.observe({ entryTypes: ["longtask"] });
        },
        teardown() {
            observer?.disconnect();
            observer = null;
        },
    };
}

const reguard = new Reguard({
    url: "https://collector.example.com/report",
    plugins: [longTaskPlugin()],  // 仅启用自定义插件
});
```

插件通过 `ClientApi` 与核心交互，可用能力：`captureEvent` / `captureMessage` / `addBreadcrumb` / `setUser` / `setTag` / `setRelease` / `getSession` / `options`。

---

## 高级用法

### 完整生产配置示例

```ts
import { Reguard, errorPlugin, pvPlugin, webVitalsPlugin, requestPlugin, installVueErrorHandler } from "@reguard/monitor";

const reguard = new Reguard({
    url: "https://collector.example.com/report",
    release: __APP_VERSION__,          // 构建时注入
    environment: process.env.NODE_ENV,
    debug: process.env.NODE_ENV !== "production",
    reportType: "batch",
    batchSize: 20,
    batchInterval: 5000,
    maxRetries: 5,
    offline: true,
    offlineLimit: 1000,
    maxBreadcrumbs: 50,
    sampling: {
        sampleRate: 0.3,
        errorSampleRate: 1,
        dedupeWindow: 5 * 60 * 1000,
    },
    pii: {
        builtinPatterns: true,
        fields: ["password", "token", "phone", "idCard"],
    },
    session: { idleTimeout: 30 * 60 * 1000 },
    plugins: [errorPlugin(), pvPlugin({ history: true }), requestPlugin({ ignoreUrls: ["collector.example.com"] }), webVitalsPlugin()],
});

// 用户登录后关联用户
reguard.setUser({ id: userId, username });

// 关闭页面前提早 flush
window.addEventListener("beforeunload", () => reguard.flush());
```

### 手动标记会话与上下文

```ts
// 用户切换账号
reguard.resetSession();
reguard.setUser({ id: newUser });
reguard.setTag("role", "admin");
```

### 与路由库集成（SPA）

`pvPlugin` 已劫持 `history.pushState/replaceState`，主流路由库（vue-router / react-router）的 history 模式无需额外处理。hash 模式启用 `pvPlugin({ hash: true })`。

---

## 构建产物

| 文件 | 格式 | 用途 |
| --- | --- | --- |
| `dist/index.esm.js` | ES Module | 打包器（webpack/vite/rollup）`import` |
| `dist/index.cjs.js` | CommonJS | Node `require` |
| `dist/index.js` | UMD | 浏览器 `<script>` / CDN，全局变量 `Reguard` |
| `dist/index.d.ts` | TypeScript 声明 | 类型提示 |

`package.json` 已配置 `exports`/`module`/`main`/`types`/`unpkg`/`jsdelivr`，主流工具会自动选取合适产物。

### 本地构建

```bash
npm install
npm run build       # 产出 dist/
npm run typecheck   # 类型检查
npm test            # 单元测试（Vitest，187+ 用例，覆盖每一层/每个插件）
npm run test:watch  # 单测 watch 模式
npm run smoke       # 构建 + 企业特性冒烟测试（16 项）
```

测试基于 Vitest + jsdom + fake-indexeddb，覆盖：utils / core(config·session·context·breadcrumbs) / transport(beacon·fetch·xhr·manager) / queue(offlineStore·eventQueue) / pipeline(sampling·pii·pipeline) / 全部 8 个插件 / client 集成。

---

## FAQ

**Q：SDK 自身的上报请求会被请求监控计入吗？**
会。建议通过 `requestPlugin({ ignoreUrls: ["你的上报域名"] })` 忽略，避免循环。

**Q：离线存储用什么？容量超限怎么办？**
使用 IndexedDB（不支持的隐私模式/旧浏览器静默降级为纯内存）。超过 `offlineLimit` 时丢弃最旧数据。

**Q：SSR（Next.js / Nuxt）下会报错吗？**
不会。全链路对浏览器 API 做了 `typeof` 探测，Node 环境下插件 `setup` 会安全跳过。建议仅在客户端初始化。

**Q：如何关闭某项监控？**
传入 `plugins` 数组，仅列出需要的插件；或实现自定义插件集合。

**Q：`immediate` 与 `batch` 模式的区别？**
`batch`：事件入队，达 `batchSize` 或 `batchInterval` 后批量发送（默认，省请求）。
`immediate`：每条事件到达即触发发送（仍经队列，若上一次发送未完成会排队）。

**Q：错误去重的判定依据？**
`type + message + source(fileName/url/pathName)`，在 `dedupeWindow` 内视为重复。

**Q：如何关联 source map？**
设置 `release`，事件携带该字段；在 CI 中上传对应版本的 source map 到服务端即可。

---

## License

ISC
