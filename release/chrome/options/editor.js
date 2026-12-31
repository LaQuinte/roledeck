"use strict";
// The JSON editor. Its text is the draft of the settings, which every tab changes and only Save writes.
const EXAMPLE_CONFIG = {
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
// Serializes the writes of the settings: a preference is read, changed, then written back.
const CONFIG_LOCK = "config";
const jsonElement = getElement("config", HTMLTextAreaElement);
const highlightElement_ = getElement("highlight", HTMLElement);
const statusElement = getElement("status", HTMLElement);
const saveState_ = getElement("save-state", HTMLElement);
let hasUnsavedEdits = false;
// Strings are matched on one line only, so an unclosed quote while typing stays local.
const JSON_TOKEN_ = /(?<key>"(?:\\.|[^"\\\n])*"(?=\s*:))|(?<string>"(?:\\.|[^"\\\n])*")|(?<literal>\b(?:true|false|null)\b)|(?<number>-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?)/g;
function renderHighlight_() {
    const text = jsonElement.value;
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
    syncScroll();
}
function syncScroll() {
    highlightElement_.scrollTop = jsonElement.scrollTop;
    highlightElement_.scrollLeft = jsonElement.scrollLeft;
}
function setStatus(text, kind, element = statusElement) {
    element.textContent = text;
    element.className = `status ${kind}`;
}
function parseConfig(text) {
    const config = JSON.parse(text);
    validateConfig(config);
    return config;
}
// The JSON object of the editor, or null. Not validated: it may still be being written.
function parseEditorObject() {
    try {
        const value = JSON.parse(jsonElement.value);
        return isObject(value) ? value : null;
    }
    catch {
        return null;
    }
}
// Shows a new text of the editor: its colors, and the preferences it holds.
function renderEditor() {
    renderHighlight_();
    renderPreferences();
}
function setUnsavedEdits(hasEdits) {
    hasUnsavedEdits = hasEdits;
    const state = hasEdits ? "Unsaved changes" : "Saved.";
    // Rewritten on change only: screen readers would announce it on each keystroke.
    if (saveState_.textContent !== state) {
        saveState_.textContent = state;
        saveState_.className = hasEdits ? "" : "saved";
    }
}
// Puts a configuration in the editor: only Save writes it.
function setDraft(config) {
    jsonElement.value = JSON.stringify(config, null, 2);
    jsonElement.scrollTop = 0;
    setUnsavedEdits(true);
    preferencesStatus.textContent = "";
    renderEditor();
}
jsonElement.addEventListener("input", () => {
    setUnsavedEdits(true);
    preferencesStatus.textContent = "";
    renderEditor();
    syncLink();
});
jsonElement.addEventListener("scroll", syncScroll);
window.addEventListener("beforeunload", (event) => {
    if (hasUnsavedEdits) {
        event.preventDefault();
    }
});
