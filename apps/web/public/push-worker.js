// Notifications in Novogent's service worker, loaded into the worker the build generates
// (vite.config.ts, workbox `importScripts`). The server writes every note in the device's
// language and sends it as an encrypted push. The device id belongs to one company and sign-in.

/**
 * A note as the server sends it (packages/api/src/push/notifier.ts). A decision's note carries the
 * decision's id and its answer buttons, a missed call's the Bot's id and the button that says the
 * person had not asked for it.
 * @typedef {{ title?: unknown, body?: unknown, tag?: unknown, href?: unknown, id?: unknown, device?: unknown,
 *   at?: unknown, ask?: unknown, silent?: unknown, decision?: unknown, call?: unknown, actions?: unknown }} Note
 */

/** @param {unknown} value */
const text = (value) => (typeof value === "string" ? value : "");

const openingCache = "novogent-opening-v2";

// Before device-bound payloads, a kept tap could be taken by the next person to sign in.
self.addEventListener("activate", (event) => {
  event.waitUntil(caches.delete("novogent-opening").catch(() => false));
});

/** Recheck with the current cookie even if the notification arrived before sign-out. */
const registered = async (device) => {
  if (!device) return false;
  try {
    const response = await fetch(`${self.location.origin}/rpc/notifications/overview`, {
      method: "POST",
      credentials: "include",
      cache: "no-store",
      redirect: "error",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ json: { device } }),
    });
    if (!response.ok) return false;
    const current = (await response.json()).json?.device;
    return current?.known === true && current.enabled === true;
  } catch {
    return false;
  }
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

// Remember only delivery ids, through the longest push lifetime, even across a worker restart.
const recentKey = "/novogent-deliveries";
const lifetime = 24 * 60 * 60_000;
let recent = new Map();
let delivery = Promise.resolve();

/** @param {Note} note */
const show = async (note) => {
  const device = text(note?.device);
  const id = text(note?.id);
  if (!id || !(await registered(device))) return;
  const key = `${device}:${id}`;
  let cache;
  try {
    cache = await caches.open(openingCache);
    const saved = await cache.match(recentKey);
    if (saved) recent = new Map(await saved.json());
  } catch {
    // Private storage may be unavailable. Still deduplicate within this worker.
  }
  for (const [sent, at] of recent) if (Date.now() - at > lifetime) recent.delete(sent);
  if (recent.has(key)) return;
  const tag = text(note.tag);
  const decision = text(note.decision);
  const call = text(note.call);
  const actions = decision || call ? actionsOf(note.actions) : [];
  await self.registration.showNotification(text(note.title) || "Novogent", {
    body: text(note.body),
    ...(tag ? { tag, renotify: true } : {}),
    silent: note.silent === true,
    // A decision waits for the person, so its note stays until it is answered or dismissed.
    requireInteraction: decision !== "" && actions.length > 0,
    timestamp: typeof note.at === "number" ? note.at : Date.now(),
    icon: "/pwa-192x192.png",
    ...(actions.length > 0 ? { actions } : {}),
    data: {
      href: text(note.href),
      id,
      device,
      decision,
      call,
      choices: actions.map((each) => each.action),
    },
  });
  recent.set(key, Date.now());
  await cache?.put(recentKey, new Response(JSON.stringify([...recent]))).catch(() => undefined);
};

self.addEventListener("push", (event) => {
  let note;
  try {
    note = event.data?.json();
  } catch {
    return;
  }
  // Two deliveries may arrive before the first notification has been shown.
  delivery = delivery.catch(() => undefined).then(() => show(note));
  event.waitUntil(delivery);
});

/**
 * Runs a procedure of the app as the signed-in person (oRPC's RPC form) on the server that serves
 * this worker. Resolves whether the server took it.
 * @param {string} procedure @param {object} input
 */
const run = async (procedure, input) => {
  try {
    const response = await fetch(`${self.location.origin}/rpc/${procedure}`, {
      method: "POST",
      credentials: "include",
      redirect: "error",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ json: input }),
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
 */
const keepOpening = async (request) => {
  try {
    const cache = await caches.open(openingCache);
    await cache.put(
      "/novogent-opening",
      new Response(JSON.stringify(request), {
        headers: { "content-type": "application/json" },
      }),
    );
    return true;
  } catch {
    return false;
  }
};

/** Only the signed-in app resolves destinations. Never pass a push URL to openWindow or login. */
const openPage = async (request) => {
  const kept = await keepOpening(request);
  const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
  const app = windows.filter(
    (client) =>
      client.frameType === "top-level" && new URL(client.url).origin === self.location.origin,
  );
  const open =
    app.find((client) => client.focused) ||
    app.find((client) => client.visibilityState === "visible") ||
    app[0] ||
    (await self.clients.openWindow("/"));
  if (!open) return;
  open.postMessage({ type: "novogent:open", fallback: kept ? undefined : request });
  // A home-screen app in the background on iOS refuses the focus; the tap brings it forward.
  return open.focus().catch(() => undefined);
};

const click = async (event) => {
  const data = event.notification.data || {};
  const device = text(data.device);
  const href = text(data.href);
  const id = text(data.id);
  if (!href || !id || !(await registered(device))) return;
  const decision = text(data.decision);
  const call = text(data.call);
  if (event.action) {
    if (!Array.isArray(data.choices) || !data.choices.includes(event.action)) return;
    if (call) {
      if (event.action !== "notAsked") return;
      if (await run("notifications/setBot", { botId: call, callsWhenAsked: false })) return;
    } else {
      if (!decision || href !== `/company/decisions/${encodeURIComponent(decision)}`) return;
      const input = { id: decision, choice: event.action, via: "notification" };
      if (await run("company/answer", { ...input, notificationDevice: device })) return;
    }
    if (!(await registered(device))) return;
  }
  return openPage({ id, href, device, at: Date.now() });
};

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  event.waitUntil(click(event));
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
