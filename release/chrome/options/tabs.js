"use strict";
// The tabs are views of one draft, the JSON of the editor, saved by the Save button they share.
const TAB_NAMES_ = ["json", "setup", "import"];
const tabs_ = TAB_NAMES_.map((name) => ({
    name,
    tab: getElement(`tab-${name}`, HTMLButtonElement),
    panel: getElement(`panel-${name}`, HTMLElement),
}));
function selectTab(name) {
    for (const { name: other, tab, panel } of tabs_) {
        const isSelected = other === name;
        tab.setAttribute("aria-selected", String(isSelected));
        tab.tabIndex = isSelected ? 0 : -1;
        panel.hidden = !isSelected;
    }
    // The field list documents the JSON.
    getElement("fields-help", HTMLElement).hidden = name !== "json";
    // Hiding the editor may lose the scroll of one of its two layers.
    syncScroll();
}
// Arrows, Home and End move between the tabs.
function handleTabKey_(event, index) {
    const targets = {
        ArrowLeft: index - 1,
        ArrowRight: index + 1,
        Home: 0,
        End: -1,
    };
    const target = targets[event.key];
    const next = target === undefined ? undefined : tabs_.at(target % tabs_.length);
    if (next === undefined) {
        return;
    }
    event.preventDefault();
    selectTab(next.name);
    next.tab.focus();
}
for (const [index, { name, tab }] of tabs_.entries()) {
    tab.addEventListener("click", () => selectTab(name));
    tab.addEventListener("keydown", (event) => handleTabKey_(event, index));
}
