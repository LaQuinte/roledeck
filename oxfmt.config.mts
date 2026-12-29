import { defineConfig } from "oxfmt";

export default defineConfig({
	ignorePatterns: [
		// oxfmt does not respect existing YAML formatting rules yet.
		"**/*.yml",
		"**/*.yaml",
		// Compiled extension, written by "pnpm release".
		"release/**",
	],
	printWidth: 80,
	jsdoc: true,
	proseWrap: "always",
	sortImports: {},
});
