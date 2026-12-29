// Builds one loadable extension per browser in "build/": compiles the TypeScript, then merges the common code
// of "extension/" with the browser files of "platforms/".
import { execFileSync } from "node:child_process";
import { cpSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const TARGETS_ = ["firefox", "chrome"];

function resolvePath_(relativePath: string) {
	return fileURLToPath(new URL(`../${relativePath}`, import.meta.url));
}

function readManifest_(directory: string): object {
	return JSON.parse(
		readFileSync(resolvePath_(`${directory}/manifest.json`), "utf8"),
	);
}

// Sources are compiled by tsc; every other file is copied as is.
function isStaticFile_(source: string) {
	return !source.endsWith(".ts") && !source.endsWith("tsconfig.json");
}

// Cleared first, so that a removed or renamed source leaves no compiled file behind.
rmSync(resolvePath_("build/tsc"), { recursive: true, force: true });

for (const target of TARGETS_) {
	const platformDirectory = `platforms/${target}`;
	const outputDirectory = resolvePath_(`build/${target}`);
	execFileSync(
		process.execPath,
		[
			resolvePath_("node_modules/typescript/bin/tsc"),
			"--project",
			resolvePath_(`${platformDirectory}/tsconfig.json`),
		],
		{ stdio: "inherit" },
	);

	rmSync(outputDirectory, { recursive: true, force: true });
	for (const directory of ["extension", platformDirectory]) {
		cpSync(resolvePath_(directory), outputDirectory, {
			recursive: true,
			filter: isStaticFile_,
		});
		cpSync(resolvePath_(`build/tsc/${target}/${directory}`), outputDirectory, {
			recursive: true,
		});
	}
	// Top-level keys only: a key of the platform manifest replaces the common one.
	const manifest = {
		...readManifest_("extension"),
		...readManifest_(platformDirectory),
	};
	writeFileSync(
		`${outputDirectory}/manifest.json`,
		`${JSON.stringify(manifest, null, 2)}\n`,
	);
}
