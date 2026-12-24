import {
  APP_RETURN,
  finishSignIn,
  readAppReturn,
  type SignInOutcome,
  type SignInWindow,
} from "@novogent/core";
import { isSecureOrigin } from "@novogent/core/queries";
import { dismissAuthSession, openAuthSessionAsync } from "expo-web-browser";
import { useEffect, useEffectEvent } from "react";
import { Platform } from "react-native";

import { backTo, go, type Path } from "@/lib/go";
import { useSession } from "@/lib/session";

/** How the last sign-in of each connection ended, for its page to say; gone with the app. */
const outcomes = new Map<string, SignInOutcome>();
export const outcomeOf = (connection: string): SignInOutcome =>
  outcomes.get(connection) ?? "expired";

/** A connection the person chose to connect in the list, whose own page starts it. */
let wanted: { page: Path; signIn: boolean } | null = null;
export function openAndConnect(page: Path, signIn: boolean): void {
  wanted = { page, signIn };
  go(page);
}

/** Starts what `openAndConnect` asked of this page. No link can: it lives only in the app. */
export function useWantedConnect(page: Path | null, connect: (signIn: boolean) => void): void {
  const start = useEffectEvent(() => {
    if (!wanted || wanted.page !== page) return;
    const { signIn } = wanted;
    wanted = null;
    connect(signIn);
  });
  useEffect(() => start(), []);
}

/** The browser sheet a sign-in is open in. */
let showing = false;
function close() {
  // Android's browser is an app of its own, which only the person closes.
  if (!showing || Platform.OS !== "ios") return;
  dismissAuthSession();
}

/**
 * Where a service sends a sign-in back: this workspace's address when it is secure, else a secure
 * one the phone knows it by, because a service returns to no other.
 */
export function useReturnOrigin(): string {
  const { workspace } = useSession();
  return (
    [workspace.origin, ...workspace.addresses].find((address) => isSecureOrigin(address)) ??
    workspace.origin
  );
}

/**
 * Opens a connection's sign-in in the phone's browser sheet. The service returns to the web page of
 * the workspace, which hands its one-time answer to the app when the browser has no sign-in of its
 * own; the app gives it to the server as the person who started it and shows `page` again.
 */
export function useSignInWindow(page: Path): () => SignInWindow {
  const { client } = useSession();
  return () => ({
    show: (url) => {
      showing = true;
      void openAuthSessionAsync(url, APP_RETURN)
        .then(async (result) => {
          showing = false;
          const back = result.type === "success" ? readAppReturn(result.url) : null;
          if (!back) return;
          const outcome = await finishSignIn(client, back.connection, back.answer);
          outcomes.set(back.connection, outcome);
          if (outcome !== "received" && outcome !== "used")
            go(`/connection-return/${back.connection}`);
          // The link that came back has opened the app at its start on Android.
          else if (Platform.OS === "android") backTo(page);
        })
        .catch(() => {
          // No browser, or one that is open already: the page keeps its "open again".
          showing = false;
        });
      return true;
    },
    close,
  });
}

/** Takes the browser away once the sign-in it shows has ended elsewhere, or its page is left. */
export function useSignInEnds(signingIn: boolean): void {
  useEffect(() => (signingIn ? close : undefined), [signingIn]);
}
