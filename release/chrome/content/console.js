"use strict";
// AWS console: once signed in through SAML, open the Switch Role page, then go to the service or region.
async function goToNextConsoleStep_() {
    const step = await browser.runtime.sendMessage({
        type: "console",
    });
    if (!step) {
        return;
    }
    if ("switchUrl" in step) {
        location.assign(step.switchUrl);
        return;
    }
    if ("url" in step) {
        location.assign(step.url);
        return;
    }
    // With multi-session support, the host starts with a session prefix, which is kept.
    const session = location.hostname.match(/^\d{12}-\w+\./)?.[0] ?? "";
    const host = `${session}${step.region}.console.aws.amazon.com`;
    if (location.hostname !== host) {
        location.assign(`https://${host}/console/home?region=${step.region}`);
    }
}
void goToNextConsoleStep_();
