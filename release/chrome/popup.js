"use strict";
const headerElement_ = getElement("header", HTMLElement);
const filterElement_ = getElement("filter", HTMLInputElement);
const filterStatus_ = getElement("filter-status", HTMLElement);
const entryList_ = getElement("entries", HTMLElement);
const awsSection_ = getElement("aws-section", HTMLElement);
const hintsElement_ = getElement("hints", HTMLElement);
const messageElement_ = getElement("message", HTMLElement);
// Rows in display order: the groups come after the entries without a group.
let rows_ = [];
// Row the keyboard acts on: the focused one, else the first one matching the filter.
let activeRow_ = null;
// Entries without a group go to the top list; each group gets its own titled list, in order of first appearance.
const groups_ = new Map();
let isOpening_ = false;
getElement("settings", HTMLButtonElement).addEventListener("click", () => {
    void browser.runtime.openOptionsPage();
    window.close();
});
// Shows the error of a request, or closes the popup once the request is done.
function showResult_(result) {
    if (result.error !== null) {
        messageElement_.textContent = result.error;
        return;
    }
    window.close();
}
async function requestEntry_(index, newTab, service) {
    // On macOS, Ctrl+click can fire both "click" and "contextmenu": open only once.
    if (isOpening_) {
        return;
    }
    isOpening_ = true;
    messageElement_.textContent = "";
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
// Click shows the entry tab if already open; Ctrl/Cmd+click or middle click always opens a new one.
function addOpenListeners_(button, open) {
    button.addEventListener("click", (event) => {
        void open(event.ctrlKey || event.metaKey);
    });
    button.addEventListener("auxclick", (event) => {
        if (event.button === 1) {
            void open(true);
        }
    });
    // On macOS, Ctrl+click fires "contextmenu" instead of "click".
    button.addEventListener("contextmenu", (event) => {
        if (!event.ctrlKey) {
            return;
        }
        event.preventDefault();
        void open(true);
    });
}
async function requestAdfsRole_(adfsRole, copiesLogin) {
    messageElement_.textContent = "";
    if (copiesLogin) {
        try {
            await navigator.clipboard.writeText("aws login");
        }
        catch (error) {
            messageElement_.textContent = `Could not copy AWS login command: ${getErrorMessage(error)}`;
            return;
        }
    }
    const result = await browser.runtime.sendMessage({
        type: "openAdfsRole",
        adfsRole,
    });
    showResult_(result);
}
async function requestApp_(index) {
    messageElement_.textContent = "";
    const result = await browser.runtime.sendMessage({
        type: "openApp",
        index,
    });
    showResult_(result);
}
// Icon button opening a service of the entry.
function createShortcutButton_(index, entry, service) {
    const icon = document.createElement("span");
    icon.className = `icon icon-${service}`;
    const button = document.createElement("button");
    button.className = "shortcut";
    button.title = `${SERVICES[service].label} @ ${entry.displayName}`;
    button.setAttribute("aria-label", button.title);
    button.append(icon);
    addOpenListeners_(button, (newTab) => requestEntry_(index, newTab, service));
    return button;
}
function createSwatch_(color) {
    const swatch = document.createElement("span");
    swatch.className = "swatch";
    swatch.style.background = `#${COLORS[color]}`;
    return swatch;
}
function createName_(text) {
    const name = document.createElement("span");
    name.className = "name";
    name.textContent = text;
    return name;
}
// Entry button, followed by its service shortcuts.
function createEntryRow_(config, entry, index, isOpen) {
    const { region, roleName, adfsRole } = getComputedEntry(config, entry);
    // Role the entry is signed in as: the switched one, else the ADFS one, else the one picked by hand.
    const role = roleName ?? adfsRole;
    const swatch = createSwatch_(entry.color);
    const button = document.createElement("button");
    button.className = "entry";
    button.title = `${entry.displayName}\n${role ? `${role} @ ` : ""}${entry.account}${region ? ` (${region})` : ""}`;
    button.append(swatch, createName_(entry.displayName));
    if (isOpen) {
        // Halo of the entry color around the swatch: the entry already has a tab.
        swatch.style.boxShadow = `0 0 0 4px #${COLORS[entry.color]}59`;
        const state = document.createElement("small");
        state.textContent = "open";
        button.append(" ", state);
        button.title +=
            "\nAlready open: click to show it, Ctrl+click for a new tab.";
    }
    addOpenListeners_(button, (newTab) => requestEntry_(index, newTab, null));
    const element = document.createElement("li");
    element.className = "row";
    const shortcuts = SERVICE_NAMES.map((service) => createShortcutButton_(index, entry, service));
    element.append(button, ...shortcuts);
    return {
        element,
        button,
        shortcuts,
        name: entry.displayName,
        searchText: `${entry.displayName} ${entry.group ?? ""}`.toLowerCase(),
    };
}
// Separates the colors of a list, unless they alternate: a line between most rows would only add noise.
function markColorBreaks_(items) {
    const starts = items.filter(({ color }, index) => index > 0 && items[index - 1]?.color !== color);
    const colorCount = new Set(items.map(({ color }) => color)).size;
    if (starts.length !== colorCount - 1 || colorCount === items.length) {
        return;
    }
    for (const { row } of starts) {
        row.element.classList.add("break");
    }
}
function setActiveRow_(row) {
    activeRow_?.element.classList.remove("active");
    activeRow_ = row;
    row?.element.classList.add("active");
}
// Not for a focused row: scrolling when the mouse is pressed would move the row away before the click.
function activateFirstRow_() {
    setActiveRow_(getVisibleRows_()[0] ?? null);
    window.scrollTo(0, 0);
}
function getVisibleRows_() {
    return rows_.filter((row) => !row.element.hidden);
}
// Whether the text chains the beginnings of some parts, in order: "mapr" for "machin" and "prod".
function isChainOfPrefixes_(text, parts) {
    if (text === "") {
        return true;
    }
    const [part, ...nextParts] = parts;
    if (part === undefined) {
        return false;
    }
    for (let length = 1; length <= part.length; length++) {
        if (!text.startsWith(part.slice(0, length))) {
            break;
        }
        if (isChainOfPrefixes_(text.slice(length), nextParts)) {
            return true;
        }
    }
    return isChainOfPrefixes_(text, nextParts);
}
function isWordMatching_(word, searchText) {
    return (searchText.includes(word) ||
        isChainOfPrefixes_(word, searchText.split(/[^\p{L}\p{N}]+/u)));
}
// Entries whose name or group contains every word typed. Prefix chains only count when there is none: "prod" also
// chains "payments-ro-dev", and Enter must not open it instead of a prod entry.
function getMatchingRows_(words) {
    const rows = rows_.filter((row) => words.every((word) => row.searchText.includes(word)));
    if (rows.length > 0) {
        return rows;
    }
    return rows_.filter((row) => words.every((word) => isWordMatching_(word, row.searchText)));
}
function applyFilter_() {
    const words = filterElement_.value.toLowerCase().split(/\s+/).filter(Boolean);
    const matchingRows = new Set(getMatchingRows_(words));
    for (const row of rows_) {
        row.element.hidden = !matchingRows.has(row);
    }
    awsSection_.classList.toggle("filtered", words.length > 0);
    for (const { title, list } of groups_.values()) {
        title.hidden = list.querySelector(".row:not([hidden])") === null;
    }
    activateFirstRow_();
    updateFilterStatus_();
}
// Describes the filter to screen readers, and is only displayed when nothing matches.
function updateFilterStatus_() {
    const count = getVisibleRows_().length;
    filterStatus_.classList.toggle("visually-hidden", activeRow_ !== null);
    if (activeRow_ === null) {
        filterStatus_.textContent = "No entry matches this filter.";
        return;
    }
    filterStatus_.textContent = `${count} ${count === 1 ? "entry" : "entries"}, Enter opens ${activeRow_.name}`;
}
// Moves the focus along the entries, then the ADFS roles and the apps. The first entry is the active one while the
// filter has the focus: going up to it goes back to the filter.
function moveFocus_(step) {
    const visibleRows = getVisibleRows_();
    const buttons = [
        ...visibleRows.map((row) => row.button),
        ...document.querySelectorAll("button.chip"),
    ];
    const current = activeRow_?.button ?? document.activeElement;
    const next = buttons.findIndex((button) => button === current) + step;
    if (next < 0 || (next === 0 && visibleRows.length > 0)) {
        filterElement_.focus();
        return;
    }
    buttons[next]?.focus();
    buttons[next]?.scrollIntoView({ block: "nearest" });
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
        : activeRow_?.button;
    event.preventDefault();
    if (button !== undefined && !event.repeat) {
        clickButton_(button, event.ctrlKey || event.metaKey);
    }
}
// "code" is the physical key: with Alt, or on an AZERTY keyboard, "key" is not the digit.
function handleServiceKey_(event) {
    const digit = event.code.match(/^Digit([1-9])$/)?.[1];
    const shortcut = activeRow_?.shortcuts[Number(digit) - 1];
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
    // Typing goes to the filter from anywhere; Space keeps pressing the focused button.
    const isTyping = event.key.length === 1 && event.key !== " ";
    if (isTyping || event.key === "Backspace") {
        filterElement_.focus();
    }
}
// Outside the filter and the entries, no row is active: Enter presses the focused button.
function handleFocus_(event) {
    const { target } = event;
    if (target === filterElement_) {
        activateFirstRow_();
        return;
    }
    const focused = rows_.find((row) => target instanceof Node && row.element.contains(target));
    setActiveRow_(focused ?? null);
}
async function getKeyLabels_() {
    const { os } = await browser.runtime.getPlatformInfo();
    return os === "mac"
        ? { newTab: "⌘ ↵", servicePrefix: "⌥" }
        : { newTab: "Ctrl ↵", servicePrefix: "Alt+" };
}
function showHints_({ newTab, servicePrefix }) {
    getElement("new-tab-keys", HTMLElement).textContent = newTab;
    getElement("service-keys", HTMLElement).textContent =
        `${servicePrefix}1–${SERVICE_NAMES.length}`;
    hintsElement_.hidden = false;
}
function createAppLabel_({ app }) {
    const name = createName_(app.name);
    return app.color ? [createSwatch_(app.color), name] : [name];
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
function getGroupList_(group) {
    if (!group) {
        return entryList_;
    }
    const existing = groups_.get(group);
    if (existing !== undefined) {
        return existing.list;
    }
    const title = document.createElement("h2");
    title.textContent = group;
    const list = document.createElement("ul");
    awsSection_.append(title, list);
    groups_.set(group, { title, list });
    return list;
}
function renderEntries_(config, openNames) {
    // Disabled entries are skipped after "index" is read, so that it still matches config.entries.
    const items = config.entries.flatMap((entry, index) => {
        if (!isEnabled(entry)) {
            return [];
        }
        const isOpen = openNames.has(entry.displayName);
        const row = createEntryRow_(config, entry, index, isOpen);
        const list = getGroupList_(entry.group);
        list.append(row.element);
        return [{ row, list, color: entry.color }];
    });
    const itemsByList = [
        entryList_,
        ...[...groups_.values()].map(({ list }) => list),
    ].map((list) => items.filter((item) => item.list === list));
    for (const listItems of itemsByList) {
        markColorBreaks_(listItems);
    }
    rows_ = itemsByList.flat().map(({ row }) => row);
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
        getKeyLabels_(),
    ]);
    // Index kept with each app, as for entries, to match config.apps once disabled apps are left out.
    const apps = (config?.apps ?? [])
        .map((app, index) => ({ app, index }))
        .filter(({ app }) => isEnabled(app));
    const hasEntries = config?.entries.some(isEnabled) ?? false;
    filterElement_.hidden = !hasEntries;
    awsSection_.hidden = !hasEntries;
    if (config === null || (!hasEntries && apps.length === 0)) {
        messageElement_.textContent = "No entry configured yet. Open the settings.";
        return;
    }
    if (hasEntries) {
        renderEntries_(config, openNames);
        showHints_(keyLabels);
        // The user may have typed before the entries were loaded.
        applyFilter_();
    }
    const showTitles = config.showSectionTitles !== false;
    const copiesLogin = config.copyAwsLogin !== false;
    fillSection_("adfs-roles", config.showAdfsRoles === false ? [] : getAdfsRoles(config), 
    // The title of the line already says "ADFS".
    (role) => [createName_(showTitles ? role.replace(/^ADFS-/, "") : role)], (role) => requestAdfsRole_(role, copiesLogin), showTitles, (role) => `Signs in with ${role}${copiesLogin ? ' and copies "aws login"' : ""}`);
    fillSection_("apps", apps, createAppLabel_, ({ index }) => requestApp_(index), showTitles, ({ app }) => `Opens ${app.name}`);
}
async function loadPopupTheme_() {
    try {
        await initializeTheme();
    }
    catch (error) {
        messageElement_.textContent = `Could not load theme: ${getErrorMessage(error)}`;
    }
}
filterElement_.addEventListener("input", applyFilter_);
document.addEventListener("keydown", handleKeydown_);
document.addEventListener("focusin", handleFocus_);
// The header grows with an error: scrolling to a focused button must still stop below it.
new ResizeObserver(() => {
    document.documentElement.style.scrollPaddingTop = `${headerElement_.offsetHeight + 8}px`;
}).observe(headerElement_);
void renderPopup_();
void loadPopupTheme_();
