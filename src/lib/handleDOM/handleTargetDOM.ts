import reportTracker from "../../utils/reportTracker";

const MouseEventList: string[] = [
    "click",
    "dblclick",
    "contextmenu",
    "mousedown",
    "mouseup",
    "mouseenter",
    "mouseout",
    "mouseover",
];

export default function handleTargetDOM(): void {
    MouseEventList.forEach((ev) => {
        window.addEventListener(ev, (e: Event) => {
            const target = e.target;
            if (!(target instanceof HTMLElement)) return;

            const targetKey = target.getAttribute("target-key");
            if (targetKey) {
                const info = {
                    name: "targetDom",
                    event: ev,
                    target: targetKey,
                };
                reportTracker(info);
            }
        });
    });
}
