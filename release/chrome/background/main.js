"use strict";
// Entry point of the background: routes the messages and listens to the browser. Loaded last.
async function respond_(action) {
    try {
        await action;
        return { error: null };
    }
    catch (error) {
        return { error: getErrorMessage(error) };
    }
}
function getSenderTab_(sender) {
    if (sender.tab === undefined) {
        throw new Error("Message not sent by a tab");
    }
    return sender.tab;
}
async function handleMessage_(message, sender) {
    switch (message.type) {
        case "open":
            return respond_(openEntry(message.index, message.newTab ?? false, message.service ?? null));
        case "openAdfsRole":
            return respond_(openAdfsRole(message.adfsRole));
        case "openApp":
            return respond_(openApp(message.index));
        case "saml":
            return getSamlStep(getId(getSenderTab_(sender)));
        case "console": {
            const tab = getSenderTab_(sender);
            return getConsoleStep(getId(tab), tab.url ?? null);
        }
        case "switchPage":
            return getSwitchPageStep(getId(getSenderTab_(sender)));
    }
}
browser.runtime.onMessage.addListener(handleMessage_);
browser.tabs.onRemoved.addListener((tabId) => {
    void removePending(tabId);
});
// Waits for a full page load: the sign-in response has then set the app session cookies.
// "tab.url" is only known on sites the extension may access (AWS and granted app sites).
browser.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
    if (changeInfo.status === "complete" && tab.url) {
        void handleAppLanding(tabId, tab.url);
    }
});
browser.runtime.onInstalled.addListener(() => {
    void migrateConfig();
});
