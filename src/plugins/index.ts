import type { PluginFactory } from "../type";
import { pvPlugin } from "./behavior/pv";
import { domClickPlugin } from "./behavior/domClick";
import { requestPlugin } from "./behavior/request";
import { breadcrumbsPlugin } from "./behavior/breadcrumbs";
import { errorPlugin } from "./error/errors";
import { blankScreenPlugin } from "./performance/blankScreen";
import { webVitalsPlugin } from "./performance/webVitals";

export { pvPlugin, domClickPlugin, requestPlugin, breadcrumbsPlugin, errorPlugin, blankScreenPlugin, webVitalsPlugin };
export { installVueErrorHandler, reportReactError, setRelease } from "./frameworks";

/** 默认启用的全部插件 */
export const defaultPlugins: PluginFactory[] = [
    errorPlugin,
    pvPlugin,
    domClickPlugin,
    requestPlugin,
    breadcrumbsPlugin,
    blankScreenPlugin,
    webVitalsPlugin,
];
