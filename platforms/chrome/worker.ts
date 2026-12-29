// Chrome runs the background as one service worker script: it loads the files of the Firefox background.
declare function importScripts(...urls: string[]): void;

importScripts("common.js", "platform.js", "background.js");
