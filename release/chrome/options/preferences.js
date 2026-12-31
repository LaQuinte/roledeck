"use strict";
// Preferences column: the theme, and the shortcut checkboxes, saved as soon as they change.
const themeElement_ = getElement("theme", HTMLSelectElement);
const appsElement_ = getElement("show-apps", HTMLInputElement);
const adfsElement_ = getElement("show-adfs", HTMLInputElement);
const sectionTitlesElement_ = getElement("show-section-titles", HTMLInputElement);
const awsLoginElement_ = getElement("copy-aws-login", HTMLInputElement);
const preferencesNote_ = getElement("preferences-note", HTMLElement);
const preferencesStatus = getElement("preferences-status", HTMLElement);
let savedTheme_ = "system";
// Checkboxes reflecting the editor, disabled while its settings are not valid.
function renderPreferences() {
    let config;
    try {
        config = parseConfig(jsonElement.value);
    }
    catch {
        appsElement_.disabled = true;
        adfsElement_.disabled = true;
        sectionTitlesElement_.disabled = true;
        awsLoginElement_.disabled = true;
        preferencesNote_.textContent =
            "Shortcut controls require valid JSON and settings.";
        return;
    }
    const apps = config.apps ?? [];
    const enabledCount = apps.filter(isEnabled).length;
    appsElement_.disabled = apps.length === 0;
    appsElement_.checked = apps.length > 0 && enabledCount === apps.length;
    appsElement_.indeterminate = enabledCount > 0 && enabledCount < apps.length;
    adfsElement_.disabled = false;
    adfsElement_.checked = config.showAdfsRoles !== false;
    sectionTitlesElement_.disabled = false;
    sectionTitlesElement_.checked = config.showSectionTitles !== false;
    awsLoginElement_.disabled = false;
    awsLoginElement_.checked = config.copyAwsLogin !== false;
    preferencesNote_.textContent =
        "Once the configuration is saved, preferences are saved as soon as you change them.";
}
// "apps" sets "disabled" on every app; the other keys are top-level settings.
function composePreferenceConfig_(config, key, isChecked) {
    if (key !== "apps") {
        return { ...config, [key]: isChecked };
    }
    const apps = (config.apps ?? []).map((app) => ({
        ...app,
        disabled: !isChecked,
    }));
    return { ...config, apps };
}
// Only the preference goes into the saved settings: the other edits of the editor wait for Save.
async function savePreference_(key, isChecked) {
    try {
        await navigator.locks.request(CONFIG_LOCK, async () => {
            const saved = await getConfig();
            if (saved === null) {
                setStatus("Not saved yet: click Save to save the configuration.", "info", preferencesStatus);
                return;
            }
            const config = composePreferenceConfig_(saved, key, isChecked);
            await browser.storage.local.set({ config });
            setStatus(hasUnsavedEdits
                ? "Preference saved. Click Save to keep your other edits."
                : "Preference saved.", "ok", preferencesStatus);
        });
    }
    catch (error) {
        // The editor now holds a change that is not saved.
        setUnsavedEdits(true);
        setStatus(`Could not save preference: ${getErrorMessage(error)}. Click Save to try again.`, "error", preferencesStatus);
    }
}
function changePreference_(key, isChecked) {
    let config;
    try {
        config = parseConfig(jsonElement.value);
    }
    catch (error) {
        setStatus(getErrorMessage(error), "error", preferencesStatus);
        renderEditor();
        return;
    }
    const updated = composePreferenceConfig_(config, key, isChecked);
    jsonElement.value = JSON.stringify(updated, null, 2);
    preferencesStatus.textContent = "";
    renderEditor();
    void savePreference_(key, isChecked);
}
async function loadTheme() {
    try {
        savedTheme_ = await initializeTheme();
        themeElement_.value = savedTheme_;
        themeElement_.disabled = false;
    }
    catch (error) {
        setStatus(`Could not load theme: ${getErrorMessage(error)}`, "error");
    }
}
async function saveTheme_() {
    const theme = themeElement_.value;
    if (!isTheme(theme)) {
        setStatus("Invalid theme.", "error");
        return;
    }
    themeElement_.disabled = true;
    try {
        await browser.storage.local.set({ theme });
        savedTheme_ = theme;
    }
    catch (error) {
        setStatus(`Could not save theme: ${getErrorMessage(error)}`, "error");
        themeElement_.value = savedTheme_;
    }
    finally {
        themeElement_.disabled = false;
    }
}
appsElement_.addEventListener("change", () => changePreference_("apps", appsElement_.checked));
adfsElement_.addEventListener("change", () => changePreference_("showAdfsRoles", adfsElement_.checked));
sectionTitlesElement_.addEventListener("change", () => changePreference_("showSectionTitles", sectionTitlesElement_.checked));
awsLoginElement_.addEventListener("change", () => changePreference_("copyAwsLogin", awsLoginElement_.checked));
themeElement_.addEventListener("change", () => {
    void saveTheme_();
});
browser.storage.onChanged.addListener((changes, area) => {
    if (area === "local" && changes.theme) {
        savedTheme_ = isTheme(changes.theme.newValue)
            ? changes.theme.newValue
            : "system";
        themeElement_.value = savedTheme_;
    }
});
