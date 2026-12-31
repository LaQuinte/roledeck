"use strict";
// Filter of the entries, and the active row, the one the keyboard acts on.
const filterElement = getElement("filter", HTMLInputElement);
const filterStatus_ = getElement("filter-status", HTMLElement);
// The focused row, else the first one matching the filter.
let activeRow = null;
function setActiveRow(row) {
    activeRow?.element.classList.remove("active");
    activeRow = row;
    row?.element.classList.add("active");
}
// Not for a focused row: scrolling when the mouse is pressed would move the row away before the click.
function activateFirstRow() {
    setActiveRow(getVisibleRows()[0] ?? null);
    window.scrollTo(0, 0);
}
function getVisibleRows() {
    return rows.filter((row) => !row.element.hidden);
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
    const matching = rows.filter((row) => words.every((word) => row.searchText.includes(word)));
    if (matching.length > 0) {
        return matching;
    }
    return rows.filter((row) => words.every((word) => isWordMatching_(word, row.searchText)));
}
function applyFilter() {
    const words = filterElement.value.toLowerCase().split(/\s+/).filter(Boolean);
    const matchingRows = new Set(getMatchingRows_(words));
    for (const row of rows) {
        row.element.hidden = !matchingRows.has(row);
    }
    awsSection.classList.toggle("filtered", words.length > 0);
    for (const { title, list } of groups.values()) {
        title.hidden = list.querySelector(".row:not([hidden])") === null;
    }
    activateFirstRow();
    updateFilterStatus_();
}
// Describes the filter to screen readers, and is only displayed when nothing matches.
function updateFilterStatus_() {
    const count = getVisibleRows().length;
    filterStatus_.classList.toggle("visually-hidden", activeRow !== null);
    if (activeRow === null) {
        filterStatus_.textContent = "No entry matches this filter.";
        return;
    }
    filterStatus_.textContent = `${count} ${count === 1 ? "entry" : "entries"}, Enter opens ${activeRow.name}`;
}
filterElement.addEventListener("input", applyFilter);
