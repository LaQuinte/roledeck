import { defineConfig } from "oxlint";

export default defineConfig({
	options: {
		typeAware: true,
		reportUnusedDisableDirectives: "warn",
	},
	plugins: ["eslint", "typescript", "unicorn", "oxc", "import"],
	// Compiled extension, written by "pnpm release".
	ignorePatterns: ["release/**"],
	rules: {
		"typescript/no-duplicate-type-constituents": [
			"warn",
			{ ignoreUnions: true },
		],
		"typescript/no-for-in-array": "off",
		"typescript/unbound-method": "off",
		"unicorn/no-new-array": "off",
		"typescript/switch-exhaustiveness-check": [
			"error",
			{
				allowDefaultCaseForExhaustiveSwitch: true,
				considerDefaultExhaustiveForUnions: true,
				requireDefaultForNonUnion: true,
			},
		],

		"import/no-cycle": ["error", { ignoreTypes: false }],
		"typescript/no-floating-promises": "error",
		"typescript/no-misused-promises": "error",
		"typescript/no-unnecessary-condition": "warn",
		"unicorn/no-useless-undefined": [
			"error",
			{ checkArguments: false, checkArrowFunctionBody: false },
		],
		"eslint/no-shadow": "warn",

		"typescript/no-non-null-assertion": "error",
		"typescript/no-explicit-any": "error",
		"typescript/no-invalid-void-type": "error",
		"typescript/ban-ts-comment": "error",
		"eslint/no-template-curly-in-string": "error",

		// The autofix splits multi-part concatenations across lines in an
		// unreadable way.
		"eslint/prefer-template": "off",
	},
	overrides: [
		{
			// Classic scripts sharing one global scope: a top-level declaration is
			// used by the other scripts of the page.
			files: ["extension/**", "platforms/**"],
			rules: {
				"eslint/no-unused-vars": ["warn", { vars: "local" }],
			},
		},
		{
			files: ["test/**"],
			rules: {
				"typescript/no-explicit-any": "off",
				"typescript/no-non-null-assertion": "off",
				// node:test runs the tests it returns a promise for.
				"typescript/no-floating-promises": [
					"error",
					{
						allowForKnownSafeCalls: [
							{ from: "package", package: "node:test", name: "test" },
						],
					},
				],
			},
		},
	],
});
