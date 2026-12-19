// Notifications in Novogent's service worker, loaded into the worker the build generates
// (vite.config.ts, workbox `importScripts`). The server writes every note in the device's
// language and sends it as an encrypted push; this shows it and opens what it is about. Every push
// is shown: browsers stop delivering to a worker that receives pushes and shows nothing.

/**
 * A note as the server sends it (packages/api/src/push/notifier.ts). A decision's note carries the
 * decision's id and its answer buttons.
 * @typedef {{ title?: unknown, body?: unknown, tag?: unknown, href?: unknown, id?: unknown,
 *   at?: unknown, ask?: unknown, silent?: unknown, decision?: unknown, actions?: unknown }} Note
 */

/** @param {unknown} value */
const text = (value) => (typeof value === "string" ? value : "");

/** Only the app's own pages open from a note. @param {unknown} href */
const pageOf = (href) => {
  const path = text(href);
  return path.startsWith("/") && !path.startsWith("//") ? path : "/";
};

/** The answer buttons of a decision's note, as many as this browser shows. @param {unknown} value */
const actionsOf = (value) => {
  if (!Array.isArray(value)) return [];
  const most =
    typeof Notification !== "undefined" && Notification.maxActions ? Notification.maxActions : 2;
  return value
    .filter((each) => each && typeof each.action === "string" && typeof each.title === "string")
    .slice(0, most)
    .map((each) => ({ action: each.action, title: each.title }));
};

self.addEventListener("push", (event) => {
  /** @type {Note} */
  let note = {};
  try {
    note = event.data ? event.data.json() : {};
  } catch {
    // Not one of the server's notes: still shown, under the app's name.
  }
  const tag = text(note.tag);
  const decision = text(note.decision);
  const actions = decision ? actionsOf(note.actions) : [];
  event.waitUntil(
    self.registration.showNotification(text(note.title) || "Novogent", {
      body: text(note.body),
      ...(tag ? { tag, renotify: true } : {}),
      silent: note.silent === true,
      // A decision waits for the person, so its note stays until it is answered or dismissed.
      requireInteraction: actions.length > 0,
      timestamp: typeof note.at === "number" ? note.at : Date.now(),
      icon: "/pwa-192x192.png",
      ...(actions.length > 0 ? { actions } : {}),
      data: { href: pageOf(note.href), id: text(note.id), ask: note.ask === true, decision },
    }),
  );
});

/**
 * Answers a decision as the signed-in person, through the same procedure the app calls
 * (`company.answer`, oRPC's RPC form) on the server that serves this worker. Resolves whether the
 * server took the answer.
 * @param {string} id @param {string} choice
 */
const answer = async (id, choice) => {
  try {
    const response = await fetch(`${self.location.origin}/rpc/company/answer`, {
      method: "POST",
      credentials: "include",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ json: { id, choice, via: "notification" } }),
    });
    return response.ok;
  } catch {
    return false;
  }
};

/**
 * The page a clicked note asked for, kept where the app reads it as it comes to the front
 * (apps/web/src/components/notifications/opening.ts, which names the same cache and key). A
 * home-screen app on iOS may lose the message below while it wakes, and may open at its start page
 * whatever `openWindow` asked; the kept request takes it there all the same.
 * @param {string} id @param {string} href
 */
const keepOpening = async (id, href) => {
  try {
    const cache = await caches.open("novogent-opening");
    await cache.put(
      "/novogent-opening",
      new Response(JSON.stringify({ id, href, at: Date.now() }), {
        headers: { "content-type": "application/json" },
      }),
    );
  } catch {
    // No cache storage: the message and openWindow still carry the page.
  }
};

/** Opens `href` in the app: an open window routes there itself, keeping what it holds. @param {string} href */
const openPage = async (href) => {
  const id = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
  await keepOpening(id, href);
  const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
  const open =
    windows.find((client) => client.focused) ||
    windows.find((client) => client.visibilityState === "visible") ||
    windows[0];
  if (!open) return self.clients.openWindow(href);
  open.postMessage({ type: "novogent:open", href, id });
  // A home-screen app in the background on iOS refuses the focus; the tap brings it forward.
  return open.focus().catch(() => undefined);
};

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const data = event.notification.data || {};
  const href = pageOf(data.href);
  const decision = text(data.decision);
  // A button answers without opening the app; an answer the server refuses (already answered,
  // signed out) opens the decision instead, where the person sees why.
  if (decision && event.action) {
    event.waitUntil(
      answer(decision, event.action).then((taken) => (taken ? undefined : openPage(href))),
    );
    return;
  }
  event.waitUntil(openPage(href));
});

// The push service replaced this browser's subscription: open windows sign up again with the new
// one (apps/web/src/components/notifications/device.ts). With none open, the next visit does.
self.addEventListener("pushsubscriptionchange", (event) => {
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((windows) => {
      for (const client of windows) client.postMessage({ type: "novogent:resubscribe" });
    }),
  );
});
