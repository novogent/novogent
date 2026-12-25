import { createServer, request, type Server } from "node:http";
import type { AddressInfo } from "node:net";

import type { Page } from "@playwright/test";

import { expect, test } from "../../src/test.ts";

// How a new version of the app reaches a browser that has the old one installed. A proxy in front
// of the stack plays the update: from `updated` on, its worker and its page name one more file than
// before, and the worker's own download of the app never ends, as on a phone that closes the app.

test.use({ serviceWorkers: "allow", session: "signed-out" });

const NEXT = "/assets/next-version.js";
const CHANGED = "/app-icon.svg";
const runs = (page: Page) => page.locator(`script[src="${NEXT}"]`);

let proxy: Server;
let app: string;
let updated = false;

test.beforeEach(async ({ stack }) => {
  updated = false;
  proxy = createServer((incoming, outgoing) => {
    const path = incoming.url ?? "/";
    if (path === NEXT) {
      outgoing.writeHead(200, { "content-type": "text/javascript" }).end("export {};");
      return;
    }
    // The one changed file the new worker downloads; a page asks for it as an image.
    if (updated && path === CHANGED && incoming.headers["sec-fetch-dest"] === "empty") return;
    // Asked whether a file changed, the stack would answer for the version before the update.
    const { "if-none-match": _match, "if-modified-since": _since, ...asked } = incoming.headers;
    const upstream = request(
      new URL(path, stack.web),
      {
        method: incoming.method,
        headers: {
          ...asked,
          "accept-encoding": "identity",
          // The server runs a call only for its own pages, and this proxy is not one of them.
          ...(asked.origin ? { origin: stack.web } : {}),
        },
      },
      (from) => {
        const page = from.headers["content-type"]?.includes("text/html");
        if (!updated || !(page || path === "/sw.js")) {
          outgoing.writeHead(from.statusCode ?? 502, from.headers);
          from.pipe(outgoing);
          return;
        }
        let text = "";
        from.setEncoding("utf8");
        from.on("data", (part: string) => (text += part));
        from.on("end", () => {
          const { "content-length": _length, etag: _etag, ...headers } = from.headers;
          outgoing.writeHead(from.statusCode ?? 502, headers);
          outgoing.end(
            page
              ? text.replace("</head>", `<script type="module" src="${NEXT}"></script></head>`)
              : text.replace(/(app-icon\.svg",\s*"?revision"?:\s*")[^"]+/, "$1next"),
          );
        });
      },
    );
    upstream.on("error", () => outgoing.destroy());
    incoming.pipe(upstream);
  });
  await new Promise<void>((resolve) => proxy.listen(0, "127.0.0.1", resolve));
  app = `http://localhost:${(proxy.address() as AddressInfo).port}`;
});

test.afterEach(async () => {
  proxy.closeAllConnections();
  await new Promise((resolve) => proxy.close(resolve));
});

/** Opens the app's sign-in page and waits until its worker answers for it. */
async function install(page: Page): Promise<void> {
  await page.goto(`${app}/login`);
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
    while (!navigator.serviceWorker.controller) await new Promise((done) => setTimeout(done, 50));
  });
  await page.reload();
  await expect(page.locator("#email")).toBeVisible();
}

test("an app opened after an update runs the new version before the worker has downloaded it", async ({
  page,
}) => {
  await install(page);
  updated = true;
  await page.goto(`${app}/login`);
  await expect(runs(page), "the open page moved to the new version").toBeAttached();
  await expect(page.locator("#email")).toBeVisible();
  const worker = await page.evaluate(async () => {
    const registration = await navigator.serviceWorker.getRegistration();
    return { installing: registration?.installing?.state, active: registration?.active?.state };
  });
  expect(worker, "the old worker still answers").toEqual({
    installing: "installing",
    active: "activated",
  });
});

test("an update leaves a page a person is typing in alone until they open the app again", async ({
  page,
}) => {
  await install(page);
  await page.locator("#email").fill("someone@example.test");
  await page.locator("#email").press("End");
  updated = true;
  const told = page.evaluate(
    () =>
      new Promise<void>((resolve) =>
        navigator.serviceWorker.addEventListener("message", (event) => {
          if (event.data?.type === "novogent:new-page") resolve();
        }),
      ),
  );
  await page.evaluate(async () => {
    await (await navigator.serviceWorker.getRegistration())?.update();
  });
  await told;
  await expect(runs(page)).not.toBeAttached();
  await expect(page.locator("#email")).toHaveValue("someone@example.test");
  await page.reload();
  await expect(runs(page)).toBeAttached();
});
