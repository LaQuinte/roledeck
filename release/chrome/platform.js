"use strict";
// Chrome has no containers: all tabs share their cookies, and AWS multi-session support is what keeps entries
// signed in side by side. Each tab opened for an entry is recorded in session storage.
const platform = {
    suggestsFirefox: true,
    setupNote: "To keep several entries signed in, turn on multi-session in the AWS console: account menu > Turn on multi-session.",
    async findEntryTab(entry, accepts) {
        const entryTabs = await getEntryTabs_();
        const tabs = entryTabs
            .filter(({ name }) => name === entry.displayName)
            .map(({ tab }) => tab);
        return findLastAccessedTab(tabs.filter((tab) => accepts?.(tab) ?? true));
    },
    async createEntryTab(entry) {
        const tab = await browser.tabs.create({ url: "about:blank" });
        const owner = {
            name: entry.displayName,
            account: entry.account,
        };
        await browser.storage.session.set({
            [composeOwnerKey_(getId(tab))]: owner,
        });
        return tab;
    },
    async getOpenEntryNames() {
        const entryTabs = await getEntryTabs_();
        return new Set(entryTabs.map(({ name }) => name));
    },
};
function composeOwnerKey_(tabId) {
    return `entryTab:${tabId}`;
}
// Tabs still signed in as their entry. The console host of a multi-session tab starts with its account ID:
// without it, the tab may now share the session of another entry, so it is not reused.
async function getEntryTabs_() {
    const owners = await browser.storage.session.get(null);
    const tabs = await browser.tabs.query({});
    return tabs.flatMap((tab) => {
        if (tab.id === undefined) {
            return [];
        }
        const owner = owners[composeOwnerKey_(tab.id)];
        const hostname = URL.parse(tab.url ?? "")?.hostname ?? "";
        const account = hostname.match(/^(\d{12})-\w+\./)?.[1];
        if (owner === undefined || account !== owner.account) {
            return [];
        }
        return [{ tab, name: owner.name }];
    });
}
