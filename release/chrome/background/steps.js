"use strict";
// Requests of the content scripts: the next step of the sign-in running in their tab.
const MAX_SWITCH_ATTEMPTS_ = 3;
// Without "adfsRole", the role is left to the user. Without "roleName", the ADFS role is the final one: it must be
// in the entry account.
async function getSamlStep(tabId) {
    const pending = await getPending(tabId);
    if (pending?.type === "entry") {
        const { adfsRole, roleName, account } = pending.entry;
        if (!adfsRole) {
            return null;
        }
        return { adfsRole, account: roleName ? null : account };
    }
    if (pending?.type === "adfsRole") {
        return { adfsRole: pending.adfsRole };
    }
    return null;
}
function composeSwitchRoleUrl_({ account, displayName, color }, roleName) {
    const params = new URLSearchParams({
        account,
        roleName,
        displayName,
        color: COLORS[color],
    });
    return `https://signin.aws.amazon.com/switchrole?${params}`;
}
// Console loads: open the Switch Role page until it is reached, if the entry switches role, then go to the service or
// preferred region.
async function getConsoleStep(tabId, tabUrl) {
    const pending = await getPending(tabId);
    if (pending === null || pending.type === "app") {
        return null;
    }
    if (pending.type === "adfsRole") {
        await removePending(tabId);
        return null;
    }
    const { roleName } = pending.entry;
    if (pending.switched || !roleName) {
        await removePending(tabId);
        return composeLandingStep_(pending, tabUrl);
    }
    const attempts = (pending.attempts ?? 0) + 1;
    if (attempts > MAX_SWITCH_ATTEMPTS_) {
        await removePending(tabId);
        return null;
    }
    await setPending(tabId, { ...pending, attempts });
    return { switchUrl: composeSwitchRoleUrl_(pending.entry, roleName) };
}
function composeLandingStep_(pending, tabUrl) {
    const region = pending.entry.region ?? null;
    if (pending.service) {
        return { url: composeServiceUrl(pending.service, region, tabUrl) };
    }
    if (region === null) {
        return null;
    }
    return { region };
}
async function getSwitchPageStep(tabId) {
    const pending = await getPending(tabId);
    if (pending?.type !== "entry" ||
        pending.switched ||
        !pending.entry.roleName) {
        return null;
    }
    if (pending.entry.region || pending.service) {
        await setPending(tabId, { ...pending, switched: true });
    }
    else {
        await removePending(tabId);
    }
    return { account: pending.entry.account };
}
