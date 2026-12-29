import assert from "node:assert/strict";
import test from "node:test";

import {
	getNextVersion,
	InvalidVersionError,
	VersionNotGreaterError,
} from "../scripts/release.mts";

test("a release keyword bumps that part of the version and resets the following ones", () => {
	assert.equal(getNextVersion("0.3.1", "patch"), "0.3.2");
	assert.equal(getNextVersion("0.3.1", "minor"), "0.4.0");
	assert.equal(getNextVersion("0.3.1", "major"), "1.0.0");
	assert.equal(getNextVersion("2", "patch"), "2.0.1");
});

test("an explicit version must be accepted by both browsers and greater than the current one", () => {
	assert.equal(getNextVersion("0.3.1", "4.2.5"), "4.2.5");
	assert.equal(getNextVersion("0.3.1", "0.3.1.1"), "0.3.1.1");
	const invalidVersions = [
		"4.2.5-beta",
		"v4.2.5",
		"04.2.5",
		"1.2.3.4.5",
		"65536",
		"constructor",
	];
	for (const invalid of invalidVersions) {
		assert.throws(
			() => getNextVersion("0.3.1", invalid),
			InvalidVersionError,
			invalid,
		);
	}
	for (const older of ["0.3.1", "0.3.1.0", "0.3.0", "0.2.9"]) {
		assert.throws(
			() => getNextVersion("0.3.1", older),
			VersionNotGreaterError,
			older,
		);
	}
});
