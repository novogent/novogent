import type { Page } from "@playwright/test";

/**
 * Gives the page Chromium's virtual platform authenticator: it verifies the user and answers at
 * once, as a phone or laptop does after a fingerprint, and keeps the passkeys it makes for the
 * page's browser context.
 */
export async function addAuthenticator(page: Page): Promise<void> {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("WebAuthn.enable");
  await cdp.send("WebAuthn.addVirtualAuthenticator", {
    options: {
      protocol: "ctap2",
      transport: "internal",
      hasResidentKey: true,
      hasUserVerification: true,
      isUserVerified: true,
      automaticPresenceSimulation: true,
    },
  });
}
