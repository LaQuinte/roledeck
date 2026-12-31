"use strict";
// Rules of the settings, checked on Save. Loaded by the settings page.
const CONFIG_KEYS_ = [
    "tenantId",
    "awsAppId",
    "region",
    "switchRole",
    "selectAdfsRole",
    "showAdfsRoles",
    "showSectionTitles",
    "copyAwsLogin",
    "services",
    "apps",
    "entries",
];
const MAX_SERVICES_ = 5;
const APP_KEYS_ = ["name", "appId", "url", "color", "disabled"];
const ENTRY_KEYS_ = [
    "group",
    "displayName",
    "account",
    "roleName",
    "color",
    "region",
    "adfsRole",
    "switchRole",
    "selectAdfsRole",
    "disabled",
];
// Role used by each sign-in step, required while the step is on.
const STEP_ROLES_ = { switchRole: "roleName", selectAdfsRole: "adfsRole" };
function isFilledString_(value) {
    return typeof value === "string" && value.trim() !== "";
}
function findUnknownKeys_(object, allowedKeys) {
    return Object.keys(object).filter((key) => !allowedKeys.includes(key));
}
// Checks shared by entries and apps: optional "color" (required for entries) and "disabled".
function validateCommon_(item, where, isColorRequired) {
    const errors = [];
    const hasColor = isColorRequired || item.color !== undefined;
    const isColorValid = typeof item.color === "string" && Object.hasOwn(COLORS, item.color);
    if (hasColor && !isColorValid) {
        errors.push(`${where}.color must be one of ${Object.keys(COLORS).join(", ")}`);
    }
    if (item.disabled !== undefined && typeof item.disabled !== "boolean") {
        errors.push(`${where}.disabled must be true or false`);
    }
    return errors;
}
// Settings inherited by the entries, checked the same way at both levels; "describe" names a key in the messages.
function validateInherited_(item, describe) {
    const errors = [];
    if (item.region !== undefined && !isMatching(item.region, REGION)) {
        errors.push(`${describe("region")} must be an AWS region, e.g. eu-west-3`);
    }
    for (const step of Object.keys(STEP_ROLES_)) {
        if (item[step] !== undefined && typeof item[step] !== "boolean") {
            errors.push(`${describe(step)} must be true or false`);
        }
    }
    return errors;
}
// "defaults" are the unchecked top-level settings, which tell the sign-in steps an entry inherits.
function validateEntry_(entry, where, defaults) {
    if (!isObject(entry)) {
        return [`${where} must be an object`];
    }
    const errors = findUnknownKeys_(entry, ENTRY_KEYS_).map((key) => `${where}: unknown key "${key}"`);
    if (!isMatching(entry.account, /^\d{12}$/)) {
        errors.push(`${where}.account must be a 12-digit AWS account ID`);
    }
    if (!isFilledString_(entry.displayName)) {
        errors.push(`${where}.displayName is required`);
    }
    // A role stays allowed while its step is off, so that the step can be turned back on.
    for (const [step, role] of Object.entries(STEP_ROLES_)) {
        const isStepOn = (entry[step] ?? defaults[step]) !== false;
        if (isStepOn && !isFilledString_(entry[role])) {
            errors.push(`${where}.${role} is required`);
        }
        else if (entry[role] !== undefined && !isFilledString_(entry[role])) {
            errors.push(`${where}.${role} must be a non-empty string`);
        }
    }
    errors.push(...validateCommon_(entry, where, true));
    errors.push(...validateInherited_(entry, (key) => `${where}.${key}`));
    if (entry.group !== undefined && !isFilledString_(entry.group)) {
        errors.push(`${where}.group must be a non-empty string`);
    }
    return errors;
}
function validateApp_(app, where) {
    if (!isObject(app)) {
        return [`${where} must be an object`];
    }
    const errors = findUnknownKeys_(app, APP_KEYS_).map((key) => `${where}: unknown key "${key}"`);
    if (!isFilledString_(app.name)) {
        errors.push(`${where}.name is required`);
    }
    if (!isMatching(app.appId, GUID)) {
        errors.push(`${where}.appId must be the app ID of a myapps link`);
    }
    const isUrlValid = typeof app.url === "string" && URL.parse(app.url)?.protocol === "https:";
    if (app.url !== undefined && !isUrlValid) {
        errors.push(`${where}.url must be an https:// URL`);
    }
    errors.push(...validateCommon_(app, where, false));
    return errors;
}
// The container (Firefox) and the open tabs (Chrome) of an entry are found by its name.
function validateUniqueNames_(entries) {
    if (!Array.isArray(entries)) {
        return [];
    }
    const items = entries;
    const firstIndexes = new Map();
    return items.flatMap((entry, index) => {
        if (!isObject(entry) || !isFilledString_(entry.displayName)) {
            return [];
        }
        const first = firstIndexes.get(entry.displayName);
        if (first === undefined) {
            firstIndexes.set(entry.displayName, index);
            return [];
        }
        return [
            `entries[${index}].displayName is already used by entries[${first}]`,
        ];
    });
}
function validateServices_(services) {
    if (!Array.isArray(services)) {
        return ['"services" must be an array'];
    }
    const items = services;
    const errors = items.flatMap((service, index) => {
        if (typeof service !== "string" || !Object.hasOwn(SERVICES, service)) {
            return [
                `services[${index}] must be one of ${Object.keys(SERVICES).join(", ")}`,
            ];
        }
        if (items.indexOf(service) !== index) {
            return [`services[${index}] is already listed`];
        }
        return [];
    });
    if (items.length > MAX_SERVICES_) {
        errors.push(`"services" must list at most ${MAX_SERVICES_} services`);
    }
    return errors;
}
// Throws one error listing every problem found, one per line.
function validateConfig(config) {
    if (!isObject(config)) {
        throw new Error("Settings must be a JSON object");
    }
    const errors = findUnknownKeys_(config, CONFIG_KEYS_).map((key) => `Unknown key "${key}"`);
    if (!isMatching(config.tenantId, GUID)) {
        errors.push('"tenantId" must be the tenant ID of a myapps link');
    }
    if (!isMatching(config.awsAppId, GUID)) {
        errors.push('"awsAppId" must be the app ID of the AWS myapps link');
    }
    errors.push(...validateInherited_(config, (key) => `"${key}"`));
    for (const key of ["showAdfsRoles", "showSectionTitles", "copyAwsLogin"]) {
        if (config[key] !== undefined && typeof config[key] !== "boolean") {
            errors.push(`"${key}" must be true or false`);
        }
    }
    if (config.services !== undefined) {
        errors.push(...validateServices_(config.services));
    }
    if (config.apps !== undefined) {
        errors.push(...validateList_(config.apps, "apps", validateApp_));
    }
    errors.push(...validateList_(config.entries, "entries", (entry, where) => validateEntry_(entry, where, config)));
    errors.push(...validateUniqueNames_(config.entries));
    if (errors.length > 0) {
        throw new Error(errors.join("\n"));
    }
}
function validateList_(list, key, validateItem) {
    if (!Array.isArray(list)) {
        return [`"${key}" must be an array`];
    }
    const items = list;
    return items.flatMap((item, index) => validateItem(item, `${key}[${index}]`));
}
