"use strict";
// Keyboard shortcuts of the popup, and the hints listing them.
const hintsElement_ = getElement("hints", HTMLElement);
// Moves the focus along the entries, then the ADFS roles and the apps. The first entry is the active one while the
// filter has the focus: going up to it goes back to the filter.
function moveFocus_(step) {
    const visibleRows = getVisibleRows();
    const buttons = [
        ...visibleRows.map((row) => row.button),
        ...document.querySelectorAll("button.chip"),
    ];
    const current = activeRow?.button ?? document.activeElement;
    const next = buttons.findIndex((button) => button === current) + step;
    if (next < 0 || (next === 0 && visibleRows.length > 0)) {
        filterElement.focus();
        return;
    }
    buttons[next]?.focus();
    buttons[next]?.scrollIntoView({ block: "nearest" });
}
// Moves along the active row: its entry, then its services. In the filter, the arrows move the caret; only → at the
// end of the text leaves it. The first entry is the filter's: going back to it from a service goes to the filter.
function moveAlongRow_(event, step) {
    const row = activeRow;
    if (row === null) {
        return;
    }
    const isInFilter = event.target === filterElement;
    const isAtEnd = filterElement.selectionStart === filterElement.value.length;
    // A held → stops at the end of the text: leaving the filter takes a new press.
    if (isInFilter && (step < 0 || !isAtEnd || event.repeat)) {
        return;
    }
    const buttons = [row.button, ...row.shortcuts];
    const current = isInFilter
        ? 0
        : buttons.findIndex((button) => button === event.target);
    const next = current < 0 ? undefined : buttons[current + step];
    if (next === undefined) {
        return;
    }
    event.preventDefault();
    if (next === row.button && row === getVisibleRows()[0]) {
        filterElement.focus();
        return;
    }
    next.focus();
}
// The hint names the focused service: its icon alone may not be enough to tell. It takes the place of the service
// keys, to keep the hints on one line.
function updateOpenHint(serviceLabel) {
    getElement("open-label", HTMLElement).textContent =
        serviceLabel === null ? "Open" : `Open ${serviceLabel}`;
    getElement("service-hint", HTMLElement).hidden = serviceLabel !== null;
}
function clickButton_(button, newTab) {
    button.dispatchEvent(new MouseEvent("click", {
        bubbles: true,
        cancelable: true,
        ctrlKey: newTab,
    }));
}
function handleEnter_(event) {
    const button = event.target instanceof HTMLButtonElement
        ? event.target
        : activeRow?.button;
    event.preventDefault();
    if (button !== undefined && !event.repeat) {
        clickButton_(button, event.ctrlKey || event.metaKey);
    }
}
// "code" is the physical key: with Alt, or on an AZERTY keyboard, "key" is not the digit.
function handleServiceKey_(event) {
    const digit = event.code.match(/^Digit([1-9])$/)?.[1];
    const shortcut = activeRow?.shortcuts[Number(digit) - 1];
    if (shortcut === undefined) {
        return;
    }
    event.preventDefault();
    if (!event.repeat) {
        clickButton_(shortcut, false);
    }
}
function handleKeydown_(event) {
    if (event.isComposing) {
        return;
    }
    const hasCommandKey = event.ctrlKey || event.metaKey;
    if (event.key === "Enter") {
        handleEnter_(event);
        return;
    }
    if (event.altKey && !hasCommandKey) {
        handleServiceKey_(event);
        return;
    }
    if (hasCommandKey) {
        return;
    }
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
        event.preventDefault();
        moveFocus_(event.key === "ArrowDown" ? 1 : -1);
        return;
    }
    // Shift+arrow selects text in the filter.
    if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
        if (!event.shiftKey) {
            moveAlongRow_(event, event.key === "ArrowRight" ? 1 : -1);
        }
        return;
    }
    // Typing goes to the filter from anywhere; Space keeps pressing the focused button.
    const isTyping = event.key.length === 1 && event.key !== " ";
    if (isTyping || event.key === "Backspace") {
        filterElement.focus();
    }
}
// Outside the filter and the entries, no row is active: Enter presses the focused button.
function handleFocus_(event) {
    const { target } = event;
    if (target === filterElement) {
        activateFirstRow();
        return;
    }
    const focused = rows.find((row) => target instanceof Node && row.element.contains(target));
    setActiveRow(focused ?? null);
}
async function getKeyLabels() {
    const { os } = await browser.runtime.getPlatformInfo();
    return os === "mac"
        ? { newTab: "⌘ ↵", servicePrefix: "⌥" }
        : { newTab: "Ctrl ↵", servicePrefix: "Alt+" };
}
function showHints({ newTab, servicePrefix }, serviceCount) {
    getElement("new-tab-keys", HTMLElement).textContent = newTab;
    getElement("service-hint", HTMLElement).hidden = serviceCount === 0;
    const range = serviceCount > 1 ? `1–${serviceCount}` : "1";
    getElement("service-keys", HTMLElement).textContent =
        `${servicePrefix}${range}`;
    getElement("service-label", HTMLElement).textContent =
        serviceCount > 1 ? "Services" : "Service";
    hintsElement_.hidden = false;
}
document.addEventListener("keydown", handleKeydown_);
document.addEventListener("focusin", handleFocus_);
