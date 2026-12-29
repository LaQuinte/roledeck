"use strict";
// AWS Switch Role page: wait for the prefilled form, click "Switch Role".
const SWITCH_BUTTON_TIMEOUT_MS_ = 15_000;
const SWITCH_BUTTON_POLL_MS_ = 250;
async function switchRole_() {
    const step = await browser.runtime.sendMessage({
        type: "switchPage",
    });
    if (!step) {
        return;
    }
    const button = await waitFor_(() => isPrefilled_(step.account) ? findSwitchButton_() : null);
    if (button === null) {
        console.warn('[Roledeck] "Switch Role" button not found, click it manually.');
        return;
    }
    button.click();
}
function isPrefilled_(account) {
    const inputs = document.querySelectorAll("input");
    return [...inputs].some((input) => input.value.replace(/-/g, "") === account);
}
function findSwitchButton_() {
    const candidates = document.querySelectorAll('button, input[type="submit"]');
    const buttons = [...candidates].filter((candidate) => !candidate.disabled);
    const switchButton = buttons.find((button) => /switch role/i.test(button.textContent || button.value));
    return (switchButton ??
        document.querySelector('form [type="submit"]:not([disabled])'));
}
// Polls "find" until it returns an element, or null after the timeout.
function waitFor_(find) {
    const { promise, resolve } = Promise.withResolvers();
    const started = Date.now();
    const timer = setInterval(() => {
        const found = find();
        if (found !== null || Date.now() - started > SWITCH_BUTTON_TIMEOUT_MS_) {
            clearInterval(timer);
            resolve(found);
        }
    }, SWITCH_BUTTON_POLL_MS_);
    return promise;
}
void switchRole_();
