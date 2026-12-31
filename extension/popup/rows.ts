// Rows of the entries, listed by group.
const entryList_ = getElement("entries", HTMLElement);
const awsSection = getElement("aws-section", HTMLElement);

type EntryRow = {
	readonly element: HTMLElement;
	readonly button: HTMLButtonElement;
	readonly shortcuts: readonly HTMLButtonElement[];
	readonly name: string;
	readonly searchText: string;
};

// Rows in display order: the groups come after the entries without a group.
let rows: readonly EntryRow[] = [];

// Entries without a group go to the top list; each group gets its own titled list, in order of first appearance.
const groups = new Map<
	string,
	{ readonly title: HTMLElement; readonly list: HTMLElement }
>();

// Click shows the entry tab if already open; Ctrl/Cmd+click or middle click always opens a new one.
function addOpenListeners_(
	button: HTMLButtonElement,
	open: (newTab: boolean) => Promise<void>,
) {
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

// Icon button opening a service of the entry.
function createShortcutButton_(index: number, entry: Entry, service: Service) {
	const icon = document.createElement("span");
	icon.className = `icon icon-${service}`;

	const button = document.createElement("button");
	button.className = "shortcut";
	button.title = `${SERVICES[service].label} @ ${entry.displayName}`;
	button.setAttribute("aria-label", button.title);
	button.append(icon);
	button.addEventListener("focus", () => {
		updateOpenHint(SERVICES[service].label);
	});
	button.addEventListener("blur", () => {
		updateOpenHint(null);
	});
	addOpenListeners_(button, (newTab) => requestEntry(index, newTab, service));
	return button;
}

function createSwatch(color: Color) {
	const swatch = document.createElement("span");
	swatch.className = "swatch";
	swatch.style.background = `#${COLORS[color]}`;
	return swatch;
}

function createName(text: string) {
	const name = document.createElement("span");
	name.className = "name";
	name.textContent = text;
	return name;
}

// Entry button, followed by its service shortcuts.
function createEntryRow_(
	config: Config,
	entry: Entry,
	index: number,
	isOpen: boolean,
): EntryRow {
	const { region, roleName, adfsRole } = getComputedEntry(config, entry);
	// Role the entry is signed in as: the switched one, else the ADFS one, else the one picked by hand.
	const role = roleName ?? adfsRole;
	const swatch = createSwatch(entry.color);
	const button = document.createElement("button");
	button.className = "entry";
	button.title = `${entry.displayName}\n${role ? `${role} @ ` : ""}${entry.account}${region ? ` (${region})` : ""}`;
	button.append(swatch, createName(entry.displayName));
	if (isOpen) {
		// Halo of the entry color around the swatch: the entry already has a tab.
		swatch.style.boxShadow = `0 0 0 4px #${COLORS[entry.color]}59`;
		const state = document.createElement("small");
		state.textContent = "open";
		button.append(" ", state);
		button.title +=
			"\nAlready open: click to show it, Ctrl+click for a new tab.";
	}
	addOpenListeners_(button, (newTab) => requestEntry(index, newTab, null));

	const element = document.createElement("li");
	element.className = "row";
	const shortcuts = getServices(config).map((service) =>
		createShortcutButton_(index, entry, service),
	);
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
function markColorBreaks_(
	items: readonly { readonly row: EntryRow; readonly color: Color }[],
) {
	const starts = items.filter(
		({ color }, index) => index > 0 && items[index - 1]?.color !== color,
	);
	const colorCount = new Set(items.map(({ color }) => color)).size;
	if (starts.length !== colorCount - 1 || colorCount === items.length) {
		return;
	}
	for (const { row } of starts) {
		row.element.classList.add("break");
	}
}

function getGroupList_(group: string | null | undefined) {
	if (!group) {
		return entryList_;
	}
	const existing = groups.get(group);
	if (existing !== undefined) {
		return existing.list;
	}
	const title = document.createElement("h2");
	title.textContent = group;
	const list = document.createElement("ul");
	awsSection.append(title, list);
	groups.set(group, { title, list });
	return list;
}

function renderEntries(config: Config, openNames: ReadonlySet<string>) {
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
		...[...groups.values()].map(({ list }) => list),
	].map((list) => items.filter((item) => item.list === list));
	for (const listItems of itemsByList) {
		markColorBreaks_(listItems);
	}
	rows = itemsByList.flat().map(({ row }) => row);
}
