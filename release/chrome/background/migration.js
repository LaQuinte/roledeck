"use strict";
// Converts the settings saved by older versions.
async function migrateConfig() {
    const { config } = await browser.storage.local.get("config");
    if (!config) {
        return;
    }
    const migrated = renameDefaultRegion_(splitItAwsUrl_(config));
    if (migrated !== config) {
        await browser.storage.local.set({ config: migrated });
    }
}
// Older settings stored the whole AWS link in "itAwsUrl": split it into "tenantId" and "awsAppId".
function splitItAwsUrl_(config) {
    if (typeof config.itAwsUrl !== "string") {
        return config;
    }
    const { itAwsUrl, ...rest } = config;
    const ids = parseMyAppsLink(itAwsUrl);
    if (ids === null) {
        return config;
    }
    return { tenantId: ids.tenantId, awsAppId: ids.appId, ...rest };
}
// Older settings named the top-level "region" "defaultRegion". Renamed in place, to keep the order shown on the
// settings page.
function renameDefaultRegion_(config) {
    if (!Object.hasOwn(config, "defaultRegion")) {
        return config;
    }
    return Object.fromEntries(Object.entries(config).map(([key, value]) => [
        key === "defaultRegion" ? "region" : key,
        value,
    ]));
}
