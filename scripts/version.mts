// Version numbers of the releases.

// Accepted by both Firefox and Chrome: 1 to 4 integers from 0 to 65535, without leading zeros.
const VERSION_ = /^(0|[1-9]\d{0,4})(\.(0|[1-9]\d{0,4})){0,3}$/;
const MAX_VERSION_PART_ = 65_535;
const MAX_VERSION_PARTS_ = 4;

export class InvalidVersionError extends Error {
	readonly version: string;

	constructor(version: string) {
		super(
			`"${version}" is not a valid version: use major, minor, patch, or 1 to 4 numbers from 0 to 65535 separated by dots, e.g. 1.2.3.`,
		);
		this.name = "InvalidVersionError";
		this.version = version;
	}
}

export class VersionNotGreaterError extends Error {
	readonly version: string;
	readonly currentVersion: string;

	constructor(version: string, currentVersion: string) {
		super(
			`${version} is not greater than the current version ${currentVersion}.`,
		);
		this.name = "VersionNotGreaterError";
		this.version = version;
		this.currentVersion = currentVersion;
	}
}

function getVersionParts_(version: string) {
	return version.split(".").map(Number);
}

function compareVersions_(first: string, second: string) {
	const firstParts = getVersionParts_(first);
	const secondParts = getVersionParts_(second);
	for (let i = 0; i < MAX_VERSION_PARTS_; i++) {
		const difference = (firstParts[i] ?? 0) - (secondParts[i] ?? 0);
		if (difference !== 0) {
			return difference;
		}
	}
	return 0;
}

function getBumpedVersion_(current: string, level: string) {
	const [major = 0, minor = 0, patch = 0] = getVersionParts_(current);
	switch (level) {
		case "major":
			return `${major + 1}.0.0`;
		case "minor":
			return `${major}.${minor + 1}.0`;
		case "patch":
			return `${major}.${minor}.${patch + 1}`;
		default:
			return null;
	}
}

/**
 * Version following `current`.
 *
 * @param request - `major`, `minor`, `patch`, or an explicit version.
 * @throws {InvalidVersionError} When the version is refused by Firefox or
 *   Chrome.
 * @throws {VersionNotGreaterError} When the version is not greater than
 *   `current`.
 */
export function getNextVersion(current: string, request: string) {
	const next = getBumpedVersion_(current, request) ?? request;
	const isTooLarge = getVersionParts_(next).some(
		(part) => part > MAX_VERSION_PART_,
	);
	if (!VERSION_.test(next) || isTooLarge) {
		throw new InvalidVersionError(next);
	}
	if (compareVersions_(next, current) <= 0) {
		throw new VersionNotGreaterError(next, current);
	}
	return next;
}
