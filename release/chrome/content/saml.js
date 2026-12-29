"use strict";
// AWS SAML role selection page: pick the ADFS role of the entry and sign in.
async function selectAdfsRole_() {
    const step = await browser.runtime.sendMessage({
        type: "saml",
    });
    if (!step) {
        return;
    }
    const radios = document.querySelectorAll('input[type="radio"][name="roleIndex"]');
    const radio = [...radios].find((candidate) => candidate.value.endsWith(`/${step.adfsRole}`) &&
        (!step.account || candidate.value.includes(`::${step.account}:role/`)));
    if (radio === undefined) {
        console.warn("[Roledeck] ADFS role not available:", step.adfsRole);
        return;
    }
    radio.click();
    const button = document.getElementById("signin_button");
    if (button === null) {
        radio.form?.submit();
    }
    else {
        button.click();
    }
}
void selectAdfsRole_();
