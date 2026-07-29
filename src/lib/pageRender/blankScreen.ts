import reportTracker from "../../utils/reportTracker";
import { debugLog } from "../../utils/log";

/** 采样点的容器选择器：命中这些选择器说明该点为空白 */
const wrapperSelectors = ["body", "html", "#container", "#root", ".content"];
/** 采样点总数为 18（x/y 各 9），空白点数达到该阈值判定为白屏 */
const BLANK_THRESHOLD = 16;

function getSelector(element: Element): string {
    if (element.id) {
        return `#${element.id}`;
    }
    if (element.className && typeof element.className === "string") {
        const cls = element.className
            .split(" ")
            .filter((item) => !!item)
            .join(".");
        return cls ? `.${cls}` : element.nodeName.toLowerCase();
    }
    return element.nodeName.toLowerCase();
}

/** 白屏检测：在页面上以网格采样取元素，若绝大多数采样点落在空容器上则判定为白屏 */
export default function blankScreen(): void {
    let emptyPoints = 0;

    function isWrapper(element: Element): void {
        const selector = getSelector(element);
        if (wrapperSelectors.indexOf(selector) >= 0) {
            emptyPoints++;
        }
    }

    window.addEventListener("load", () => {
        for (let i = 1; i <= 9; i++) {
            const xElements = document.elementsFromPoint((window.innerWidth * i) / 10, window.innerHeight / 2);
            const yElements = document.elementsFromPoint(window.innerWidth / 2, (window.innerHeight * i) / 10);
            if (xElements[0]) isWrapper(xElements[0]);
            if (yElements[0]) isWrapper(yElements[0]);
        }

        if (emptyPoints >= BLANK_THRESHOLD) {
            const centerElements = document.elementsFromPoint(window.innerWidth / 2, window.innerHeight / 2);
            const reportData = {
                name: "白屏",
                type: "blank",
                emptyPoints: String(emptyPoints),
                screen: `${window.screen.width}x${window.screen.height}`,
                viewPoint: `${window.innerWidth}x${window.innerHeight}`,
                selector: centerElements[0] ? getSelector(centerElements[0]) : "",
            };
            debugLog("白屏", reportData);
            reportTracker(reportData);
        }
    });
}
