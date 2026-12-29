// Releases a new version: checks the repository, lints and tests, bumps the manifest version, commits it with the
// compiled Chrome extension and tags it, then builds the packages and the sources archive from the tagged commit.
// Usage: pnpm release <version | major | minor | patch>
import { execFileSync } from "node:child_process";
import {
	cpSync,
	existsSync,
	readFileSync,
	rmSync,
	writeFileSync,
} from "node:fs";
import { fileURLToPath } from "node:url";

// Committed, so that Chrome can load the extension from a clone, without building it.
const CHROME_RELEASE_ = "release/chrome";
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

function resolvePath_(relativePath: string) {
	return fileURLToPath(new URL(`../${relativePath}`, import.meta.url));
}

function runGit_(...args: string[]) {
	return execFileSync("git", args, {
		cwd: resolvePath_(""),
		encoding: "utf8",
	}).trim();
}

// The pnpm running this script: a native binary, or a JavaScript file with older pnpm versions.
function runPnpm_(script: string) {
	const executable = process.env.npm_execpath ?? "pnpm";
	const options = { cwd: resolvePath_(""), stdio: "inherit" } as const;
	if (/\.[cm]?js$/.test(executable)) {
		execFileSync(process.execPath, [executable, script], options);
		return;
	}
	execFileSync(executable, [script], options);
}

// Cleared first, so that a removed file does not stay in the committed extension.
function copyChromeRelease_() {
	runPnpm_("assemble");
	const destination = resolvePath_(CHROME_RELEASE_);
	rmSync(destination, { recursive: true, force: true });
	cpSync(resolvePath_("build/chrome"), destination, { recursive: true });
}

function release_(request: string | null) {
	if (!request) {
		throw new Error("Usage: pnpm release <version | major | minor | patch>");
	}
	const manifestPath = resolvePath_("extension/manifest.json");
	const manifest = readFileSync(manifestPath, "utf8");
	const version = getNextVersion(JSON.parse(manifest).version, request);

	// Untracked files count too: the build would include them although the tag does not.
	if (runGit_("status", "--porcelain", "--untracked-files=normal")) {
		throw new Error(
			"Commit or stash your changes first: the packages must match the tagged commit.",
		);
	}
	if (runGit_("tag", "--list", version)) {
		throw new Error(`Tag ${version} already exists.`);
	}
	// Names set in package.json; web-ext does not overwrite an existing package.
	const sourcesArchive = `dist/roledeck-${version}-sources.zip`;
	const outputs = [
		`dist/roledeck-firefox-${version}.xpi`,
		`dist/roledeck-chrome-${version}.zip`,
		sourcesArchive,
	];
	const existing = outputs.filter((output) => existsSync(resolvePath_(output)));
	if (existing.length > 0) {
		throw new Error(
			`Delete the packages already built for ${version} first: ${existing.join(", ")}`,
		);
	}

	runPnpm_("lint");
	runPnpm_("test");

	// Replaced in place, to keep the manifest layout.
	writeFileSync(
		manifestPath,
		manifest.replace(/("version"\s*:\s*")[^"]*"/, `$1${version}"`),
	);
	try {
		copyChromeRelease_();
		runGit_("add", "--all", "--", CHROME_RELEASE_);
		runGit_(
			"commit",
			"--quiet",
			"--message",
			`Release ${version}`,
			"--",
			"extension/manifest.json",
			CHROME_RELEASE_,
		);
	} catch (error) {
		// The working tree was clean: only the changes of the release are lost.
		throw new Error(
			"The release commit failed. To undo the changes: git reset --hard && git clean -fd -- release",
			{ cause: error },
		);
	}
	// Annotated, so that "git push --follow-tags" pushes it.
	runGit_("tag", "--annotate", version, "--message", `Release ${version}`);

	try {
		runPnpm_("build");
		runGit_(
			"archive",
			`--output=${sourcesArchive}`,
			version,
			"--",
			".",
			":(exclude)release",
		);
	} catch (error) {
		throw new Error(
			`The build failed after tagging ${version}. To undo the release: git tag -d ${version} && git reset --keep HEAD~1`,
			{ cause: error },
		);
	}

	console.log(
		`\nReleased ${version}:\n${outputs.map((output) => `  ${output}`).join("\n")}`,
	);
	console.log(
		`\nPublish the commit and the tag, with ${CHROME_RELEASE_}: git push --follow-tags`,
	);
	console.log(
		`Sign for Firefox: see "Install permanently without the marketplace" in README.md, with --upload-source-code=${sourcesArchive}`,
	);
}

// The message of the error, preceded by the ones of its causes.
function composeErrorText_(error: unknown): string {
	if (!(error instanceof Error)) {
		return String(error);
	}
	if (error.cause === undefined) {
		return error.message;
	}
	return `${composeErrorText_(error.cause)}\n${error.message}`;
}

if (import.meta.main) {
	try {
		release_(process.argv[2] ?? null);
	} catch (error) {
		console.error(composeErrorText_(error));
		process.exitCode = 1;
	}
}
