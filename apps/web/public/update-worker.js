// The app's updates in Novogent's service worker, loaded into the worker the build generates
// (vite.config.ts, workbox `importScripts`). The worker answers every visit from the page it keeps
// and takes over only once each of the app's files is downloaded, which a phone that closes the app
// cuts short every time. So a new worker first puts the server's page in the place of the kept one:
// from then on the app opens as the new version, whose files come from the server until the
// download is complete.

const keepNewPage = async () => {
  const response = await fetch("/index.html", { cache: "no-store" });
  if (!response.ok || response.redirected) return;
  for (const name of await caches.keys()) {
    const cache = await caches.open(name);
    for (const page of await cache.keys("/index.html", { ignoreSearch: true }))
      await cache.put(page, response.clone());
  }
  // Open pages load it when that disturbs nobody (apps/web/src/lib/app-update.ts).
  const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
  for (const client of windows) client.postMessage({ type: "novogent:new-page" });
};

self.addEventListener("install", (event) => {
  // A server out of reach right now leaves the kept page; the install then fails and runs again.
  event.waitUntil(keepNewPage().catch(() => undefined));
});
