// Types shared by the extension scripts. Declarations only: nothing is emitted.
type Color =
	| "blue"
	| "turquoise"
	| "green"
	| "yellow"
	| "orange"
	| "red"
	| "pink"
	| "purple";

type Service =
	| "lambda"
	| "dynamodb"
	| "s3"
	| "secretsmanager"
	| "cognito"
	| "sqs"
	| "cloudformation"
	| "rds"
	| "apigateway"
	| "route53"
	| "cloudfront"
	| "stepfunctions"
	| "ec2"
	| "ssm"
	| "cloudwatch"
	| "iam"
	| "sns"
	| "eventbridge"
	| "ecs"
	| "ecr"
	| "eks"
	| "kms"
	| "vpc";
type Theme = "system" | "light" | "dark";

type App = {
	readonly name: string;
	readonly appId: string;
	readonly url?: string | null;
	readonly color?: Color | null;
	readonly disabled?: boolean | null;
};

// Settings of an entry that it inherits from the top level when it does not set them, as in CSS.
type InheritedSettings = {
	readonly region?: string | null;
	// Sign-in steps, on unless set to false.
	readonly switchRole?: boolean | null;
	readonly selectAdfsRole?: boolean | null;
};

type Entry = InheritedSettings & {
	readonly group?: string | null;
	readonly displayName: string;
	readonly account: string;
	// Required while "switchRole" is on.
	readonly roleName?: string | null;
	readonly color: Color;
	// Required while "selectAdfsRole" is on.
	readonly adfsRole?: string | null;
	readonly disabled?: boolean | null;
};

type Config = InheritedSettings & {
	readonly tenantId: string;
	readonly awsAppId: string;
	readonly showAdfsRoles?: boolean | null;
	readonly showSectionTitles?: boolean | null;
	// Copy "aws login" when an ADFS role button is clicked, on unless set to false.
	readonly copyAwsLogin?: boolean | null;
	// Shortcuts of every entry, in display order.
	readonly services?: readonly Service[] | null;
	readonly apps?: readonly App[] | null;
	readonly entries: readonly Entry[];
};

// What a tab opened by the extension is still waiting for, until "expires" (milliseconds since the epoch).
type EntryPending = {
	readonly type: "entry";
	readonly expires: number;
	// The entry returned by "getComputedEntry".
	readonly entry: Entry;
	readonly service?: Service | null;
	// Set on the Switch Role page when a service or a region is still to open.
	readonly switched?: boolean | null;
	readonly attempts?: number | null;
};

type AdfsRolePending = {
	readonly type: "adfsRole";
	readonly expires: number;
	readonly adfsRole: string;
};

type AppPending = {
	readonly type: "app";
	readonly expires: number;
	readonly appUrl: string;
};

type Pending = EntryPending | AdfsRolePending | AppPending;

// Messages sent to the background by the popup and the content scripts.
type Message =
	| {
			readonly type: "open";
			readonly index: number;
			readonly newTab?: boolean | null;
			readonly service?: Service | null;
	  }
	| { readonly type: "openAdfsRole"; readonly adfsRole: string }
	| { readonly type: "openApp"; readonly index: number }
	| { readonly type: "saml" | "console" | "switchPage" };

// Responses of the background: "open*" messages, then one per content script message.
type OpenResult = { readonly error: string | null };

// "account" restricts the ADFS role to that account, when it is the final role.
type SamlStep = {
	readonly adfsRole: string;
	readonly account?: string | null;
} | null;

type ConsoleStep =
	| { readonly switchUrl: string }
	| { readonly url: string }
	| { readonly region: string }
	| null;

type SwitchPageStep = { readonly account: string } | null;

// Browser-specific part, implemented by "platforms/<browser>/platform.ts".
type Platform = {
	// Most recently used tab of the entry accepted by "accepts", if any.
	findEntryTab(
		entry: Entry,
		accepts?: ((tab: browser.tabs.Tab) => boolean) | null,
	): Promise<browser.tabs.Tab | null>;
	createEntryTab(entry: Entry): Promise<browser.tabs.Tab>;
	// Names of the entries with at least one open tab.
	getOpenEntryNames(): Promise<Set<string>>;
	// Setup step the user must do in this browser, shown on the settings page.
	readonly setupNote?: string | null;
	// Set outside Firefox: the settings page then links to its download.
	readonly suggestsFirefox?: boolean | null;
};
