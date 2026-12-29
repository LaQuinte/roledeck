"use strict";
const PENDING_TTL_MS_ = 10 * 60 * 1000;
const MAX_SWITCH_ATTEMPTS_ = 3;
function isConsoleTab_(tab) {
    const hostname = URL.parse(tab.url ?? "")?.hostname ?? "";
    return /(^|\.)console\.aws\.amazon\.com$/.test(hostname);
}
function composePendingKey_(tabId) {
    return `tab:${tabId}`;
}
async function getPending_(tabId) {
    const key = composePendingKey_(tabId);
    const { [key]: pending } = await browser.storage.session.get(key);
    if (pending !== undefined && pending.expires >= Date.now()) {
        return pending;
    }
    await browser.storage.session.remove(key);
    return null;
}
async function setPending_(tabId, pending) {
    await browser.storage.session.set({ [composePendingKey_(tabId)]: pending });
}
async function removePending_(tabId) {
    await browser.storage.session.remove(composePendingKey_(tabId));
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
async function openEntry_(index, newTab, service) {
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
    await setPending_(tabId, {
        type: "entry",
        entry: computed,
        service,
        expires: Date.now() + PENDING_TTL_MS_,
    });
    await browser.tabs.update(tabId, {
        url: composeMyAppsUrl(config, config.awsAppId),
    });
}
async function openAdfsRole_(adfsRole) {
    const config = await getConfig();
    if (config === null || !getAdfsRoles(config).includes(adfsRole)) {
        throw new Error("Unknown ADFS role, check the settings.");
    }
    const tabId = getId(await browser.tabs.create({ url: "about:blank" }));
    await setPending_(tabId, {
        type: "adfsRole",
        adfsRole,
        expires: Date.now() + PENDING_TTL_MS_,
    });
    await browser.tabs.update(tabId, {
        url: composeMyAppsUrl(config, config.awsAppId),
    });
}
// Signs in to a myapps tile; with "url", remembers the page to open once sign-in lands on its site.
async function openApp_(index) {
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
    await setPending_(tabId, {
        type: "app",
        appUrl: app.url,
        expires: Date.now() + PENDING_TTL_MS_,
    });
    await browser.tabs.update(tabId, { url: signInUrl });
}
async function handleAppLanding_(tabId, url) {
    const pending = await getPending_(tabId);
    if (pending?.type !== "app") {
        return;
    }
    if (URL.parse(url)?.origin !== new URL(pending.appUrl).origin) {
        return;
    }
    await removePending_(tabId);
    await browser.tabs.update(tabId, { url: pending.appUrl });
}
// Without "adfsRole", the role is left to the user. Without "roleName", the ADFS role is the final one: it must be
// in the entry account.
async function getSamlStep_(tabId) {
    const pending = await getPending_(tabId);
    if (pending?.type === "entry") {
        const { adfsRole, roleName, account } = pending.entry;
        if (!adfsRole) {
            return null;
        }
        return { adfsRole, account: roleName ? null : account };
    }
    if (pending?.type === "adfsRole") {
        return { adfsRole: pending.adfsRole };
    }
    return null;
}
function composeSwitchRoleUrl_({ account, displayName, color }, roleName) {
    const params = new URLSearchParams({
        account,
        roleName,
        displayName,
        color: COLORS[color],
    });
    return `https://signin.aws.amazon.com/switchrole?${params}`;
}
// Console loads: open the Switch Role page until it is reached, if the entry switches role, then go to the service or
// preferred region.
async function getConsoleStep_(tabId, tabUrl) {
    const pending = await getPending_(tabId);
    if (pending === null || pending.type === "app") {
        return null;
    }
    if (pending.type === "adfsRole") {
        await removePending_(tabId);
        return null;
    }
    const { roleName } = pending.entry;
    if (pending.switched || !roleName) {
        await removePending_(tabId);
        return composeLandingStep_(pending, tabUrl);
    }
    const attempts = (pending.attempts ?? 0) + 1;
    if (attempts > MAX_SWITCH_ATTEMPTS_) {
        await removePending_(tabId);
        return null;
    }
    await setPending_(tabId, { ...pending, attempts });
    return { switchUrl: composeSwitchRoleUrl_(pending.entry, roleName) };
}
function composeLandingStep_(pending, tabUrl) {
    const region = pending.entry.region ?? null;
    if (pending.service) {
        return { url: composeServiceUrl(pending.service, region, tabUrl) };
    }
    if (region === null) {
        return null;
    }
    return { region };
}
async function getSwitchPageStep_(tabId) {
    const pending = await getPending_(tabId);
    if (pending?.type !== "entry" ||
        pending.switched ||
        !pending.entry.roleName) {
        return null;
    }
    if (pending.entry.region || pending.service) {
        await setPending_(tabId, { ...pending, switched: true });
    }
    else {
        await removePending_(tabId);
    }
    return { account: pending.entry.account };
}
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
            return respond_(openEntry_(message.index, message.newTab ?? false, message.service ?? null));
        case "openAdfsRole":
            return respond_(openAdfsRole_(message.adfsRole));
        case "openApp":
            return respond_(openApp_(message.index));
        case "saml":
            return getSamlStep_(getId(getSenderTab_(sender)));
        case "console": {
            const tab = getSenderTab_(sender);
            return getConsoleStep_(getId(tab), tab.url ?? null);
        }
        case "switchPage":
            return getSwitchPageStep_(getId(getSenderTab_(sender)));
    }
}
// Converts the settings saved by older versions.
async function migrateConfig_() {
    const { config } = await browser.storage.local.get("config");
    if (!config) {
        return;
    }
    const migrated = renameDefaultRegion_(splitItAwsUrl_(config));
    if (migrated !== config) {
        await browser.storage.local.set({ config: migrated });
    }
}
// Older settings stored the whole AWS link in "itAwsUrl": split it into "tenantId" and "awsAppId".
function splitItAwsUrl_(config) {
    if (typeof config.itAwsUrl !== "string") {
        return config;
    }
    const { itAwsUrl, ...rest } = config;
    const url = URL.parse(itAwsUrl);
    const tenantId = url?.searchParams.get("tenantId");
    const awsAppId = url?.pathname.split("/").pop();
    if (!isMatching(tenantId, GUID) || !isMatching(awsAppId, GUID)) {
        return config;
    }
    return { tenantId, awsAppId, ...rest };
}
// Older settings named the top-level "region" "defaultRegion". Renamed in place, to keep the order shown on the
// settings page.
function renameDefaultRegion_(config) {
    if (!Object.hasOwn(config, "defaultRegion")) {
        return config;
    }
    return Object.fromEntries(Object.entries(config).map(([key, value]) => [
        key === "defaultRegion" ? "region" : key,
        value,
    ]));
}
browser.runtime.onMessage.addListener(handleMessage_);
browser.tabs.onRemoved.addListener((tabId) => {
    void removePending_(tabId);
});
// Waits for a full page load: the sign-in response has then set the app session cookies.
// "tab.url" is only known on sites the extension may access (AWS and granted app sites).
browser.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
    if (changeInfo.status === "complete" && tab.url) {
        void handleAppLanding_(tabId, tab.url);
    }
});
browser.runtime.onInstalled.addListener(() => {
    void migrateConfig_();
});
