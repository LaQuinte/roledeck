"use strict";
// Requests of the popup: open an entry, an ADFS role or an app in a tab.
const PENDING_TTL_MS_ = 10 * 60 * 1000;
function isConsoleTab_(tab) {
    const hostname = URL.parse(tab.url ?? "")?.hostname ?? "";
    return /(^|\.)console\.aws\.amazon\.com$/.test(hostname);
}
async function showTab_(tab, url) {
    const properties = url === null ? { active: true } : { active: true, url };
    await browser.tabs.update(getId(tab), properties);
    if (tab.windowId !== undefined) {
        await browser.windows.update(tab.windowId, { focused: true });
    }
}
// Shows the entry's existing tab, or signs in a new one when there is none or "newTab" is set.
// With "service", the existing console tab is sent to that service, and a new one lands on it.
async function openEntry(index, newTab, service) {
    const config = await getConfig();
    const entry = config?.entries[index];
    if (config === null || entry === undefined) {
        throw new Error("Unknown entry, check the settings.");
    }
    const computed = getComputedEntry(config, entry);
    // A shortcut must not replace another page opened for the entry.
    const accepts = service === null ? null : isConsoleTab_;
    const existing = newTab ? null : await platform.findEntryTab(entry, accepts);
    if (existing !== null && service !== null) {
        await showTab_(existing, composeServiceUrl(service, computed.region, existing.url));
        return;
    }
    if (existing !== null) {
        await showTab_(existing, null);
        return;
    }
    const tabId = getId(await platform.createEntryTab(entry));
    await setPending(tabId, {
        type: "entry",
        entry: computed,
        service,
        expires: Date.now() + PENDING_TTL_MS_,
    });
    await browser.tabs.update(tabId, {
        url: composeMyAppsUrl(config, config.awsAppId),
    });
}
async function openAdfsRole(adfsRole) {
    const config = await getConfig();
    if (config === null || !getAdfsRoles(config).includes(adfsRole)) {
        throw new Error("Unknown ADFS role, check the settings.");
    }
    const tabId = getId(await browser.tabs.create({ url: "about:blank" }));
    await setPending(tabId, {
        type: "adfsRole",
        adfsRole,
        expires: Date.now() + PENDING_TTL_MS_,
    });
    await browser.tabs.update(tabId, {
        url: composeMyAppsUrl(config, config.awsAppId),
    });
}
// Signs in to a myapps tile; with "url", remembers the page to open once sign-in lands on its site.
async function openApp(index) {
    const config = await getConfig();
    const app = config?.apps?.[index];
    if (config === null || app === undefined) {
        throw new Error("Unknown app, check the settings.");
    }
    const signInUrl = composeMyAppsUrl(config, app.appId);
    if (!app.url) {
        await browser.tabs.create({ url: signInUrl });
        return;
    }
    const tabId = getId(await browser.tabs.create({ url: "about:blank" }));
    await setPending(tabId, {
        type: "app",
        appUrl: app.url,
        expires: Date.now() + PENDING_TTL_MS_,
    });
    await browser.tabs.update(tabId, { url: signInUrl });
}
async function handleAppLanding(tabId, url) {
    const pending = await getPending(tabId);
    if (pending?.type !== "app") {
        return;
    }
    if (URL.parse(url)?.origin !== new URL(pending.appUrl).origin) {
        return;
    }
    await removePending(tabId);
    await browser.tabs.update(tabId, { url: pending.appUrl });
}
