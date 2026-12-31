"use strict";
// The myapps link of the AWS tile: typed on the Setup tab, required by the Import tab.
const linkElement_ = getElement("myapps-link", HTMLInputElement);
const linkStatus = getElement("link-status", HTMLElement);
const linkUnavailable_ = getElement("link-unavailable", HTMLElement);
const linkMissing_ = getElement("link-missing", HTMLElement);
const addLinkButton_ = getElement("add-link", HTMLButtonElement);
function findLinkIds(config) {
    const { tenantId, awsAppId } = config ?? {};
    if (!isMatching(tenantId, GUID) || !isMatching(awsAppId, GUID)) {
        return null;
    }
    return { tenantId, awsAppId };
}
// Shows the IDs of the editor in the Setup and Import tabs.
function syncLink() {
    const draft = parseEditorObject();
    const ids = findLinkIds(draft);
    linkElement_.readOnly = draft === null;
    linkUnavailable_.hidden = draft !== null;
    linkMissing_.hidden = draft === null || ids !== null;
    if (draft === null) {
        return;
    }
    linkElement_.value = ids === null ? "" : composeMyAppsUrl(ids, ids.awsAppId);
    linkElement_.removeAttribute("aria-invalid");
    linkStatus.textContent = "";
}
// For the Import tab, when it needs the link.
function promptForLink() {
    linkMissing_.hidden = false;
    addLinkButton_.focus();
}
function isLinkUnread_() {
    return (linkElement_.value.trim() !== "" && !parseMyAppsLink(linkElement_.value));
}
function showLinkError_() {
    linkElement_.setAttribute("aria-invalid", "true");
    setStatus("This is not a myapps link. Copy the link of the AWS tile and paste it here.", "error", linkStatus);
}
// A link that was not understood would be silently dropped by Save: shows it instead.
function rejectUnreadLink() {
    if (!isLinkUnread_()) {
        return false;
    }
    selectTab("setup");
    showLinkError_();
    linkElement_.focus();
    return true;
}
// Writes the IDs of the link into the editor, as soon as it is one.
function applyLink_() {
    linkElement_.removeAttribute("aria-invalid");
    linkStatus.textContent = "";
    const ids = parseMyAppsLink(linkElement_.value);
    const draft = parseEditorObject();
    if (ids === null || draft === null) {
        return;
    }
    const { tenantId, appId: awsAppId } = ids;
    if (draft.tenantId === tenantId && draft.awsAppId === awsAppId) {
        return;
    }
    // The untouched example of a first use must not be kept.
    const isExample = jsonElement.value === JSON.stringify(EXAMPLE_CONFIG, null, 2);
    setDraft(isExample
        ? { tenantId, awsAppId, entries: [] }
        : { ...draft, tenantId, awsAppId });
    linkMissing_.hidden = true;
    setStatus(isExample
        ? "The example was replaced by your IDs, with no entry yet. Import or add entries, then click Save."
        : "Link added to the configuration. Click Save to keep it.", "info", linkStatus);
}
linkElement_.addEventListener("input", applyLink_);
linkElement_.addEventListener("change", () => {
    if (isLinkUnread_()) {
        showLinkError_();
    }
});
addLinkButton_.addEventListener("click", () => {
    selectTab("setup");
    linkElement_.focus();
});
getElement("show-json", HTMLButtonElement).addEventListener("click", () => {
    selectTab("json");
    jsonElement.focus();
});
