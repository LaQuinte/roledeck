// Sign-in state: one "Pending" per tab opened by the extension, in session storage.

function composePendingKey_(tabId: number) {
	return `tab:${tabId}`;
}

// Null once expired, which also removes it.
async function getPending(tabId: number) {
	const key = composePendingKey_(tabId);
	const { [key]: pending }: Partial<Record<string, Pending>> =
		await browser.storage.session.get(key);
	if (pending !== undefined && pending.expires >= Date.now()) {
		return pending;
	}
	await browser.storage.session.remove(key);
	return null;
}

async function setPending(tabId: number, pending: Pending) {
	await browser.storage.session.set({ [composePendingKey_(tabId)]: pending });
}

async function removePending(tabId: number) {
	await browser.storage.session.remove(composePendingKey_(tabId));
}
