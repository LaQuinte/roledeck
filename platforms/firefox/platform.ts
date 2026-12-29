// Firefox: each entry lives in its own container, named after its "displayName".
const platform: Platform = {
	async findEntryTab(entry, accepts) {
		const { cookieStoreId } = await getOrCreateContainer_(
			entry.displayName,
			entry.color,
		);
		const tabs = await browser.tabs.query({ cookieStoreId });
		return findLastAccessedTab(tabs.filter((tab) => accepts?.(tab) ?? true));
	},

	// Containers do not exist in private windows: from one, the tab goes to a normal window, opened if needed.
	async createEntryTab(entry) {
		const { cookieStoreId } = await getOrCreateContainer_(
			entry.displayName,
			entry.color,
		);
		const current = await browser.windows.getLastFocused();
		if (!current.incognito) {
			return browser.tabs.create({ url: "about:blank", cookieStoreId });
		}

		const windows = await browser.windows.getAll({ windowTypes: ["normal"] });
		const normal = windows.find((candidate) => !candidate.incognito);
		if (normal === undefined) {
			return createWindowTab_(cookieStoreId);
		}
		const windowId = getId(normal);
		await browser.windows.update(windowId, { focused: true });
		return browser.tabs.create({ windowId, url: "about:blank", cookieStoreId });
	},

	async getOpenEntryNames() {
		const containers = await browser.contextualIdentities.query({});
		if (containers.length === 0) {
			return new Set<string>();
		}
		const tabs = await browser.tabs.query({
			cookieStoreId: containers.map((container) => container.cookieStoreId),
		});
		const usedStoreIds = new Set(tabs.map((tab) => tab.cookieStoreId));
		const used = containers.filter((container) =>
			usedStoreIds.has(container.cookieStoreId),
		);
		return new Set(used.map((container) => container.name));
	},
};

async function getOrCreateContainer_(name: string, color: Color) {
	const [found] = await browser.contextualIdentities.query({ name });
	if (found === undefined) {
		return browser.contextualIdentities.create({
			name,
			color,
			icon: "briefcase",
		});
	}
	if (found.color === color) {
		return found;
	}
	return browser.contextualIdentities.update(found.cookieStoreId, { color });
}

async function createWindowTab_(cookieStoreId: string) {
	const created = await browser.windows.create({
		url: "about:blank",
		cookieStoreId,
	});
	const tab = created.tabs?.[0];
	if (tab === undefined) {
		throw new Error("New window without tab");
	}
	return tab;
}
