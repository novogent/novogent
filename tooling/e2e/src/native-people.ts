import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { join } from "node:path";

import { answerDesktopCode, newCredentials, signIn, signUp } from "./account.ts";
import type { StackUrls } from "./stack/stack.ts";

/** What the person holding the phone does to it. */
export type PersonAct = "enroll" | "show" | "leave" | "switcher";
const ACTS: readonly string[] = ["enroll", "show", "leave", "switcher"] satisfies PersonAct[];
const isPersonAct = (word: string): word is PersonAct => ACTS.includes(word);

const TEXT = /\.(json|log|xml|txt|yaml|html)$/;

/**
 * The owner of the run's workspace, and what they do on another device while a spec runs on the
 * phone: `people.js` asks for it. The password reaches Maestro as an environment variable, never on
 * a command line, and `forget` takes it out of what Maestro wrote.
 */
export async function ownerElsewhere(stack: StackUrls, atPhone: (act: PersonAct) => Promise<void>) {
  const owner = newCredentials();
  await signUp(stack, owner);
  const headersOf = async () => ({
    origin: stack.web,
    "content-type": "application/json",
    cookie: (await signIn(stack, owner)).map(({ name, value }) => `${name}=${value}`).join("; "),
  });
  const post = async (path: string) => {
    const init = { method: "POST", headers: await headersOf(), body: "{}" };
    const answer = await fetch(`${stack.server}/api/auth${path}`, init);
    if (!answer.ok) throw new Error(`${path} answered ${answer.status}`);
    return (await answer.json()) as Record<string, unknown>;
  };
  const act = async (url: URL): Promise<string> => {
    if (url.pathname === "/pair") {
      const { code } = await post("/phone/pairing-code");
      return `novogent://pair?${new URLSearchParams({ at: stack.server, code: String(code) })}`;
    }
    if (url.pathname === "/approve") {
      const code = (url.searchParams.get("code") ?? "").replace("-", "");
      await answerDesktopCode(stack, await signIn(stack, owner), code, true);
      return "";
    }
    if (url.pathname === "/close") {
      await post("/revoke-other-sessions");
      return "";
    }
    const act = url.pathname.slice(1);
    if (isPersonAct(act)) {
      await atPhone(act);
      return "";
    }
    throw new Error(`Nobody does ${url.pathname}`);
  };
  const listener = createServer((request, response) => {
    act(new URL(request.url ?? "/", "http://localhost")).then(
      (text) => response.writeHead(200).end(text),
      (error: unknown) => response.writeHead(500).end(String(error)),
    );
  });
  await new Promise<void>((listening) => listener.listen(0, "127.0.0.1", listening));
  return {
    url: `http://localhost:${(listener.address() as AddressInfo).port}`,
    env: { MAESTRO_EMAIL: owner.email, MAESTRO_PASSWORD: owner.password },
    forget(folder: string) {
      for (const name of readdirSync(folder, { recursive: true, encoding: "utf8" })) {
        if (!TEXT.test(name)) continue;
        const text = readFileSync(join(folder, name), "utf8");
        if (text.includes(owner.password))
          writeFileSync(join(folder, name), text.replaceAll(owner.password, "[password]"));
      }
    },
    close: () => void listener.close(),
  };
}
