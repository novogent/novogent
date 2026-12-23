import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { basename, dirname, join } from "node:path";

import { layoutOf, readInstallation } from "@novogent/installer";

const INSTALL_ID = /^[a-f0-9]{32}$/;

const foldersIn = (folder: string): string[] => {
  try {
    return readdirSync(folder).map((name) => join(folder, name));
  } catch {
    return [];
  }
};

/** Every Hermes home known on this computer: the person's own, and those of `novogent` folders. */
export function hermesHomes(novogent: readonly string[], env = process.env): string[] {
  const named = env.HERMES_HOME;
  const own = [
    join(homedir(), ".hermes"),
    ...(env.LOCALAPPDATA ? [join(env.LOCALAPPDATA, "hermes")] : []),
    // A profile's folder may be named, two levels below its home.
    ...(named ? [basename(dirname(named)) === "profiles" ? dirname(dirname(named)) : named] : []),
  ];
  const installed = novogent.flatMap((home) => {
    let settled: string | null | undefined;
    try {
      settled = readInstallation(layoutOf(home))?.hermes.home;
    } catch {
      // A record that cannot be read names no home; the folders below are looked at all the same.
    }
    const beside = ["workspaces", "companions"].flatMap((folder) => foldersIn(join(home, folder)));
    return [
      ...(settled ? [settled] : []),
      ...[home, ...beside].map((each) => join(each, "hermes")),
    ];
  });
  return [...new Set([...own, ...installed])];
}

/**
 * What the server says of the Hermes its Bots live in, for one computer: a digest, so the link
 * does not give the installation's identity itself to everybody who may open one.
 */
export const homeDigest = (computer: string, identity: string): string =>
  createHash("sha256").update(`${computer}:${identity}`).digest("hex");

/** Whether the Hermes behind `digest` is one of those `homes`. */
export function runsHere(digest: string, computer: string, homes: readonly string[]): boolean {
  return homes.some((home) => {
    try {
      const identity = readFileSync(join(home, "install_id"), "utf8").trim();
      return INSTALL_ID.test(identity) && homeDigest(computer, identity) === digest;
    } catch {
      return false;
    }
  });
}
