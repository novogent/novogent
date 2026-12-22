import {
  onboard as runOnboard,
  setupLink,
  type OnboardFlags,
  type OnboardResult,
  type Ui,
} from "@novogent/installer";

import { openBrowser, terminalQr } from "../terminal";

/**
 * `novogent onboard`: the installer's flow in the terminal, ending with the owner link, its QR code
 * for a phone, and the browser on this computer when a person runs it.
 */
export async function onboard(ui: Ui, flags: OnboardFlags & { open: boolean }): Promise<number> {
  const done = await runOnboard(ui, flags);
  if (!done) return 1;
  showInstallation(ui, done, flags.open && ui.attended ? openBrowser : null);
  return 0;
}

/** Shows how to reach the finished installation, and opens it when `open` can show a page. */
export function showInstallation(
  ui: Pick<Ui, "t" | "note" | "outro">,
  done: OnboardResult,
  open: ((url: string) => void) | null,
): void {
  const { t } = ui;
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
  // Without the code, which the page asks for: every account of this computer reads command lines.
  if (done.running) open?.(done.here);
  ui.outro(t("done.outro"));
}
