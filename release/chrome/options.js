"use strict";
const EXAMPLE_ = {
    tenantId: "<TENANT_ID>",
    awsAppId: "<AWS_APP_ID>",
    region: "eu-west-3",
    apps: [{ name: "Datadog", appId: "<DATADOG_APP_ID>", color: "purple" }],
    entries: [
        {
            group: "Dev",
            displayName: "my-app-dev",
            account: "123456789012",
            roleName: "my-app-role",
            color: "green",
            adfsRole: "ADFS-MY_TEAM_DEV",
        },
    ],
};
const textarea_ = getElement("config", HTMLTextAreaElement);
const highlightElement_ = getElement("highlight", HTMLElement);
const statusElement_ = getElement("status", HTMLElement);
const themeElement_ = getElement("theme", HTMLSelectElement);
const appsElement_ = getElement("show-apps", HTMLInputElement);
const adfsElement_ = getElement("show-adfs", HTMLInputElement);
const sectionTitlesElement_ = getElement("show-section-titles", HTMLInputElement);
const awsLoginElement_ = getElement("copy-aws-login", HTMLInputElement);
const preferencesNote_ = getElement("preferences-note", HTMLElement);
let savedTheme_ = "system";
// Strings are matched on one line only, so an unclosed quote while typing stays local.
const JSON_TOKEN_ = /(?<key>"(?:\\.|[^"\\\n])*"(?=\s*:))|(?<string>"(?:\\.|[^"\\\n])*")|(?<literal>\b(?:true|false|null)\b)|(?<number>-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?)/g;
function renderHighlight_() {
    const text = textarea_.value;
    const fragment = document.createDocumentFragment();
    let lastIndex = 0;
    for (const match of text.matchAll(JSON_TOKEN_)) {
        const groups = match.groups ?? {};
        // The token kind is the name of the group that matched.
        const kind = Object.keys(groups).find((name) => groups[name] !== undefined);
        const span = document.createElement("span");
        span.className = `json-${kind}`;
        span.textContent = match[0];
        fragment.append(text.slice(lastIndex, match.index), span);
        lastIndex = match.index + match[0].length;
    }
    // The trailing newline keeps an empty last line visible, as in the textarea.
    fragment.append(`${text.slice(lastIndex)}\n`);
    highlightElement_.replaceChildren(fragment);
    syncScroll_();
}
function syncScroll_() {
    highlightElement_.scrollTop = textarea_.scrollTop;
    highlightElement_.scrollLeft = textarea_.scrollLeft;
}
function createColorChip_(name, hex) {
    const chip = document.createElement("span");
    chip.className = "chip";
    chip.style.setProperty("--chip", `#${hex}`);
    chip.textContent = name;
    return chip;
}
function setStatus_(text, kind) {
    statusElement_.textContent = text;
    statusElement_.className = kind;
}
async function loadConfig_() {
    try {
        const config = await getConfig();
        textarea_.value = JSON.stringify(config ?? EXAMPLE_, null, 2);
        renderEditor_();
    }
    catch (error) {
        setStatus_(getErrorMessage(error), "error");
    }
}
function parseConfig_(text) {
    const config = JSON.parse(text);
    validateConfig(config);
    return config;
}
function renderEditor_() {
    renderHighlight_();
    let config;
    try {
        config = parseConfig_(textarea_.value);
    }
    catch {
        appsElement_.disabled = true;
        adfsElement_.disabled = true;
        sectionTitlesElement_.disabled = true;
        awsLoginElement_.disabled = true;
        preferencesNote_.textContent =
            "Shortcut controls require valid JSON and settings. Save the configuration to apply them.";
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
        "Shortcut changes update the JSON. Save the configuration to apply them.";
}
// "apps" sets "disabled" on every app; the other keys are top-level settings.
function updateShortcutSettings_(key, isChecked) {
    try {
        const config = parseConfig_(textarea_.value);
        const apps = (config.apps ?? []).map((app) => ({
            ...app,
            disabled: !isChecked,
        }));
        const updated = key === "apps" ? { ...config, apps } : { ...config, [key]: isChecked };
        textarea_.value = JSON.stringify(updated, null, 2);
        statusElement_.textContent = "";
        renderEditor_();
    }
    catch (error) {
        setStatus_(getErrorMessage(error), "error");
        renderEditor_();
    }
}
async function loadTheme_() {
    try {
        savedTheme_ = await initializeTheme();
        themeElement_.value = savedTheme_;
        themeElement_.disabled = false;
    }
    catch (error) {
        setStatus_(`Could not load theme: ${getErrorMessage(error)}`, "error");
    }
}
async function saveTheme_() {
    const theme = themeElement_.value;
    if (!isTheme(theme)) {
        setStatus_("Invalid theme.", "error");
        return;
    }
    themeElement_.disabled = true;
    try {
        await browser.storage.local.set({ theme });
        savedTheme_ = theme;
    }
    catch (error) {
        setStatus_(`Could not save theme: ${getErrorMessage(error)}`, "error");
        themeElement_.value = savedTheme_;
    }
    finally {
        themeElement_.disabled = false;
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
    let config;
    try {
        config = parseConfig_(textarea_.value);
    }
    catch (error) {
        setStatus_(getErrorMessage(error), "error");
        return;
    }
    const granted = requestOrigins_(getAppOrigins_(config));
    try {
        await browser.storage.local.set({ config });
        if (await granted) {
            setStatus_("Saved.", "ok");
        }
        else {
            setStatus_('Saved, but site access was refused: apps with "url" will open on their home page.', "error");
        }
    }
    catch (error) {
        setStatus_(getErrorMessage(error), "error");
    }
}
textarea_.addEventListener("input", () => {
    statusElement_.textContent = "";
    renderEditor_();
});
textarea_.addEventListener("scroll", syncScroll_);
appsElement_.addEventListener("change", () => updateShortcutSettings_("apps", appsElement_.checked));
adfsElement_.addEventListener("change", () => updateShortcutSettings_("showAdfsRoles", adfsElement_.checked));
sectionTitlesElement_.addEventListener("change", () => updateShortcutSettings_("showSectionTitles", sectionTitlesElement_.checked));
awsLoginElement_.addEventListener("change", () => updateShortcutSettings_("copyAwsLogin", awsLoginElement_.checked));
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
getElement("colors", HTMLElement).append(...Object.entries(COLORS).map(([name, hex]) => createColorChip_(name, hex)));
if (platform.setupNote) {
    const note = getElement("setup-note", HTMLElement);
    note.textContent = platform.setupNote;
    note.hidden = false;
}
getElement("save", HTMLElement).addEventListener("click", () => {
    void saveConfig_();
});
void loadConfig_();
void loadTheme_();
