// Code shared by the background, the popup and the settings page.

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
function composeMyAppsUrl(config: Pick<Config, "tenantId">, appId: string) {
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

const REGION = /^[a-z]{2}(-[a-z]+)+-\d+$/;

// Shortcuts an entry row can show; "page" and "hash" surround the region in the console URL.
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
	cognito: { label: "Cognito", page: "cognito/v2/idp/user-pools", hash: "" },
	sqs: { label: "SQS", page: "sqs/v3/home", hash: "#/queues" },
	cloudformation: {
		label: "CloudFormation",
		page: "cloudformation/home",
		hash: "#/stacks",
	},
	rds: { label: "Aurora and RDS", page: "rds/home", hash: "#databases:" },
	apigateway: { label: "API Gateway", page: "apigateway/main/apis", hash: "" },
	route53: { label: "Route 53", page: "route53/v2/hostedzones", hash: "" },
	cloudfront: {
		label: "CloudFront",
		page: "cloudfront/v4/home",
		hash: "#/distributions",
	},
	stepfunctions: {
		label: "Step Functions",
		page: "states/home",
		hash: "#/statemachines",
	},
	ec2: { label: "EC2", page: "ec2/home", hash: "#Instances:" },
	ssm: {
		label: "SSM Parameter Store",
		page: "systems-manager/parameters",
		hash: "",
	},
	cloudwatch: {
		label: "CloudWatch Logs",
		page: "cloudwatch/home",
		hash: "#logsV2:log-groups",
	},
	iam: { label: "IAM", page: "iam/home", hash: "#/roles" },
	sns: { label: "SNS", page: "sns/v3/home", hash: "#/topics" },
	eventbridge: { label: "EventBridge", page: "events/home", hash: "#/rules" },
	ecs: { label: "ECS", page: "ecs/v2/clusters", hash: "" },
	ecr: { label: "ECR", page: "ecr/repositories", hash: "" },
	eks: { label: "EKS", page: "eks/home", hash: "#/clusters" },
	kms: { label: "KMS", page: "kms/home", hash: "#/kms/keys" },
	vpc: { label: "VPC", page: "vpcconsole/home", hash: "#vpcs:" },
};

const DEFAULT_SERVICES_: readonly Service[] = ["s3", "ec2", "lambda"];

// Shortcuts shown on each entry row, in order.
function getServices(config: Pick<Config, "services">) {
	return config.services ?? DEFAULT_SERVICES_;
}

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

function isObject(value: unknown): value is Record<string, unknown> {
	return typeof value === "object" && value !== null && !Array.isArray(value);
}
