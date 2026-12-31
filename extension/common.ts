// Code shared by the background, the popup and the settings page. Helpers used by this file only end with "_".

// Firefox container colors (same hex as Firefox).
const COLORS: Readonly<Record<Color, string>> = {
	blue: "37ADFF",
	turquoise: "00C79A",
	green: "51CD00",
	yellow: "FFCB00",
	orange: "FF9F00",
	red: "FF613D",
	pink: "FF4BDA",
	purple: "AF51F5",
};

// Settings saved on the settings page, or null before the first save.
async function getConfig(): Promise<Config | null> {
	const { config }: { config?: Config | null } =
		await browser.storage.local.get("config");
	return config ?? null;
}

function isTheme(value: unknown): value is Theme {
	return value === "system" || value === "light" || value === "dark";
}

async function initializeTheme(): Promise<Theme> {
	const stored: { theme?: unknown } = await browser.storage.local.get("theme");
	let theme: Theme = isTheme(stored.theme) ? stored.theme : "system";
	const systemTheme = window.matchMedia("(prefers-color-scheme: dark)");
	function applyTheme() {
		document.documentElement.dataset.theme =
			theme === "system" ? (systemTheme.matches ? "dark" : "light") : theme;
	}
	systemTheme.addEventListener("change", applyTheme);
	browser.storage.onChanged.addListener((changes, area) => {
		if (area === "local" && changes.theme) {
			theme = isTheme(changes.theme.newValue)
				? changes.theme.newValue
				: "system";
			applyTheme();
		}
	});
	applyTheme();
	return theme;
}

// Items with "disabled": true stay in the settings but are not shown in the popup.
function isEnabled(item: { readonly disabled?: boolean | null }) {
	return item.disabled !== true;
}

// The entry with the settings it inherits from the top level, as in CSS; a sign-in step turned off drops its role.
function getComputedEntry(config: InheritedSettings, entry: Entry) {
	const switchRole = entry.switchRole ?? config.switchRole ?? true;
	const selectAdfsRole = entry.selectAdfsRole ?? config.selectAdfsRole ?? true;
	return {
		...entry,
		region: entry.region ?? config.region ?? null,
		switchRole,
		selectAdfsRole,
		roleName: switchRole ? entry.roleName : null,
		adfsRole: selectAdfsRole ? entry.adfsRole : null,
	};
}

// Distinct ADFS roles selected by the enabled entries, in order of first appearance.
function getAdfsRoles(config: InheritedSettings & Pick<Config, "entries">) {
	const roles = config.entries.filter(isEnabled).flatMap((entry) => {
		const { adfsRole } = getComputedEntry(config, entry);
		return adfsRole ? [adfsRole] : [];
	});
	return [...new Set(roles)];
}

const GUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function isMatching(value: unknown, pattern: RegExp): value is string {
	return typeof value === "string" && pattern.test(value);
}

// Same link as "..." > "Copy link" on a myapps tile.
function composeMyAppsUrl(config: Config, appId: string) {
	return `https://launcher.myapps.microsoft.com/api/signin/${appId}?tenantId=${config.tenantId}`;
}

// Tenant ID and app ID of a myapps link, or null when "link" is not one.
function parseMyAppsLink(link: string) {
	const url = URL.parse(link.trim());
	const tenantId = url?.searchParams.get("tenantId");
	const appId = url?.pathname.split("/").pop();
	if (!isMatching(tenantId, GUID) || !isMatching(appId, GUID)) {
		return null;
	}
	return { tenantId, appId };
}

const REGION_ = /^[a-z]{2}(-[a-z]+)+-\d+$/;

// Shortcuts shown on each entry row; "page" and "hash" surround the region in the console URL.
const SERVICES: Readonly<
	Record<Service, { label: string; page: string; hash: string }>
> = {
	lambda: { label: "Lambda", page: "lambda/home", hash: "#/functions" },
	dynamodb: { label: "DynamoDB", page: "dynamodbv2/home", hash: "#dashboard" },
	s3: { label: "S3", page: "s3/buckets", hash: "" },
	secretsmanager: {
		label: "Secrets Manager",
		page: "secretsmanager/listsecrets",
		hash: "",
	},
};

// Object.keys only returns strings: the keys of SERVICES are exactly the Service values.
const SERVICE_NAMES = Object.keys(SERVICES) as Service[];

// With multi-session support, the console host of "tabUrl" starts with a session prefix, which is kept.
function composeServiceUrl(
	service: Service,
	region: string | null,
	tabUrl: string | null | undefined,
) {
	const { page, hash } = SERVICES[service];
	const hostname = URL.parse(tabUrl ?? "")?.hostname ?? "";
	const session = hostname.match(/^\d{12}-\w+\./)?.[0] ?? "";
	const host = `${session}${region ? `${region}.` : ""}console.aws.amazon.com`;
	return `https://${host}/${page}${region ? `?region=${region}` : ""}${hash}`;
}

// Most recently used tab, or null without tab.
function findLastAccessedTab(tabs: readonly browser.tabs.Tab[]) {
	const sorted = tabs.toSorted(
		(first, second) => (second.lastAccessed ?? 0) - (first.lastAccessed ?? 0),
	);
	return sorted[0] ?? null;
}

// Tabs and windows always have an ID, except those of other devices (sessions API).
function getId(item: { readonly id?: number | undefined }) {
	if (item.id === undefined) {
		throw new Error("Tab or window without ID");
	}
	return item.id;
}

// Element of an extension page: a missing one is a bug of the page.
function getElement<T extends HTMLElement>(id: string, type: new () => T) {
	const element = document.getElementById(id);
	if (!(element instanceof type)) {
		throw new Error(`Missing element #${id}`);
	}
	return element;
}

// Errors sent between scripts lose their class: only their message is kept.
function getErrorMessage(error: unknown) {
	if (error instanceof Error) {
		return error.message;
	}
	return String(error);
}

const CONFIG_KEYS_ = [
	"tenantId",
	"awsAppId",
	"region",
	"switchRole",
	"selectAdfsRole",
	"showAdfsRoles",
	"showSectionTitles",
	"copyAwsLogin",
	"apps",
	"entries",
];
const APP_KEYS_ = ["name", "appId", "url", "color", "disabled"];
const ENTRY_KEYS_ = [
	"group",
	"displayName",
	"account",
	"roleName",
	"color",
	"region",
	"adfsRole",
	"switchRole",
	"selectAdfsRole",
	"disabled",
];

// Role used by each sign-in step, required while the step is on.
const STEP_ROLES_ = { switchRole: "roleName", selectAdfsRole: "adfsRole" };

function isObject_(value: unknown): value is Record<string, unknown> {
	return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isFilledString_(value: unknown): value is string {
	return typeof value === "string" && value.trim() !== "";
}

function findUnknownKeys_(object: object, allowedKeys: readonly string[]) {
	return Object.keys(object).filter((key) => !allowedKeys.includes(key));
}

// Checks shared by entries and apps: optional "color" (required for entries) and "disabled".
function validateCommon_(
	item: Record<string, unknown>,
	where: string,
	isColorRequired: boolean,
) {
	const errors: string[] = [];
	const hasColor = isColorRequired || item.color !== undefined;
	const isColorValid =
		typeof item.color === "string" && Object.hasOwn(COLORS, item.color);
	if (hasColor && !isColorValid) {
		errors.push(
			`${where}.color must be one of ${Object.keys(COLORS).join(", ")}`,
		);
	}
	if (item.disabled !== undefined && typeof item.disabled !== "boolean") {
		errors.push(`${where}.disabled must be true or false`);
	}
	return errors;
}

// Settings inherited by the entries, checked the same way at both levels; "describe" names a key in the messages.
function validateInherited_(
	item: Record<string, unknown>,
	describe: (key: string) => string,
) {
	const errors: string[] = [];
	if (item.region !== undefined && !isMatching(item.region, REGION_)) {
		errors.push(`${describe("region")} must be an AWS region, e.g. eu-west-3`);
	}
	for (const step of Object.keys(STEP_ROLES_)) {
		if (item[step] !== undefined && typeof item[step] !== "boolean") {
			errors.push(`${describe(step)} must be true or false`);
		}
	}
	return errors;
}

// "defaults" are the unchecked top-level settings, which tell the sign-in steps an entry inherits.
function validateEntry_(
	entry: unknown,
	where: string,
	defaults: Record<string, unknown>,
) {
	if (!isObject_(entry)) {
		return [`${where} must be an object`];
	}
	const errors = findUnknownKeys_(entry, ENTRY_KEYS_).map(
		(key) => `${where}: unknown key "${key}"`,
	);
	if (!isMatching(entry.account, /^\d{12}$/)) {
		errors.push(`${where}.account must be a 12-digit AWS account ID`);
	}
	if (!isFilledString_(entry.displayName)) {
		errors.push(`${where}.displayName is required`);
	}
	// A role stays allowed while its step is off, so that the step can be turned back on.
	for (const [step, role] of Object.entries(STEP_ROLES_)) {
		const isStepOn = (entry[step] ?? defaults[step]) !== false;
		if (isStepOn && !isFilledString_(entry[role])) {
			errors.push(`${where}.${role} is required`);
		} else if (entry[role] !== undefined && !isFilledString_(entry[role])) {
			errors.push(`${where}.${role} must be a non-empty string`);
		}
	}
	errors.push(...validateCommon_(entry, where, true));
	errors.push(...validateInherited_(entry, (key) => `${where}.${key}`));
	if (entry.group !== undefined && !isFilledString_(entry.group)) {
		errors.push(`${where}.group must be a non-empty string`);
	}
	return errors;
}

function validateApp_(app: unknown, where: string) {
	if (!isObject_(app)) {
		return [`${where} must be an object`];
	}
	const errors = findUnknownKeys_(app, APP_KEYS_).map(
		(key) => `${where}: unknown key "${key}"`,
	);
	if (!isFilledString_(app.name)) {
		errors.push(`${where}.name is required`);
	}
	if (!isMatching(app.appId, GUID)) {
		errors.push(`${where}.appId must be the app ID of a myapps link`);
	}
	const isUrlValid =
		typeof app.url === "string" && URL.parse(app.url)?.protocol === "https:";
	if (app.url !== undefined && !isUrlValid) {
		errors.push(`${where}.url must be an https:// URL`);
	}
	errors.push(...validateCommon_(app, where, false));
	return errors;
}

// The container (Firefox) and the open tabs (Chrome) of an entry are found by its name.
function validateUniqueNames_(entries: unknown) {
	if (!Array.isArray(entries)) {
		return [];
	}
	const items: readonly unknown[] = entries;
	const firstIndexes = new Map<string, number>();
	return items.flatMap((entry, index) => {
		if (!isObject_(entry) || !isFilledString_(entry.displayName)) {
			return [];
		}
		const first = firstIndexes.get(entry.displayName);
		if (first === undefined) {
			firstIndexes.set(entry.displayName, index);
			return [];
		}
		return [
			`entries[${index}].displayName is already used by entries[${first}]`,
		];
	});
}

// Throws one error listing every problem found, one per line.
function validateConfig(config: unknown): asserts config is Config {
	if (!isObject_(config)) {
		throw new Error("Settings must be a JSON object");
	}
	const errors = findUnknownKeys_(config, CONFIG_KEYS_).map(
		(key) => `Unknown key "${key}"`,
	);
	if (!isMatching(config.tenantId, GUID)) {
		errors.push('"tenantId" must be the tenant ID of a myapps link');
	}
	if (!isMatching(config.awsAppId, GUID)) {
		errors.push('"awsAppId" must be the app ID of the AWS myapps link');
	}
	errors.push(...validateInherited_(config, (key) => `"${key}"`));
	for (const key of ["showAdfsRoles", "showSectionTitles", "copyAwsLogin"]) {
		if (config[key] !== undefined && typeof config[key] !== "boolean") {
			errors.push(`"${key}" must be true or false`);
		}
	}
	if (config.apps !== undefined) {
		errors.push(...validateList_(config.apps, "apps", validateApp_));
	}
	errors.push(
		...validateList_(config.entries, "entries", (entry, where) =>
			validateEntry_(entry, where, config),
		),
	);
	errors.push(...validateUniqueNames_(config.entries));
	if (errors.length > 0) {
		throw new Error(errors.join("\n"));
	}
}

function validateList_(
	list: unknown,
	key: string,
	validateItem: (item: unknown, where: string) => string[],
) {
	if (!Array.isArray(list)) {
		return [`"${key}" must be an array`];
	}
	const items: readonly unknown[] = list;
	return items.flatMap((item, index) => validateItem(item, `${key}[${index}]`));
}
