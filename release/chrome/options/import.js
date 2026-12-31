"use strict";
// Import tab: migration of an AWS Extend Switch Roles configuration, converted by "aesr.ts".
const importText_ = getElement("import-text", HTMLTextAreaElement);
const importFile_ = getElement("import-file", HTMLInputElement);
const importStatus_ = getElement("import-status", HTMLElement);
const importReport = getElement("import-report", HTMLElement);
const importWarnings_ = getElement("import-warnings", HTMLElement);
async function readImportFile_() {
    const file = importFile_.files?.[0];
    if (file === undefined) {
        return;
    }
    try {
        importText_.value = await file.text();
        setStatus(`Loaded ${file.name}. Click Import into editor.`, "info", importStatus_);
    }
    catch (error) {
        setStatus(`Could not read the file: ${getErrorMessage(error)}. Paste its content instead.`, "error", importStatus_);
    }
    finally {
        // So that choosing the same file again reads it again.
        importFile_.value = "";
    }
}
// Asks before an import overwrites entries edited but not saved.
function confirmImport_(draft, saved) {
    if (!hasUnsavedEdits) {
        return true;
    }
    if (draft === null) {
        return window.confirm("The JSON is not valid. Replace all of it with your saved settings and the imported entries?");
    }
    const isUnchanged = JSON.stringify(draft.entries ?? []) ===
        JSON.stringify(saved?.entries ?? []);
    return (isUnchanged ||
        window.confirm("Replace the entries in the editor? Your unsaved changes to them will be lost."));
}
function showImportWarnings_(warnings) {
    importWarnings_.replaceChildren(...warnings.map((warning) => {
        const item = document.createElement("li");
        item.textContent = warning;
        return item;
    }));
    importWarnings_.hidden = warnings.length === 0;
}
async function importAesrConfig_() {
    importStatus_.textContent = "";
    if (importText_.value.trim() === "") {
        setStatus("Paste the configuration or choose a file first.", "error", importStatus_);
        return;
    }
    try {
        const { entries, warnings } = convertAesrConfig(importText_.value);
        const saved = await getConfig();
        const draft = parseEditorObject();
        // Without unsaved edits, the editor holds the saved settings, or the example, which must not be kept.
        const current = hasUnsavedEdits ? (draft ?? saved) : saved;
        const ids = findLinkIds(current);
        if (ids === null) {
            promptForLink();
            setStatus("Add your myapps link first.", "error", importStatus_);
            return;
        }
        if (!confirmImport_(draft, saved)) {
            return;
        }
        // Shown first: a hidden editor cannot be scrolled back to the top.
        selectTab("json");
        setDraft(composeImportedConfig(current, ids, entries));
        statusElement.textContent = "";
        syncLink();
        showImportWarnings_(warnings);
        setStatus(`Imported ${entries.length} ${entries.length === 1 ? "entry" : "entries"}. Not saved yet: check the JSON, then click Save.`, "ok", importReport);
        importReport.focus();
    }
    catch (error) {
        setStatus(getErrorMessage(error), "error", importStatus_);
    }
}
getElement("panel-import", HTMLFormElement).addEventListener("submit", (event) => {
    event.preventDefault();
    void importAesrConfig_();
});
importFile_.addEventListener("change", () => {
    void readImportFile_();
});
