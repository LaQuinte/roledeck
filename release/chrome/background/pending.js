"use strict";
// Sign-in state: one "Pending" per tab opened by the extension, in session storage.
function composePendingKey_(tabId) {
    return `tab:${tabId}`;
}
// Null once expired, which also removes it.
async function getPending(tabId) {
    const key = composePendingKey_(tabId);
    const { [key]: pending } = await browser.storage.session.get(key);
    if (pending !== undefined && pending.expires >= Date.now()) {
        return pending;
    }
    await browser.storage.session.remove(key);
    return null;
}
async function setPending(tabId, pending) {
    await browser.storage.session.set({ [composePendingKey_(tabId)]: pending });
}
async function removePending(tabId) {
    await browser.storage.session.remove(composePendingKey_(tabId));
}
