import { startNotifications } from "@novogent/api/push/notifier";
import { pushSubject } from "@novogent/api/push/web-push";
import { trustedOriginsFor } from "@novogent/auth";
import { noteText } from "@novogent/core/notifications";
import { createI18n } from "@novogent/i18n";

import { ENV } from "../env.server";
import { db, hermes, installations } from "../services";

/**
 * Starts the installation's notifications with the server: one watcher across the company's homes
 * (while some device is signed up) and delivery straight from this server to each push service.
 * Notes are written here, in each device's own language, from the same strings every client uses.
 */
export async function startPush(): Promise<void> {
  const loaded = await Promise.all([createI18n("en"), createI18n("tr")]).catch((error: unknown) => {
    console.error(`notifications: the note strings did not load (${String(error)})`);
    return null;
  });
  if (!loaded) return;
  const [en, tr] = loaded;
  const words = { en, tr };
  // Push services may contact the sender at the public address the installation serves people on.
  const subject = pushSubject([ENV.BETTER_AUTH_URL, ...trustedOriginsFor(ENV)]);
  if (!subject) {
    console.warn(
      "notifications: no address in BETTER_AUTH_URL, CORS_ORIGIN or TRUSTED_ORIGINS is https on a public host, so Safari and iPhone refuse this installation's notes",
    );
  }
  startNotifications({
    db,
    hermes,
    installations,
    compose: (fact, language, options) =>
      noteText(fact, (key, values) => words[language].t(key, values ?? {}), {
        ...options,
        language,
      }),
    subject: subject ?? new URL(ENV.BETTER_AUTH_URL).origin,
    allowLoopback: ENV.NODE_ENV === "development",
    log: (line) => console.log(line),
  });
}
