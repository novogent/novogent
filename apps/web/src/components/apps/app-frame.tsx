import type { AppSummary } from "@novogent/api/schemas/apps";
import { createAppHost, type AppHostMessage, type FrameTheme } from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { cn } from "@novogent/ui/lib/utils";
import { useQuery } from "@tanstack/react-query";
import { useRouter } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";

import { LoadError } from "@/components/states";
import { authClient } from "@/lib/auth-client";
import { pageFontFaces } from "@/lib/page-fonts";
import { useFrameLocale, useFrameTheme } from "@/lib/page-frame";
import { SERVER_URL } from "@/lib/server-url";
import { client, orpc } from "@/utils/orpc";

/** What an app's page may do, as a Bot's page may: run scripts, submit, open links, save files. */
const APP_SANDBOX =
  "allow-scripts allow-forms allow-popups allow-popups-to-escape-sandbox allow-downloads allow-modals";
/** How long an opened address is used again; the server signs it for at least 12 hours. */
const OPEN_FOR_MS = 60 * 60 * 1000;

/** Where this device keeps what an app stores for the signed-in person. */
const storageKey = (person: string, app: string) => `novogent.app.${person}.${app}`;

function deviceStorage(key: string) {
  return {
    read(): Record<string, string> {
      try {
        const kept: unknown = JSON.parse(localStorage.getItem(key) ?? "{}");
        if (!kept || typeof kept !== "object" || Array.isArray(kept)) return {};
        return Object.fromEntries(
          Object.entries(kept).filter(
            (entry): entry is [string, string] => typeof entry[1] === "string",
          ),
        );
      } catch {
        return {};
      }
    },
    write(values: Record<string, string>): void {
      try {
        localStorage.setItem(key, JSON.stringify(values));
      } catch {
        // A full or refused storage keeps the values for this opening only.
      }
    },
  };
}

/**
 * A company app open (ADR-028): its page in a sandboxed frame loaded from the server's signed
 * address, never this app's origin, and the host that answers the page's bridge as the person
 * looking at it, with the theme of the place it sits in.
 */
export function AppFrame({ app, className }: { app: AppSummary; className?: string }) {
  const { t } = useTranslation();
  const router = useRouter();
  const locale = useFrameLocale();
  const person = authClient.useSession().data?.user;
  const box = useRef<HTMLDivElement>(null);
  const frame = useRef<HTMLIFrameElement>(null);
  const theme = useFrameTheme(box);
  // The scheme the page loads with; a later change reaches it through the bridge, not a reload.
  const [scheme, setScheme] = useState<FrameTheme["scheme"] | null>(null);
  if (theme && scheme === null) setScheme(theme.scheme);
  const open = useQuery({
    ...orpc.apps.open.queryOptions({ input: { name: app.name } }),
    staleTime: OPEN_FOR_MS,
    meta: { ownErrorState: true },
  });
  const opened = open.data && open.data.version === app.version ? open.data : null;
  const hostRef = useRef<ReturnType<typeof createAppHost> | null>(null);

  useEffect(() => {
    if (!opened || !person) return;
    const post = (message: AppHostMessage) =>
      frame.current?.contentWindow?.postMessage(message, "*");
    const host = createAppHost({
      client,
      app: { ...opened, name: app.name },
      person: { id: person.id, name: person.name },
      locale,
      post,
      navigate: (to) => void router.history.push(to),
      storage: deviceStorage(storageKey(person.id, app.name)),
      // The fonts of Novogent's own screens, which the template's kit sets its text and titles in.
      fonts: () => pageFontFaces(["Inter", "Roundo", "Geist Mono"]),
    });
    hostRef.current = host;
    // The frame's origin is opaque, so only its window tells its messages from another page's.
    const onMessage = (event: MessageEvent) => {
      if (frame.current && event.source === frame.current.contentWindow) host.receive(event.data);
    };
    window.addEventListener("message", onMessage);
    return () => {
      window.removeEventListener("message", onMessage);
      host.close();
      hostRef.current = null;
    };
  }, [opened, person, app.name, locale, router]);

  useEffect(() => {
    if (theme) hostRef.current?.setTheme(theme);
  }, [theme, opened, person]);

  return (
    <div
      ref={box}
      data-app-frame={app.name}
      // No card of its own: the page paints the grey ground and its own white cards, as screens do.
      className={cn("relative min-h-0 overflow-hidden rounded-2xl", className)}
    >
      {open.isError ? (
        <div className="flex h-full items-center justify-center p-4">
          <LoadError message={t("apps.openFailed")} onRetry={() => void open.refetch()} />
        </div>
      ) : opened && scheme ? (
        <iframe
          ref={frame}
          key={opened.version}
          title={app.title}
          src={`${SERVER_URL}${opened.url}?scheme=${scheme}`}
          sandbox={APP_SANDBOX}
          // `*`, because Safari's engine never matches a sandboxed frame against the default `src`.
          allow="fullscreen *; clipboard-write"
          referrerPolicy="no-referrer"
          className="block size-full border-0 bg-transparent"
        />
      ) : (
        <div
          role="status"
          aria-label={t("apps.opening", { app: app.title })}
          className="size-full animate-pulse bg-fill-1"
        />
      )}
    </div>
  );
}
