"use strict";
// Requests sent to the background, and the message shown when one fails.
const messageElement = getElement("message", HTMLElement);
let isOpening_ = false;
// Shows the error of a request, or closes the popup once the request is done.
function showResult_(result) {
    if (result.error !== null) {
        messageElement.textContent = result.error;
        return;
    }
    window.close();
}
async function requestEntry(index, newTab, service) {
    // On macOS, Ctrl+click can fire both "click" and "contextmenu": open only once.
    if (isOpening_) {
        return;
    }
    isOpening_ = true;
    messageElement.textContent = "";
    let result;
    try {
        result = await browser.runtime.sendMessage({
            type: "open",
            index,
            newTab,
            service,
        });
    }
    finally {
        isOpening_ = false;
    }
    showResult_(result);
}
async function requestAdfsRole(adfsRole, copiesLogin) {
    messageElement.textContent = "";
    if (copiesLogin) {
        try {
            await navigator.clipboard.writeText("aws login");
        }
        catch (error) {
            messageElement.textContent = `Could not copy AWS login command: ${getErrorMessage(error)}`;
            return;
        }
    }
    const result = await browser.runtime.sendMessage({
        type: "openAdfsRole",
        adfsRole,
    });
    showResult_(result);
}
async function requestApp(index) {
    messageElement.textContent = "";
    const result = await browser.runtime.sendMessage({
        type: "openApp",
        index,
    });
    showResult_(result);
}
