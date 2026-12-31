"use strict";
// Entry point of the popup: renders the settings. Loaded last.
const headerElement_ = getElement("header", HTMLElement);
getElement("settings", HTMLButtonElement).addEventListener("click", () => {
    void browser.runtime.openOptionsPage();
    window.close();
});
function createAppLabel_({ app }) {
    const name = createName(app.name);
    return app.color ? [createSwatch(app.color), name] : [name];
}
// Fills a line of buttons, hidden when there is nothing to show.
function fillSection_(id, items, createLabel, handleClick, showTitles, getTooltip) {
    getElement(`${id}-section`, HTMLElement).hidden = items.length === 0;
    getElement(`${id}-title`, HTMLElement).hidden =
        items.length === 0 || !showTitles;
    const list = getElement(id, HTMLElement);
    for (const item of items) {
        const button = document.createElement("button");
        button.className = "chip";
        button.title = getTooltip(item);
        button.append(...createLabel(item));
        button.addEventListener("click", () => {
            void handleClick(item);
        });
        const listItem = document.createElement("li");
        listItem.append(button);
        list.append(listItem);
    }
}
// The halo is only a hint: the popup still opens when the open tabs cannot be listed.
async function getOpenEntryNamesOrNone_() {
    try {
        return await platform.getOpenEntryNames();
    }
    catch {
        return new Set();
    }
}
async function renderPopup_() {
    const [config, openNames, keyLabels] = await Promise.all([
        getConfig(),
        getOpenEntryNamesOrNone_(),
        getKeyLabels(),
    ]);
    // Index kept with each app, as for entries, to match config.apps once disabled apps are left out.
    const apps = (config?.apps ?? [])
        .map((app, index) => ({ app, index }))
        .filter(({ app }) => isEnabled(app));
    const hasEntries = config?.entries.some(isEnabled) ?? false;
    filterElement.hidden = !hasEntries;
    awsSection.hidden = !hasEntries;
    if (config === null || (!hasEntries && apps.length === 0)) {
        messageElement.textContent = "No entry configured yet. Open the settings.";
        return;
    }
    if (hasEntries) {
        renderEntries(config, openNames);
        showHints(keyLabels, getServices(config).length);
        // The user may have typed before the entries were loaded.
        applyFilter();
    }
    const showTitles = config.showSectionTitles !== false;
    const copiesLogin = config.copyAwsLogin !== false;
    fillSection_("adfs-roles", config.showAdfsRoles === false ? [] : getAdfsRoles(config), 
    // The title of the line already says "ADFS".
    (role) => [createName(showTitles ? role.replace(/^ADFS-/, "") : role)], (role) => requestAdfsRole(role, copiesLogin), showTitles, (role) => `Signs in with ${role}${copiesLogin ? ' and copies "aws login"' : ""}`);
    fillSection_("apps", apps, createAppLabel_, ({ index }) => requestApp(index), showTitles, ({ app }) => `Opens ${app.name}`);
}
async function loadPopupTheme_() {
    try {
        await initializeTheme();
    }
    catch (error) {
        messageElement.textContent = `Could not load theme: ${getErrorMessage(error)}`;
    }
}
// The header grows with an error: scrolling to a focused button must still stop below it.
new ResizeObserver(() => {
    document.documentElement.style.scrollPaddingTop = `${headerElement_.offsetHeight + 8}px`;
}).observe(headerElement_);
void renderPopup_();
void loadPopupTheme_();
