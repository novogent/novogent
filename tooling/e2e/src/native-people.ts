import { mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { dirname, join } from "node:path";

import {
  answerDesktopCode,
  createInvitationToken,
  newCredentials,
  rpc,
  signIn,
  signUp,
} from "./account.ts";
import type { Gate } from "./native-gate.ts";
import { repository } from "./paths.ts";
import type { Stack } from "./stack/stack.ts";

/** What the person holding the phone does to it. */
export type PersonAct = "enroll" | "show" | "leave" | "switcher" | "cut" | "join";
const ACTS: readonly string[] = [
  "enroll",
  "show",
  "leave",
  "switcher",
  "cut",
  "join",
] satisfies PersonAct[];
const isPersonAct = (word: string): word is PersonAct => ACTS.includes(word);

const TEXT = /\.(json|log|xml|txt|yaml|html)$/;

/**
 * The owner of the run's workspace, and what they do on another device while a spec runs on the
 * phone: `people.js` asks for it. The password reaches Maestro as an environment variable, never on
 * a command line, and `forget` takes it out of what Maestro wrote.
 */
export async function ownerElsewhere(
  stack: Stack,
  gate: Gate,
  atPhone: (act: PersonAct) => Promise<void>,
  /** Lets the phone reach another address on this Mac. */ reach: (
    address: string,
  ) => Promise<void>,
) {
  const owner = newCredentials();
  await signUp(stack, owner);
  const headersOf = (cookies: Awaited<ReturnType<typeof signIn>>) => ({
    origin: stack.web,
    "content-type": "application/json",
    cookie: cookies.map(({ name, value }) => `${name}=${value}`).join("; "),
  });
  const post = async (path: string, cookies?: Awaited<ReturnType<typeof signIn>>) => {
    const headers = headersOf(cookies ?? (await signIn(stack, owner)));
    const init = { method: "POST", headers, body: "{}" };
    const answer = await fetch(`${stack.server}/api/auth${path}`, init);
    if (!answer.ok) throw new Error(`${path} answered ${answer.status}`);
    return (await answer.json()) as Record<string, unknown>;
  };
  /** Somebody who may only write to the Bots `names`, with others too when they may `share` them. */
  const newMember = async (name: string, names: readonly string[], share = false) => {
    const cookies = await signIn(stack, owner);
    const bots = (await rpc(stack, "bots/list", undefined, cookies)) as {
      id: string;
      profileName: string;
    }[];
    const theirs = bots.filter((bot) => names.includes(bot.profileName));
    if (theirs.length !== names.length) throw new Error("A development Bot is missing");
    const rights = { message: true, share, assign: false, manage: false };
    const access = theirs.map(({ id }) => ({ botId: id, rights }));
    const token = await createInvitationToken(stack, cookies, name, access);
    return signUp(stack, newCredentials(name), token);
  };
  const members: Record<string, () => ReturnType<typeof newMember>> = {
    "/member": () => newMember("Phone member", ["ada"]),
    "/companion": () => newMember("Phone companion", ["ada", "bora"], true),
  };
  let elsewhere: Awaited<ReturnType<typeof signIn>> | undefined;
  const act = async (url: URL, body: string): Promise<string> => {
    // The same server at a home address, which `shut` takes away.
    if (url.pathname === "/home") {
      gate.open(stack.server, stack.restartServer);
      await reach(gate.url);
      const { code } = await post("/phone/pairing-code");
      return `novogent://pair?${new URLSearchParams({ at: gate.url, code: String(code) })}`;
    }
    if (url.pathname === "/shut") {
      gate.shut();
      return "";
    }
    if (url.pathname === "/restart") {
      await stack.restartServer();
      return "";
    }
    if (url.pathname.startsWith("/rpc/")) {
      elsewhere ??= await signIn(stack, owner);
      const { input } = JSON.parse(body) as { input?: unknown };
      const answer = await rpc(stack, url.pathname.slice("/rpc/".length), input, elsewhere);
      return JSON.stringify(answer ?? null);
    }
    // A spec may have signed the owner's other devices out.
    if (url.pathname === "/pair" || url.pathname in members) elsewhere = undefined;
    if (url.pathname === "/pair" || url.pathname in members) {
      const member = await members[url.pathname]?.();
      const { code } = await post("/phone/pairing-code", member);
      return `novogent://pair?${new URLSearchParams({ at: stack.server, code: String(code) })}`;
    }
    if (url.pathname === "/approve") {
      const code = (url.searchParams.get("code") ?? "").replace("-", "");
      await answerDesktopCode(stack, await signIn(stack, owner), code, true);
      return "";
    }
    // Puts a file into the working folder: the text given, or the spec's own file `from`. Answers with its whole path.
    if (url.pathname === "/file") {
      const path = join(stack.workspace, url.searchParams.get("path") ?? "");
      const from = url.searchParams.get("from");
      mkdirSync(dirname(path), { recursive: true });
      const media = join(repository, "tooling/e2e/native/media");
      const given = from ? readFileSync(join(media, from)) : body;
      const edition = url.searchParams.get("edition");
      writeFileSync(path, edition ? String(given).replaceAll("EDITION", edition) : given);
      return path;
    }
    if (url.pathname === "/close") {
      await post("/revoke-other-sessions");
      elsewhere = undefined;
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
    const url = new URL(request.url ?? "/", "http://localhost");
    const body = Array.fromAsync(request, String).then((parts) => parts.join(""));
    void body
      .then((given) => act(url, given))
      .then(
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
    close() {
      gate.shut();
      listener.close();
    },
  };
}
