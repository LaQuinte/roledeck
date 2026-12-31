import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import vm from "node:vm";

const root = path.join(import.meta.dirname, "..");
const settings = JSON.parse(
	fs.readFileSync(
		path.join(import.meta.dirname, "settings.fixture.json"),
		"utf8",
	),
);
const itAwsUrl = `https://launcher.myapps.microsoft.com/api/signin/${settings.awsAppId}?tenantId=${settings.tenantId}`;
// Scripts giving "validateConfig".
const SETTINGS_SCRIPTS = ["common.js", "validation.js"];

// The part of a tab the fake API works with.
type Tab = {
	id: number;
	windowId: number;
	cookieStoreId?: string;
	lastAccessed: number;
	url?: string;
};

type Window = {
	id: number;
	incognito: boolean;
};

// Lets the listeners run until they wait for nothing but each other.
function flush() {
	return new Promise(setImmediate);
}

// Scripts of the background and of the popup, in the order the browser loads them.
function getBackgroundScripts(target: "firefox" | "chrome") {
	const read = (file: string) =>
		fs.readFileSync(path.join(root, "build", target, file), "utf8");
	if (target === "firefox") {
		return JSON.parse(read("manifest.json")).background.scripts as string[];
	}
	return [...read("worker.js").matchAll(/"([^"]+\.js)"/g)].map(
		(match) => match[1]!,
	);
}

function getPopupScripts(target: "firefox" | "chrome") {
	const html = fs.readFileSync(
		path.join(root, "build", target, "popup.html"),
		"utf8",
	);
	return [...html.matchAll(/<script src="([^"]+)">/g)].map(
		(match) => match[1]!,
	);
}

// Runs the built extension scripts as the browser does: plain scripts sharing one global scope.
// "background.js" and "popup.js" stand for all the scripts of the background and of the popup.
function load(
	files: string[],
	browser?: object,
	target: "firefox" | "chrome" = "firefox",
	globals: object = {},
) {
	const context = vm.createContext({
		URL,
		URLSearchParams,
		browser,
		...globals,
	});
	let scripts = files;
	if (files.includes("background.js")) {
		scripts = getBackgroundScripts(target);
	} else if (files.includes("popup.js")) {
		// The popup tests give a fake "platform".
		scripts = getPopupScripts(target).filter((file) => file !== "platform.js");
	}
	for (const file of scripts) {
		const source = fs.readFileSync(
			path.join(root, "build", target, file),
			"utf8",
		);
		vm.runInContext(source, context, { filename: file });
	}
	return context;
}

// Minimal WebExtension API for background.js, recording the tab and window calls.
// Arguments are copied: objects created inside the VM fail deepEqual on their prototype.
// The first window is the last focused one.
function fakeBrowser({
	config,
	tabs = [],
	windows = [{ id: 1, incognito: false }],
}: {
	config: any;
	tabs?: Tab[];
	windows?: Window[];
}) {
	const calls: unknown[][] = [];
	const session: Record<string, any> = {};
	let onMessage: (message: object, sender: object) => Promise<any>;
	let onInstalled: (details: object) => void;
	let onUpdated: (tabId: number, changeInfo: object, tab: object) => void;
	const browser = {
		storage: {
			local: {
				get: async () => ({ config }),
				set: async (items: { config: unknown }) => {
					config = items.config;
				},
			},
			session: {
				get: async (key: string | null) =>
					key === null ? { ...session } : { [key]: session[key] },
				set: async (items: object) => {
					Object.assign(session, items);
				},
				remove: async (key: string) => {
					delete session[key];
				},
			},
		},
		contextualIdentities: {
			query: async () => [],
			create: async ({ name }: { name: string }) => ({
				cookieStoreId: `store-${name}`,
			}),
		},
		tabs: {
			query: async ({ cookieStoreId }: { cookieStoreId: string }) =>
				tabs.filter((tab) => tab.cookieStoreId === cookieStoreId),
			create: async (properties: object) => {
				calls.push(["create", { ...properties }]);
				return { id: 99 };
			},
			update: async (id: number, properties: object) => {
				calls.push(["update", id, { ...properties }]);
			},
			onRemoved: { addListener() {} },
			onUpdated: {
				addListener: (listener: typeof onUpdated) => {
					onUpdated = listener;
				},
			},
		},
		windows: {
			getLastFocused: async () => windows[0],
			getAll: async () => windows,
			create: async (properties: object) => {
				calls.push(["createWindow", { ...properties }]);
				return { id: 50, tabs: [{ id: 98 }] };
			},
			update: async (id: number, properties: object) => {
				calls.push(["focusWindow", id, { ...properties }]);
			},
		},
		runtime: {
			onMessage: {
				addListener: (listener: typeof onMessage) => {
					onMessage = listener;
				},
			},
			onInstalled: {
				addListener: (listener: typeof onInstalled) => {
					onInstalled = listener;
				},
			},
		},
	};
	return {
		browser,
		calls,
		session,
		config: () => config,
		// Message of the popup, or of a content script running in the tab "tabId".
		send: (message: object, tabId?: number, url?: string) =>
			onMessage(
				message,
				tabId === undefined ? {} : { tab: { id: tabId, url } },
			),
		install: async () => {
			onInstalled({ reason: "update" });
			await flush();
		},
		// Firefox leaves "tab.url" undefined on sites the extension may not access.
		loaded: async (tabId: number, url?: string) => {
			onUpdated(tabId, { status: "complete" }, { id: tabId, url });
			await flush();
		},
	};
}

test("the settings of the fixture are valid", () => {
	load(SETTINGS_SCRIPTS).validateConfig(structuredClone(settings));
});

test("ADFS shortcut visibility accepts only a boolean", () => {
	const { validateConfig, getAdfsRoles } = load(SETTINGS_SCRIPTS);
	for (const showAdfsRoles of [true, false]) {
		const config = { ...settings, showAdfsRoles };
		validateConfig(config);
		assert.ok(getAdfsRoles(config).length > 0);
	}
	assert.throws(() => validateConfig({ ...settings, showAdfsRoles: "false" }), {
		message: '"showAdfsRoles" must be true or false',
	});
});

test("section title visibility accepts only a boolean", () => {
	const { validateConfig } = load(SETTINGS_SCRIPTS);
	for (const showSectionTitles of [true, false]) {
		validateConfig({ ...settings, showSectionTitles });
	}
	assert.throws(
		() => validateConfig({ ...settings, showSectionTitles: "false" }),
		{ message: '"showSectionTitles" must be true or false' },
	);
});

test("two entries cannot share a displayName", () => {
	const { validateConfig } = load(SETTINGS_SCRIPTS);
	const entry = settings.entries[0];

	assert.throws(
		() => validateConfig({ ...settings, entries: [entry, entry] }),
		{ message: "entries[1].displayName is already used by entries[0]" },
	);
});

test("copyAwsLogin accepts only a boolean", () => {
	const { validateConfig } = load(SETTINGS_SCRIPTS);
	validateConfig({ ...settings, copyAwsLogin: false });

	assert.throws(() => validateConfig({ ...settings, copyAwsLogin: "false" }), {
		message: '"copyAwsLogin" must be true or false',
	});
});

test("services accepts at most five distinct known services", () => {
	const { validateConfig } = load(SETTINGS_SCRIPTS);
	const five = ["ec2", "sqs", "rds", "route53", "cognito"];
	validateConfig({ ...settings, services: five });
	validateConfig({ ...settings, services: [] });

	assert.throws(() => validateConfig({ ...settings, services: "ec2" }), {
		message: '"services" must be an array',
	});
	assert.throws(
		() => validateConfig({ ...settings, services: [...five, "s3"] }),
		{ message: '"services" must list at most 5 services' },
	);
	assert.throws(
		() => validateConfig({ ...settings, services: ["ec2", "ec2"] }),
		{ message: "services[1] is already listed" },
	);
	assert.throws(
		() => validateConfig({ ...settings, services: ["toString"] }),
		/^Error: services\[0\] must be one of lambda, /,
	);
});

// The part of a DOM element popup.js works with.
class FakeElement {
	children: FakeElement[] = [];
	listeners: Record<string, (event: object) => void> = {};
	classList = { add() {}, remove() {}, toggle() {} };
	style = {};
	hidden = false;
	value = "";
	textContent = "";
	className = "";
	title = "";
	selectionStart = 0;
	// Last element the popup gave the focus to.
	static focused: FakeElement | null = null;
	focus() {
		FakeElement.focused?.listeners.blur?.({});
		FakeElement.focused = this;
		this.listeners.focus?.({});
	}
	append(...children: FakeElement[]) {
		this.children.push(...children);
	}
	addEventListener(type: string, listener: (event: object) => void) {
		this.listeners[type] = listener;
	}
	dispatchEvent(event: { type: string }) {
		this.listeners[event.type]?.(event);
	}
	setAttribute() {}
	querySelector() {
		return null;
	}
}

// Runs popup.js on a fake page, recording the messages it sends and the text it copies.
async function loadPopup(config: object) {
	const elements: Record<string, FakeElement> = {};
	const copied: string[] = [];
	const sent: object[] = [];
	const page = new FakeElement();
	FakeElement.focused = null;
	const browser = {
		storage: {
			local: {
				get: async (key: string) =>
					key === "config" ? { config } : { theme: "light" },
			},
			onChanged: { addListener() {} },
		},
		runtime: {
			getPlatformInfo: async () => ({ os: "linux" }),
			sendMessage: async (message: object) => {
				sent.push({ ...message });
				return { error: null };
			},
		},
	};
	load(["common.js", "popup.js"], browser, "firefox", {
		HTMLElement: FakeElement,
		HTMLInputElement: FakeElement,
		HTMLButtonElement: FakeElement,
		MouseEvent: class {
			constructor(type: string, options: object) {
				Object.assign(this, { type, ctrlKey: false, metaKey: false }, options);
			}
		},
		ResizeObserver: class {
			observe() {}
		},
		document: {
			getElementById: (id: string) => (elements[id] ??= new FakeElement()),
			createElement: () => new FakeElement(),
			documentElement: { dataset: {}, style: {} },
			addEventListener: page.addEventListener.bind(page),
		},
		window: {
			matchMedia: () => ({ matches: false, addEventListener() {} }),
			scrollTo() {},
			close() {},
		},
		navigator: {
			clipboard: {
				writeText: async (text: string) => {
					copied.push(text);
				},
			},
		},
		platform: { getOpenEntryNames: async () => new Set() },
	});
	await flush();
	return {
		elements,
		copied,
		sent,
		filter(text: string) {
			elements.filter!.value = text;
			elements.filter!.dispatchEvent({ type: "input" });
		},
		async press(keys: object) {
			page.dispatchEvent({
				type: "keydown",
				ctrlKey: false,
				metaKey: false,
				preventDefault() {},
				...keys,
			} as { type: string });
			await flush();
		},
	};
}

test("an ADFS role button leaves the clipboard untouched when copyAwsLogin is false", async () => {
	for (const copyAwsLogin of [undefined, false]) {
		const popup = await loadPopup({ ...settings, copyAwsLogin });

		popup.elements["adfs-roles"]!.children[0]!.children[0]!.dispatchEvent({
			type: "click",
		});
		await flush();

		assert.deepEqual(popup.copied, copyAwsLogin === false ? [] : ["aws login"]);
		assert.deepEqual(popup.sent, [
			{ type: "openAdfsRole", adfsRole: settings.entries[0].adfsRole },
		]);
	}
});

test("every entry shows the chosen services, opened by the keys in that order", async () => {
	const popup = await loadPopup({ ...settings, services: ["ec2", "sqs"] });

	await popup.press({ key: "™", code: "Digit2", altKey: true });

	for (const row of popup.elements.entries!.children) {
		assert.deepEqual(
			row.children.slice(1).map((button) => button.title.split(" @ ")[0]),
			["EC2", "SQS"],
		);
	}
	assert.deepEqual(popup.sent, [
		{ type: "open", index: 0, newTab: false, service: "sqs" },
	]);
});

test("← and → choose a service of the highlighted entry, once the caret is at the end of the filter", async () => {
	const popup = await loadPopup({ ...settings, services: ["s3", "ec2"] });
	const filter = popup.elements.filter!;
	const hint = () => popup.elements["open-label"]!.textContent;
	filter.value = "app";

	filter.selectionStart = 1;
	await popup.press({ key: "ArrowRight", target: filter });
	assert.equal(FakeElement.focused, null);

	filter.selectionStart = 3;
	await popup.press({ key: "ArrowRight", target: filter });
	await popup.press({ key: "ArrowRight", target: FakeElement.focused });
	assert.equal(hint(), "Open EC2");
	await popup.press({ key: "Enter", target: FakeElement.focused });
	await popup.press({ key: "ArrowLeft", target: FakeElement.focused });
	assert.equal(hint(), "Open S3");
	await popup.press({ key: "ArrowLeft", target: FakeElement.focused });

	assert.equal(FakeElement.focused, filter);
	assert.equal(hint(), "Open");
	assert.deepEqual(popup.sent, [
		{ type: "open", index: 0, newTab: false, service: "ec2" },
	]);
});

test("the popup hides ADFS shortcuts without hiding entries or apps", async () => {
	for (const showAdfsRoles of [undefined, true, false]) {
		for (const showSectionTitles of [undefined, true, false]) {
			const { elements } = await loadPopup({
				...settings,
				entries: [settings.entries[0]],
				apps: [settings.apps[0]],
				showAdfsRoles,
				showSectionTitles,
			});

			assert.equal(elements.entries!.children.length, 1);
			assert.equal(elements.apps!.children.length, 1);
			assert.equal(
				elements["adfs-roles"]!.children.length,
				showAdfsRoles === false ? 0 : 1,
			);
			assert.equal(
				elements["adfs-roles-title"]!.hidden,
				showAdfsRoles === false || showSectionTitles === false,
			);
			assert.equal(elements["apps-title"]!.hidden, showSectionTitles === false);
		}
	}
});

test("the popup keys act on the first entry matching every word of the filter", async () => {
	const [entry] = settings.entries;
	const popup = await loadPopup({
		...settings,
		entries: [
			{ ...entry, displayName: "store-prod", disabled: true },
			{ ...entry, displayName: "store-dev" },
			{ ...entry, displayName: "store", group: "Prod" },
		],
	});

	popup.filter("PROD sto");
	await popup.press({ key: "Enter" });
	await popup.press({ key: "Enter", ctrlKey: true });
	await popup.press({ key: "é", code: "Digit2", altKey: true });
	popup.filter("unknown");
	await popup.press({ key: "Enter" });

	const open = { type: "open", index: 2, newTab: false, service: null };
	assert.deepEqual(popup.sent, [
		open,
		{ ...open, newTab: true },
		{ ...open, service: "ec2" },
	]);
});

test("the filter matches the beginnings of the parts of a name, in order", async () => {
	const [entry] = settings.entries;
	const names = [
		"bidule-dev",
		"machin-dev",
		"bidule-prod",
		"machin-prod",
		"map-dev",
		"payments-ro-dev",
	];
	const popup = await loadPopup({
		...settings,
		entries: names.map((displayName) => ({ ...entry, displayName })),
	});
	const getMatches = (text: string) => {
		popup.filter(text);
		const rows = popup.elements.entries!.children;
		return names.filter((_, index) => !rows[index]!.hidden);
	};

	assert.deepEqual(getMatches("mapr"), ["machin-prod"]);
	assert.deepEqual(getMatches("machinprod"), ["machin-prod"]);
	assert.deepEqual(getMatches("bide"), ["bidule-dev"]);
	assert.deepEqual(getMatches("chin"), ["machin-dev", "machin-prod"]);
	assert.deepEqual(getMatches("ma pr"), ["machin-prod"]);
	assert.deepEqual(getMatches("map"), ["map-dev"]);
	assert.deepEqual(getMatches("prod"), ["bidule-prod", "machin-prod"]);
	assert.deepEqual(getMatches("prma"), []);
	assert.deepEqual(getMatches("mn"), []);
	popup.filter("mapr");
	await popup.press({ key: "Enter" });
	assert.deepEqual(popup.sent, [
		{ type: "open", index: 3, newTab: false, service: null },
	]);
});

test("the theme follows system changes until a fixed theme is selected", async () => {
	let onSystemChange = () => {};
	let onStorageChange: (changes: object, area: string) => void = () => {};
	const system = {
		matches: false,
		addEventListener: (_event: string, listener: () => void) => {
			onSystemChange = listener;
		},
	};
	const document = { documentElement: { dataset: { theme: "" } } };
	const browser = {
		storage: {
			local: { get: async () => ({}) },
			onChanged: {
				addListener: (listener: typeof onStorageChange) => {
					onStorageChange = listener;
				},
			},
		},
	};
	const { initializeTheme } = load(["common.js"], browser, "firefox", {
		document,
		window: { matchMedia: () => system },
	});

	assert.equal(await initializeTheme(), "system");
	assert.equal(document.documentElement.dataset.theme, "light");
	system.matches = true;
	onSystemChange();
	assert.equal(document.documentElement.dataset.theme, "dark");
	onStorageChange({ theme: { newValue: "light" } }, "local");
	assert.equal(document.documentElement.dataset.theme, "light");
	onSystemChange();
	assert.equal(document.documentElement.dataset.theme, "light");
	onStorageChange({ theme: { newValue: "system" } }, "local");
	assert.equal(document.documentElement.dataset.theme, "dark");
});

// The messages are the error shown on the settings page: they are part of the behavior.
test("validateConfig lists every problem at once", () => {
	const { validateConfig } = load(SETTINGS_SCRIPTS);
	const config = {
		...settings,
		itAwsUrl,
		region: "paris",
		apps: [
			{
				name: "Datadog",
				appId: "nope",
				url: "http://app.datadoghq.eu/apm",
				color: "black",
			},
		],
		entries: [
			{
				...settings.entries[0],
				regoin: "eu-west-3",
				disabled: "yes",
				switchRole: "no",
			},
		],
	};
	assert.throws(
		() => validateConfig(config),
		(error: Error) => {
			assert.deepEqual(error.message.split("\n"), [
				'Unknown key "itAwsUrl"',
				'"region" must be an AWS region, e.g. eu-west-3',
				"apps[0].appId must be the app ID of a myapps link",
				"apps[0].url must be an https:// URL",
				"apps[0].color must be one of blue, turquoise, green, yellow, orange, red, pink, purple",
				'entries[0]: unknown key "regoin"',
				"entries[0].disabled must be true or false",
				"entries[0].switchRole must be true or false",
			]);
			return true;
		},
	);
});

test("roleName and adfsRole are only required while their sign-in step is on", () => {
	const { validateConfig } = load(SETTINGS_SCRIPTS);
	const { displayName, account, color } = settings.entries[0];
	const entry = { displayName, account, color };
	const config = { ...settings, switchRole: false, selectAdfsRole: false };
	validateConfig({ ...config, entries: [entry] });

	assert.throws(
		() =>
			validateConfig({
				...config,
				entries: [{ ...entry, switchRole: true, selectAdfsRole: true }],
			}),
		(error: Error) => {
			assert.deepEqual(error.message.split("\n"), [
				"entries[0].roleName is required",
				"entries[0].adfsRole is required",
			]);
			return true;
		},
	);
});

test("ADFS roles come from enabled entries that select one, once each, in order", () => {
	const { getAdfsRoles } = load(["common.js"]);
	const entries = [
		{ adfsRole: "ADFS-DEV" },
		{ adfsRole: "ADFS-OPS", selectAdfsRole: true },
		{ adfsRole: "ADFS-DEV" },
		{ adfsRole: "ADFS-SANDBOX", disabled: true },
		{ adfsRole: "ADFS-MANUAL", selectAdfsRole: false },
	];
	assert.deepEqual([...getAdfsRoles({ entries })], ["ADFS-DEV", "ADFS-OPS"]);
	assert.deepEqual(
		[...getAdfsRoles({ selectAdfsRole: false, entries })],
		["ADFS-OPS"],
	);
});

test("opening an entry without open tab signs in a new container tab", async () => {
	const fake = fakeBrowser({ config: settings });
	const sandbox = settings.entries.findIndex(
		(entry: { displayName: string }) => entry.displayName === "-sandbox-",
	);
	load(["common.js", "background.js"], fake.browser);
	await fake.send({ type: "open", index: sandbox });

	assert.deepEqual(fake.calls, [
		["create", { url: "about:blank", cookieStoreId: "store--sandbox-" }],
		["update", 99, { url: itAwsUrl }],
	]);
	assert.equal(fake.session["tab:99"].entry.region, settings.region);
});

test("the Switch Role link carries the hex of the entry color", async () => {
	const fake = fakeBrowser({
		config: {
			...settings,
			entries: [{ ...settings.entries[0], color: "purple" }],
		},
	});
	load(["common.js", "background.js"], fake.browser);
	await fake.send({ type: "open", index: 0 });
	const { switchUrl } = await fake.send({ type: "console" }, 99);

	assert.equal(new URL(switchUrl).searchParams.get("color"), "AF51F5");
});

test("after an ADFS role sign-in, the console is left as is", async () => {
	const fake = fakeBrowser({ config: settings });
	load(["common.js", "background.js"], fake.browser);
	await fake.send({
		type: "openAdfsRole",
		adfsRole: settings.entries[0].adfsRole,
	});

	assert.equal(await fake.send({ type: "console" }, 99), null);
	assert.deepEqual(fake.session, {});
});

test("an entry inheriting switchRole false signs in with its ADFS role, in its account, and lands on its region", async () => {
	const fake = fakeBrowser({ config: { ...settings, switchRole: false } });
	load(["common.js", "background.js"], fake.browser);
	await fake.send({ type: "open", index: 0 });
	const samlStep = await fake.send({ type: "saml" }, 99);
	const consoleStep = await fake.send({ type: "console" }, 99);

	const { adfsRole, account } = settings.entries[0];
	assert.deepEqual({ ...samlStep }, { adfsRole, account });
	assert.deepEqual({ ...consoleStep }, { region: settings.region });
	assert.deepEqual(fake.session, {});
});

test("an entry setting switchRole overrides the top level", async () => {
	const entry = { ...settings.entries[0], switchRole: true };
	const fake = fakeBrowser({
		config: { ...settings, switchRole: false, entries: [entry] },
	});
	load(["common.js", "background.js"], fake.browser);
	await fake.send({ type: "open", index: 0 });
	const samlStep = await fake.send({ type: "saml" }, 99);
	const { switchUrl } = await fake.send({ type: "console" }, 99);

	assert.deepEqual(
		{ ...samlStep },
		{ adfsRole: entry.adfsRole, account: null },
	);
	assert.equal(new URL(switchUrl).searchParams.get("roleName"), entry.roleName);
});

test("an entry with selectAdfsRole false leaves the SAML page to the user, then switches role", async () => {
	const entry = { ...settings.entries[0], selectAdfsRole: false };
	const fake = fakeBrowser({ config: { ...settings, entries: [entry] } });
	load(["common.js", "background.js"], fake.browser);
	await fake.send({ type: "open", index: 0 });
	const samlStep = await fake.send({ type: "saml" }, 99);
	const { switchUrl } = await fake.send({ type: "console" }, 99);

	assert.equal(samlStep, null);
	assert.equal(new URL(switchUrl).searchParams.get("roleName"), entry.roleName);
});

test("a shortcut on a closed entry lands on the service once the role is switched", async () => {
	const fake = fakeBrowser({ config: settings });
	load(["common.js", "background.js"], fake.browser);
	await fake.send({ type: "open", index: 0, service: "lambda" });
	await fake.send({ type: "console" }, 99);
	await fake.send({ type: "switchPage" }, 99);
	const { url } = await fake.send({ type: "console" }, 99);

	assert.equal(
		url,
		"https://eu-west-3.console.aws.amazon.com/lambda/home?region=eu-west-3#/functions",
	);
});

test("a shortcut on an open entry sends its console tab to the service, keeping the session host", async () => {
	const host = "123456789012-abcd1234.us-east-1.console.aws.amazon.com";
	const tabs = [
		{
			id: 1,
			windowId: 10,
			cookieStoreId: "store-my-app-dev",
			lastAccessed: 100,
			url: `https://${host}/s3/home`,
		},
		{
			id: 2,
			windowId: 20,
			cookieStoreId: "store-my-app-dev",
			lastAccessed: 200,
			url: undefined,
		},
	];
	const fake = fakeBrowser({ config: settings, tabs });
	load(["common.js", "background.js"], fake.browser);
	await fake.send({ type: "open", index: 0, service: "dynamodb" });

	const url =
		"https://123456789012-abcd1234.eu-west-3.console.aws.amazon.com/dynamodbv2/home?region=eu-west-3#dashboard";
	assert.deepEqual(fake.calls, [
		["update", 1, { active: true, url }],
		["focusWindow", 10, { focused: true }],
	]);
});

test("a shortcut signs in a new tab rather than replace a page outside the console", async () => {
	const tabs = [
		{
			id: 1,
			windowId: 10,
			cookieStoreId: "store-my-app-dev",
			lastAccessed: 100,
			url: undefined,
		},
	];
	const fake = fakeBrowser({ config: settings, tabs });
	load(["common.js", "background.js"], fake.browser);
	await fake.send({ type: "open", index: 0, service: "lambda" });

	assert.deepEqual(fake.calls[0], [
		"create",
		{ url: "about:blank", cookieStoreId: "store-my-app-dev" },
	]);
	assert.equal(fake.session["tab:99"].service, "lambda");
});

test("opening an entry shows its most recently used tab instead of signing in again", async () => {
	const tabs = [
		{
			id: 1,
			windowId: 10,
			cookieStoreId: "store-my-app-dev",
			lastAccessed: 100,
		},
		{
			id: 2,
			windowId: 20,
			cookieStoreId: "store-my-app-dev",
			lastAccessed: 200,
		},
		{
			id: 3,
			windowId: 30,
			cookieStoreId: "store-my-app-prod",
			lastAccessed: 300,
		},
	];
	const fake = fakeBrowser({ config: settings, tabs });
	load(["common.js", "background.js"], fake.browser);
	await fake.send({ type: "open", index: 0 });

	assert.deepEqual(fake.calls, [
		["update", 2, { active: true }],
		["focusWindow", 20, { focused: true }],
	]);
});

test("opening an entry in a new tab signs in again even when a tab is open", async () => {
	const tabs = [
		{
			id: 1,
			windowId: 10,
			cookieStoreId: "store-my-app-dev",
			lastAccessed: 100,
		},
	];
	const fake = fakeBrowser({ config: settings, tabs });
	load(["common.js", "background.js"], fake.browser);
	await fake.send({ type: "open", index: 0, newTab: true });

	assert.deepEqual(fake.calls[0], [
		"create",
		{ url: "about:blank", cookieStoreId: "store-my-app-dev" },
	]);
});

test("from a private window, an entry opens in a normal window", async () => {
	const windows = [
		{ id: 1, incognito: true },
		{ id: 2, incognito: false },
	];
	const fake = fakeBrowser({ config: settings, windows });
	load(["common.js", "background.js"], fake.browser);
	await fake.send({ type: "open", index: 0 });

	assert.deepEqual(fake.calls, [
		["focusWindow", 2, { focused: true }],
		[
			"create",
			{ windowId: 2, url: "about:blank", cookieStoreId: "store-my-app-dev" },
		],
		["update", 99, { url: itAwsUrl }],
	]);
});

test("from a private window without normal window, an entry opens a new normal window", async () => {
	const fake = fakeBrowser({
		config: settings,
		windows: [{ id: 1, incognito: true }],
	});
	load(["common.js", "background.js"], fake.browser);
	await fake.send({ type: "open", index: 0 });

	assert.deepEqual(fake.calls, [
		["createWindow", { url: "about:blank", cookieStoreId: "store-my-app-dev" }],
		["update", 98, { url: itAwsUrl }],
	]);
});

test("an unknown entry is reported to the popup", async () => {
	const fake = fakeBrowser({ config: settings });
	load(["common.js", "background.js"], fake.browser);
	const { error } = await fake.send({
		type: "open",
		index: settings.entries.length,
	});

	assert.equal(error, "Unknown entry, check the settings.");
	assert.deepEqual(fake.calls, []);
});

test('settings with "itAwsUrl" are converted on install or update', async () => {
	const { tenantId, awsAppId, ...rest } = settings;
	const fake = fakeBrowser({ config: { itAwsUrl, ...rest } });
	load(["common.js", "background.js"], fake.browser);
	await fake.install();

	assert.equal(fake.config().tenantId, tenantId);
	assert.equal(fake.config().awsAppId, awsAppId);
	load(SETTINGS_SCRIPTS).validateConfig(fake.config());
});

test('an "itAwsUrl" that is not a myapps link is left as is', async () => {
	const config = { itAwsUrl: "https://example.com/aws", entries: [] };
	const fake = fakeBrowser({ config });
	load(["common.js", "background.js"], fake.browser);
	await fake.install();

	assert.equal(fake.config(), config);
});

test('a top-level "defaultRegion" is renamed "region" in place on install or update', async () => {
	const config = Object.fromEntries(
		Object.entries(settings).map(([key, value]) => [
			key === "region" ? "defaultRegion" : key,
			value,
		]),
	);
	const fake = fakeBrowser({ config });
	load(["common.js", "background.js"], fake.browser);
	await fake.install();

	assert.deepEqual(Object.entries(fake.config()), Object.entries(settings));
	load(SETTINGS_SCRIPTS).validateConfig(fake.config());
});

test('an app with "url" opens that page once sign-in lands on its site', async () => {
	const appUrl = "https://app.datadoghq.eu/apm/traces?query=service%3Amy-app";
	const config = {
		...settings,
		apps: [{ name: "Datadog", appId: settings.apps[0].appId, url: appUrl }],
	};
	const fake = fakeBrowser({ config });
	load(["common.js", "background.js"], fake.browser);
	await fake.send({ type: "openApp", index: 0 });
	const signInUrl = `https://launcher.myapps.microsoft.com/api/signin/${settings.apps[0].appId}?tenantId=${settings.tenantId}`;
	assert.deepEqual(fake.calls, [
		["create", { url: "about:blank" }],
		["update", 99, { url: signInUrl }],
	]);

	await fake.loaded(99, undefined);
	await fake.loaded(99, "https://login.microsoftonline.com/saml2");
	assert.equal(fake.calls.length, 2);

	await fake.loaded(99, "https://app.datadoghq.eu/apm/home");
	assert.deepEqual(fake.calls[2], ["update", 99, { url: appUrl }]);
	await fake.loaded(99, appUrl);
	assert.equal(fake.calls.length, 3);
});

test('an app without "url" just opens its myapps sign-in', async () => {
	const fake = fakeBrowser({
		config: {
			...settings,
			apps: [{ name: "Workday", appId: settings.apps[1].appId }],
		},
	});
	load(["common.js", "background.js"], fake.browser);
	await fake.send({ type: "openApp", index: 0 });

	assert.deepEqual(fake.calls, [
		[
			"create",
			{
				url: `https://launcher.myapps.microsoft.com/api/signin/${settings.apps[1].appId}?tenantId=${settings.tenantId}`,
			},
		],
	]);
	assert.deepEqual(fake.session, {});
});

// Chrome tabs of the first entry, one per kind of console host, the trusted one being the oldest.
function consoleTab(id: number, session: string) {
	return {
		id,
		windowId: id * 10,
		lastAccessed: id * 100,
		url: `https://${session}eu-west-3.console.aws.amazon.com/s3/home`,
	};
}

const ownAccount = settings.entries[0].account;
const chromeTabs = [
	consoleTab(1, `${ownAccount}-abcd.`),
	consoleTab(2, ""),
	consoleTab(3, "999999999999-abcd."),
];

function chromeBrowser(tabs: Tab[]) {
	const fake = fakeBrowser({ config: settings, tabs });
	for (const { id } of tabs) {
		fake.session[`entryTab:${id}`] = {
			name: settings.entries[0].displayName,
			account: ownAccount,
		};
	}
	return fake;
}

test("in Chrome, an entry shows its tab only when the console host carries its account", async () => {
	const fake = chromeBrowser(chromeTabs);
	load(["common.js", "background.js"], fake.browser, "chrome");
	await fake.send({ type: "open", index: 0 });

	assert.deepEqual(fake.calls, [
		["update", 1, { active: true }],
		["focusWindow", 10, { focused: true }],
	]);
});

test("in Chrome, a tab that may have lost its session is not reused", async () => {
	const fake = chromeBrowser(chromeTabs.slice(1));
	const context = load(["common.js", "platform.js"], fake.browser, "chrome");
	const openNames = await vm.runInContext(
		"platform.getOpenEntryNames()",
		context,
	);
	assert.deepEqual([...openNames], []);

	load(["common.js", "background.js"], fake.browser, "chrome");
	await fake.send({ type: "open", index: 0 });
	assert.deepEqual(fake.calls, [
		["create", { url: "about:blank" }],
		["update", 99, { url: itAwsUrl }],
	]);
	assert.deepEqual(
		{ ...fake.session["entryTab:99"] },
		{ name: settings.entries[0].displayName, account: ownAccount },
	);
});

test("the region redirect keeps the session prefix of the console host", async () => {
	async function redirect(hostname: string) {
		const assigned: string[] = [];
		const browser = {
			runtime: { sendMessage: async () => ({ region: "eu-west-3" }) },
		};
		const location = {
			hostname,
			assign: (url: string) => assigned.push(url),
		};
		load(["content/console.js"], browser, "chrome", { location });
		await flush();
		return assigned;
	}

	assert.deepEqual(
		await redirect("123456789012-abcd.us-east-1.console.aws.amazon.com"),
		[
			"https://123456789012-abcd.eu-west-3.console.aws.amazon.com/console/home?region=eu-west-3",
		],
	);
	assert.deepEqual(
		await redirect("123456789012-abcd.eu-west-3.console.aws.amazon.com"),
		[],
	);
});

test("with an account, the SAML page selects the ADFS role in that account only", async () => {
	const clicked: string[] = [];
	const radios = ["111111111111", "222222222222"].map((account) => ({
		value: `arn:aws:iam::${account}:role/ADFS-MY_TEAM_DEV`,
		click: () => clicked.push(account),
	}));
	const document = {
		querySelectorAll: () => radios,
		getElementById: () => ({ click() {} }),
	};
	const browser = {
		runtime: {
			sendMessage: async () => ({
				adfsRole: "ADFS-MY_TEAM_DEV",
				account: "222222222222",
			}),
		},
	};
	load(["content/saml.js"], browser, "chrome", { document });
	await flush();

	assert.deepEqual(clicked, ["222222222222"]);
});

// Result of a function of aesr.js, copied out of the VM.
function runAesr(name: string, ...args: unknown[]) {
	const context = load(["common.js", "options/aesr.js"]);
	return JSON.parse(JSON.stringify(context[name](...args)));
}

test("an AWS Extend Switch Roles configuration becomes entries, base accounts giving the ADFS role and group", () => {
	const text = `
; comment
[team-base]
aws_account_id = 000011112222
role_name = ADFS-MY_TEAM_DEV
target_role_name = developer
target_region = eu-west-3

[profile my-app-dev]
role_arn = arn:aws:iam::123456789012:role/path/my-app-role
source_profile = team-base
color = 00aa00

[my-app-test]
aws_account_id = 210987654321
source_profile = team-base
region=eu-west-1 # trailing comment

[sandbox]
aws_account_id = 111122223333
role_name = sandbox-role
`;

	const result = runAesr("convertAesrConfig", text);

	assert.deepEqual(result.entries, [
		{
			group: "team-base",
			displayName: "my-app-dev",
			account: "123456789012",
			roleName: "path/my-app-role",
			color: "green",
			region: "eu-west-3",
			adfsRole: "ADFS-MY_TEAM_DEV",
		},
		{
			group: "team-base",
			displayName: "my-app-test",
			account: "210987654321",
			roleName: "developer",
			color: "blue",
			region: "eu-west-1",
			adfsRole: "ADFS-MY_TEAM_DEV",
		},
		{
			displayName: "sandbox",
			account: "111122223333",
			roleName: "sandbox-role",
			color: "blue",
			selectAdfsRole: false,
		},
	]);
	assert.deepEqual(result.warnings, [
		"sandbox: no ADFS role, you will pick it on the AWS sign-in page.",
	]);
});

test("the AWS Extend Switch Roles import reports what it leaves out", () => {
	const profile = "aws_account_id = 123456789012\nrole_name = my-role";
	const text = `
[app]
${profile}
region = nowhere

[app]
${profile}

[aliased]
aws_account_id = my-alias
role_name = my-role

[no-role]
aws_account_id = 123456789012
`;

	const result = runAesr("convertAesrConfig", text);

	assert.deepEqual(
		result.entries.map((entry: any) => entry.displayName),
		["app", "app (2)"],
	);
	assert.deepEqual(result.warnings, [
		"app: no ADFS role, you will pick it on the AWS sign-in page.",
		'app: unknown region "nowhere" left out.',
		"app: renamed app (2), the name is already used.",
		"app (2): no ADFS role, you will pick it on the AWS sign-in page.",
		"aliased: skipped, no 12-digit AWS account ID.",
		"no-role: skipped, no role name.",
	]);
});

test("a file without AWS Extend Switch Roles profile is refused", () => {
	const { convertAesrConfig } = load(["common.js", "options/aesr.js"]);

	assert.throws(() => convertAesrConfig('{ "entries": [] }'), {
		message:
			"No profile to import. Check that you copied the whole AWS Extend Switch Roles configuration.",
	});
});

test("AWS Extend Switch Roles colors become the entry color of closest hue", () => {
	const colors = {
		ff0000: "red",
		ff9900: "orange",
		ffff00: "yellow",
		"00ff00": "green",
		"00c79a": "turquoise",
		"0000ff": "blue",
		"8000ff": "purple",
		ffaaee: "pink",
		"888888": "blue",
	};
	const text = Object.keys(colors)
		.map(
			(color) =>
				`[${color}]\naws_account_id=123456789012\nrole_name=r\ncolor=${color}`,
		)
		.join("\n");

	const result = runAesr("convertAesrConfig", text);

	assert.deepEqual(
		Object.fromEntries(
			result.entries.map((entry: any) => [entry.displayName, entry.color]),
		),
		colors,
	);
});

test("an import replaces the entries and the sign-in step defaults, and keeps the other settings", () => {
	const current = {
		...settings,
		switchRole: false,
		selectAdfsRole: false,
		showAdfsRoles: false,
	};
	const ids = {
		tenantId: "00000000-0000-4000-8000-000000000009",
		awsAppId: settings.awsAppId,
	};
	const entries = [settings.entries[1]];

	const config = runAesr("composeImportedConfig", current, ids, entries);

	assert.deepEqual(config, {
		...ids,
		region: settings.region,
		showAdfsRoles: false,
		apps: settings.apps,
		entries,
	});
});
