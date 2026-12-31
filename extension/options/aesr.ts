// Converts a configuration of the "AWS Extend Switch Roles" extension (INI, as ~/.aws/config) into settings.

type AesrProfile = {
	readonly name: string;
	readonly params: ReadonlyMap<string, string>;
};

// "warnings" tell the user what the import left out or could not fill in.
type AesrImport = {
	readonly entries: readonly Entry[];
	readonly warnings: readonly string[];
};

const ROLE_ARN_ = /^arn:[\w-]+:iam::(?<account>\d{12}):role\/(?<roleName>.+)$/;

// Settings an import does not take from the current ones.
const REPLACED_KEYS_ = [
	"tenantId",
	"awsAppId",
	"switchRole",
	"selectAdfsRole",
	"entries",
];

// Upper hue (degrees) of each color; hues above the last one are red again.
const HUE_LIMITS_: readonly (readonly [number, Color])[] = [
	[24, "red"],
	[42, "orange"],
	[72, "yellow"],
	[140, "green"],
	[185, "turquoise"],
	[255, "blue"],
	[295, "purple"],
	[344, "pink"],
];

// Comments start anywhere with ";" or "#", as in AWS Extend Switch Roles.
function parseAesrProfiles_(text: string) {
	const profiles: AesrProfile[] = [];
	let params: Map<string, string> | null = null;
	for (const rawLine of text.split(/\r\n|\r|\n/)) {
		const line = rawLine.replace(/[;#].*$/, "").trim();
		const section = line.match(/^\[(.+)\]$/)?.[1];
		if (section !== undefined) {
			params = new Map();
			const name = section.trim().replace(/^profile\s+/i, "");
			profiles.push({ name, params });
			continue;
		}
		const separator = line.indexOf("=");
		const value = line.slice(separator + 1).trim();
		if (params !== null && separator > 0 && value !== "") {
			params.set(line.slice(0, separator).trim(), value);
		}
	}
	return profiles;
}

// "role_arn" stands for both "aws_account_id" and "role_name".
function getAesrTarget_({ params }: AesrProfile) {
	const arn = params.get("role_arn")?.match(ROLE_ARN_)?.groups;
	return {
		account: arn?.account ?? params.get("aws_account_id") ?? null,
		roleName: arn?.roleName ?? params.get("role_name") ?? null,
	};
}

// Closest entry color by hue; grays have none and get the default one.
function findAesrColor_(hex: string | null): Color {
	const channels = hex?.match(/^([\da-f]{2})([\da-f]{2})([\da-f]{2})$/i);
	if (!channels) {
		return "blue";
	}
	const [red = 0, green = 0, blue = 0] = channels
		.slice(1)
		.map((channel) => Number.parseInt(channel, 16));
	const max = Math.max(red, green, blue);
	const delta = max - Math.min(red, green, blue);
	if (delta < 32) {
		return "blue";
	}
	let sector: number;
	if (max === red) {
		sector = (green - blue) / delta;
	} else if (max === green) {
		sector = (blue - red) / delta + 2;
	} else {
		sector = (red - green) / delta + 4;
	}
	const hue = (sector * 60 + 360) % 360;
	return HUE_LIMITS_.find(([limit]) => hue < limit)?.[1] ?? "red";
}

// "name", or "name (2)"… when another entry already has it.
function composeUniqueName_(name: string, usedNames: ReadonlySet<string>) {
	let candidate = name;
	for (let i = 2; usedNames.has(candidate); i++) {
		candidate = `${name} (${i})`;
	}
	return candidate;
}

// The "source_profile" of an entry is its base account: its role is the ADFS role, its name the group.
function composeAesrEntry_(
	profile: AesrProfile,
	base: AesrProfile | null,
	usedNames: ReadonlySet<string>,
) {
	const { name, params } = profile;
	const warnings: string[] = [];
	const target = getAesrTarget_(profile);
	const roleName =
		target.roleName ?? base?.params.get("target_role_name") ?? null;
	if (!isMatching(target.account, /^\d{12}$/)) {
		warnings.push(`${name}: skipped, no 12-digit AWS account ID.`);
		return { entry: null, warnings };
	}
	if (roleName === null) {
		warnings.push(`${name}: skipped, no role name.`);
		return { entry: null, warnings };
	}

	const displayName = composeUniqueName_(name, usedNames);
	if (displayName !== name) {
		warnings.push(`${name}: renamed ${displayName}, the name is already used.`);
	}
	const group = params.get("source_profile") ?? null;
	const adfsRole = base === null ? null : getAesrTarget_(base).roleName;
	if (adfsRole === null) {
		warnings.push(
			`${displayName}: no ADFS role, you will pick it on the AWS sign-in page.`,
		);
	}
	let region =
		params.get("region") ?? base?.params.get("target_region") ?? null;
	if (region !== null && !REGION.test(region)) {
		warnings.push(`${displayName}: unknown region "${region}" left out.`);
		region = null;
	}
	const entry: Entry = {
		...(group === null ? {} : { group }),
		displayName,
		account: target.account,
		roleName,
		color: findAesrColor_(params.get("color") ?? null),
		...(region === null ? {} : { region }),
		...(adfsRole === null ? { selectAdfsRole: false } : { adfsRole }),
	};
	return { entry, warnings };
}

// Base accounts, referenced by "source_profile", only give settings to their profiles.
// Throws when no entry can be imported, with the reasons.
function convertAesrConfig(text: string): AesrImport {
	const profiles = parseAesrProfiles_(text);
	const profilesByName = new Map(
		profiles.map((profile) => [profile.name, profile]),
	);
	const sourceNames = new Set(
		profiles.map((profile) => profile.params.get("source_profile")),
	);
	const entries: Entry[] = [];
	const warnings: string[] = [];
	const usedNames = new Set<string>();
	for (const profile of profiles) {
		const source = profile.params.get("source_profile");
		if (source === undefined && sourceNames.has(profile.name)) {
			continue;
		}
		const base =
			source === undefined ? null : (profilesByName.get(source) ?? null);
		const converted = composeAesrEntry_(profile, base, usedNames);
		warnings.push(...converted.warnings);
		if (converted.entry !== null) {
			entries.push(converted.entry);
			usedNames.add(converted.entry.displayName);
		}
	}
	if (entries.length === 0) {
		throw new Error(
			[
				"No profile to import. Check that you copied the whole AWS Extend Switch Roles configuration.",
				...warnings,
			].join("\n"),
		);
	}
	return { entries, warnings };
}

// Replaces the entries of "current" and keeps its other settings. The top-level sign-in steps are dropped: they
// were meant for the replaced entries.
function composeImportedConfig(
	current: object | null,
	ids: Pick<Config, "tenantId" | "awsAppId">,
	entries: readonly Entry[],
): Config {
	const kept = Object.fromEntries(
		Object.entries(current ?? {}).filter(
			([key]) => !REPLACED_KEYS_.includes(key),
		),
	);
	return { ...ids, ...kept, entries };
}
