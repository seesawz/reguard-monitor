import reportTracker from "../../utils/reportTracker";
import { debugLog } from "../../utils/log";

export default function handleDOMContentLoaded(): void {
    document.addEventListener("DOMContentLoaded", (e: Event) => {
        const info = {
            name: "Domready",
            DOMReady: e.timeStamp,
        };
        debugLog("DOMContentLoaded", info);
        reportTracker(info);
    });
}
