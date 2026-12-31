"use strict";
// Entry point of the settings page: loads and saves the settings. Loaded last.
async function loadConfig_() {
    try {
        const config = await getConfig();
        jsonElement.value = JSON.stringify(config ?? EXAMPLE_CONFIG, null, 2);
        renderEditor();
        syncLink();
    }
    catch (error) {
        setStatus(getErrorMessage(error), "error");
    }
}
// Sites of the apps with "url": the extension must see their address to open that page after sign-in.
function getAppOrigins_(config) {
    const origins = (config.apps ?? []).flatMap((app) => app.url ? [`${new URL(app.url).origin}/*`] : []);
    return [...new Set(origins)];
}
// Called before any "await": Firefox only shows the permission prompt during the click.
function requestOrigins_(origins) {
    if (origins.length === 0) {
        return Promise.resolve(true);
    }
    return browser.permissions.request({ origins });
}
async function saveConfig_() {
    if (rejectUnreadLink()) {
        setStatus("Not saved: fix or clear the myapps link.", "error");
        return;
    }
    let config;
    try {
        config = parseConfig(jsonElement.value);
    }
    catch (error) {
        setStatus(getErrorMessage(error), "error");
        return;
    }
    const granted = requestOrigins_(getAppOrigins_(config));
    try {
        await navigator.locks.request(CONFIG_LOCK, () => browser.storage.local.set({ config }));
        setUnsavedEdits(false);
        preferencesStatus.textContent = "";
        linkStatus.textContent = "";
        importReport.textContent = "";
        statusElement.textContent = "";
        if (!(await granted)) {
            setStatus('Saved, but site access was refused: apps with "url" will open on their home page.', "error");
        }
    }
    catch (error) {
        setStatus(getErrorMessage(error), "error");
    }
}
function createColorChip_(name, hex) {
    const chip = document.createElement("span");
    chip.className = "chip";
    chip.style.setProperty("--chip", `#${hex}`);
    chip.textContent = name;
    return chip;
}
// Name to write in "services", with the icon the popup shows for it.
function createServiceValue_(name) {
    const icon = document.createElement("span");
    icon.className = `icon icon-${name}`;
    icon.setAttribute("aria-hidden", "true");
    const code = document.createElement("code");
    code.textContent = name;
    const value = document.createElement("span");
    value.className = "service";
    value.append(icon, code);
    return value;
}
getElement("colors", HTMLElement).append(...Object.entries(COLORS).map(([name, hex]) => createColorChip_(name, hex)));
getElement("services", HTMLElement).append(...Object.keys(SERVICES).map(createServiceValue_));
if (platform.setupNote) {
    const note = getElement("setup-note", HTMLElement);
    note.textContent = platform.setupNote;
    note.hidden = false;
}
getElement("firefox-link", HTMLElement).hidden = !platform.suggestsFirefox;
getElement("save", HTMLElement).addEventListener("click", () => {
    void saveConfig_();
});
selectTab("json");
void loadConfig_();
void loadTheme();
