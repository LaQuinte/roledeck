// Chrome runs the background as one service worker script: it loads the files of the Firefox background.
declare function importScripts(...urls: string[]): void;

importScripts(
	"common.js",
	"platform.js",
	"background/pending.js",
	"background/actions.js",
	"background/steps.js",
	"background/migration.js",
	"background/main.js",
);
