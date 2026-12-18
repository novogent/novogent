import { onboard as runOnboard, setupLink, type OnboardFlags, type Ui } from "@novogent/installer";

import { openBrowser, terminalQr } from "../terminal";

/**
 * `novogent onboard`: the installer's flow in the terminal, ending with the owner link, its QR code
 * for a phone, and the browser on this computer when a person runs it.
 */
export async function onboard(ui: Ui, flags: OnboardFlags & { open: boolean }): Promise<number> {
  const { t } = ui;
  const done = await runOnboard(ui, flags);
  if (!done) return 1;
  const link = done.ownerCode ? setupLink(done.url, done.ownerCode) : done.url;
  ui.note(
    [
      done.ownerCode ? t("done.ownerLink") : t("done.open", { url: done.url }),
      ...(done.ownerCode ? [link] : []),
      "",
      terminalQr(link),
      "",
      ...(done.ownerCode ? [t("done.ownerCode", { code: done.ownerCode }), ""] : []),
      ...(done.others.length > 0
        ? [t("done.addresses"), ...done.others.map((url) => `  ${url}`), ""]
        : []),
      t("done.model"),
      ...(done.access === "local" ? ["", t("done.connectLater")] : []),
    ].join("\n"),
    t("done.title"),
  );
  if (done.running && flags.open && ui.attended)
    openBrowser(done.ownerCode ? setupLink(done.here, done.ownerCode) : done.here);
  ui.outro(t("done.outro"));
  return 0;
}
