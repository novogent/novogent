import { startNotifications } from "@novogent/api/push/notifier";
import { pushSubject } from "@novogent/api/push/web-push";
import { trustedOriginsFor } from "@novogent/auth";
import { noteText } from "@novogent/core/notifications";
import { loadFixedT, pickLanguage, type Language } from "@novogent/i18n/catalog";

import type { Services } from "../services";

/**
 * Starts the installation's notifications with the server: one watcher across the company's homes
 * (while some device is signed up) and delivery straight from this server to each push service.
 * Notes are written here, in each device's own language, from the same strings every client uses.
 */
export async function startPush({ env: ENV, db, hermes, installations, log }: Services) {
  // Loaded with the first note in it: the server holds only the languages its people read.
  const loaded = new Map<Language, ReturnType<typeof loadFixedT>>();
  const wordsIn = (language: Language) => {
    const words = loaded.get(language) ?? loadFixedT(language);
    loaded.set(language, words);
    return words;
  };
  // Push services may contact the sender at the public address the installation serves people on.
  const subject = pushSubject([ENV.BETTER_AUTH_URL, ...trustedOriginsFor(ENV)]);
  if (!subject) {
    log(
      "notifications: no address in BETTER_AUTH_URL, CORS_ORIGIN or TRUSTED_ORIGINS is https on a public host, so Safari and iPhone refuse this installation's notes",
    );
  }
  return startNotifications({
    db,
    hermes,
    installations,
    compose: async (fact, device, options) => {
      const language = pickLanguage([device]);
      const { t } = await wordsIn(language);
      return noteText(fact, (key, values) => t(key, values ?? {}), { ...options, language });
    },
    subject: subject ?? new URL(ENV.BETTER_AUTH_URL).origin,
    allowLoopback: ENV.NODE_ENV === "development",
    log,
  });
}
