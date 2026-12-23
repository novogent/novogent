import type { AppSummary } from "@novogent/api/schemas/apps";
import {
  createAppHost,
  followAppRecords,
  type AppCapture,
  type AppHostMessage,
  type FrameTheme,
} from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { cn } from "@novogent/ui/lib/utils";
import { useQuery } from "@tanstack/react-query";
import { useRouter } from "@tanstack/react-router";
import { lazy, Suspense, useEffect, useLayoutEffect, useRef, useState } from "react";

import { LoadError } from "@/components/states";
import { authClient } from "@/lib/auth-client";
import { pageFontFaces } from "@/lib/page-fonts";
import { useFrameLocale, useFrameTheme } from "@/lib/page-frame";
import { SERVER_URL } from "@/lib/server-url";
import { client, orpc } from "@/utils/orpc";

import { isPressed, isPressedIn } from "./pressed";

/** Loaded the first time an app asks for a photo or a recording. */
const CaptureSheet = lazy(() =>
  import("./capture").then((module) => ({ default: module.CaptureSheet })),
);

/** A photo or a recording an app waits for. */
interface Taking {
  kind: AppCapture;
  done: (file: File | null) => void;
}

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
 * A company app open (ADR-028) at one of its pages (`""` for its home): its page in a sandboxed
 * frame loaded from the server's signed address, never this app's origin, and the host that
 * answers the page's bridge as the person looking at it, with the theme of the place it sits in.
 * `earlier` draws a version before the newest, which only reads. `onPage` keeps the app's moves
 * between its pages where it is drawn; without it Novogent's address follows them.
 */
export function AppFrame({
  app,
  page,
  earlier = null,
  onPage,
  className,
}: {
  app: AppSummary;
  page: string;
  earlier?: string | null;
  onPage?: (page: string) => void;
  className?: string;
}) {
  const { t } = useTranslation();
  const router = useRouter();
  const locale = useFrameLocale();
  const session = authClient.useSession().data;
  const personId = session?.user.id;
  const personName = session?.user.name;
  const box = useRef<HTMLDivElement>(null);
  const frame = useRef<HTMLIFrameElement>(null);
  const theme = useFrameTheme(box);
  const version = earlier ?? app.version;
  const input = { name: app.name, version: earlier ?? undefined };
  const open = useQuery({
    queryKey: [...orpc.apps.open.queryKey({ input }), version, session?.session.id],
    queryFn: () => client.apps.open(input),
    enabled: !!session,
    staleTime: OPEN_FOR_MS,
    meta: { ownErrorState: true },
  });
  const opened = session && open.data?.version === version ? open.data : null;
  // The scheme and page a version loads with; later ones reach it through the bridge, not a reload.
  const [start, setStart] = useState<{
    version: string;
    scheme: FrameTheme["scheme"];
    page: string;
  } | null>(null);
  if (theme && opened && start?.version !== opened.version)
    setStart({ version: opened.version, scheme: theme.scheme, page });
  const [taking, setTaking] = useState<Taking | null>(null);
  const hostRef = useRef<ReturnType<typeof createAppHost> | null>(null);
  // The host outlives a move between pages, so it starts from the page open when it is made.
  const pageRef = useRef(page);
  pageRef.current = page;
  const onPageRef = useRef(onPage);
  onPageRef.current = onPage;

  const frameKey =
    !open.isError && opened && start?.version === opened.version
      ? JSON.stringify([opened.grant, locale, personId, personName])
      : null;
  useLayoutEffect(() => {
    const element = frame.current;
    const child = element?.contentWindow;
    if (!frameKey || !opened || !element || !child || !personId || personName === undefined) return;
    const current = () => frame.current === element && element.contentWindow === child;
    let port: MessagePort | undefined;
    const post = (message: AppHostMessage) => {
      if (current()) port?.postMessage(message);
    };
    const host = createAppHost({
      client,
      app: { ...opened, name: app.name },
      person: { id: personId, name: personName },
      locale,
      page: pageRef.current,
      post,
      pressed: isPressed,
      pressedInside: () => isPressedIn(element),
      navigate: (to) => void router.history.push(to),
      openPage: (next, replace) => {
        if (onPageRef.current) return onPageRef.current(next);
        void (next
          ? router.navigate({
              to: "/apps/$app/$",
              params: { app: app.name, _splat: next },
              replace,
            })
          : router.navigate({ to: "/apps/$app", params: { app: app.name }, replace }));
      },
      storage: deviceStorage(storageKey(personId, app.name)),
      fonts: () => pageFontFaces(opened.fonts),
      followRecords: (onChange) => followAppRecords(client, app.name, onChange),
      capture: (kind) =>
        new Promise((resolve, reject) => {
          // The bridge asks for a press inside the frame; one there counts for this page too.
          if (!isPressed())
            return reject(
              Object.assign(new Error("Call capture from a press, such as a button's click."), {
                code: "NEEDS_PRESS",
              }),
            );
          setTaking({
            kind,
            done: (file) => {
              setTaking(null);
              resolve(file);
            },
          });
        }),
    });
    hostRef.current = host;
    // Accept one port from this sandbox. Keep both requests and replies on that document's port.
    const onMessage = (event: MessageEvent) => {
      if (
        !current() ||
        !event.isTrusted ||
        event.source !== child ||
        event.origin !== "null" ||
        event.data?.type !== "novogent:ready" ||
        event.ports.length !== 1
      )
        return;
      const channel = event.ports[0];
      if (!channel) return;
      window.removeEventListener("message", onMessage);
      port = channel;
      channel.onmessage = (request) => {
        if (current()) host.receive(request.data);
      };
      host.receive(event.data);
    };
    window.addEventListener("message", onMessage);
    return () => {
      window.removeEventListener("message", onMessage);
      port?.close();
      host.close();
      hostRef.current = null;
      setTaking(null);
    };
  }, [frameKey, opened, personId, personName, app.name, locale, router]);

  useEffect(() => {
    if (theme) hostRef.current?.setTheme(theme);
  }, [theme, frameKey]);

  useEffect(() => {
    hostRef.current?.setPage(page);
  }, [page, frameKey]);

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
      ) : frameKey && opened && start ? (
        <iframe
          ref={frame}
          key={frameKey}
          title={app.title}
          src={`${SERVER_URL}${opened.url}?scheme=${start.scheme}&page=${encodeURIComponent(start.page)}`}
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
      {taking ? (
        <Suspense fallback={null}>
          <CaptureSheet kind={taking.kind} app={app.title} onDone={taking.done} />
        </Suspense>
      ) : null}
    </div>
  );
}
