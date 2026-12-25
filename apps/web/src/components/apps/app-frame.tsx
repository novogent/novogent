import type { AppSummary } from "@novogent/api/schemas/apps";
import {
  APP_SANDBOX,
  appStorage,
  createAppHost,
  followAppRecords,
  type AppCapture,
  type AppHostMessage,
  type FrameTheme,
  type Pointing,
} from "@novogent/core";
import { useOpenedApp } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { cn } from "@novogent/ui/lib/utils";
import { useRouter } from "@tanstack/react-router";
import { lazy, Suspense, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";

import { CornerPins, useFileMarks } from "@/components/marks/marking";
import { PointBar, useShownPart } from "@/components/marks/pointing";
import { LoadError } from "@/components/states";
import { authClient } from "@/lib/auth-client";
import { pageFontFaces } from "@/lib/page-fonts";
import { useFrameLocale, useFrameTheme } from "@/lib/page-frame";
import { SERVER_URL } from "@/lib/server-url";
import { client } from "@/utils/orpc";

import { isPressed, isPressedIn } from "./pressed";
import { ChangedVersion, NewerVersion } from "./versions";

/** Loaded the first time an app asks for a photo or a recording. */
const CaptureSheet = lazy(() =>
  import("./capture").then((module) => ({ default: module.CaptureSheet })),
);

/** A photo or a recording an app waits for. */
interface Taking {
  kind: AppCapture;
  done: (file: File | null) => void;
}

/**
 * A company app open (ADR-028) at one of its pages (`""` for its home): its page in a sandboxed
 * frame loaded from the server's signed address, never this app's origin, and the host that
 * answers the page's bridge as the person looking at it, with the theme of the place it sits in.
 * `earlier` draws a version before the newest, which only reads. `onPage` keeps the app's moves
 * between its pages where it is drawn; without it Novogent's address follows them. `pointing` lets
 * the person choose a part of the page for a comment, from the button the screen around it holds.
 */
export function AppFrame({
  app,
  page,
  earlier = null,
  onPage,
  pointing,
  className,
}: {
  app: AppSummary;
  page: string;
  earlier?: string | null;
  onPage?: (page: string) => void;
  pointing: Pointing;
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
  const { opened, failed, again, typed, newer, openNewer } = useOpenedApp(
    app,
    earlier,
    session?.session.id,
  );
  const version = opened?.version ?? app.version;
  const marks = useFileMarks(
    useMemo(
      () => ({
        file: { kind: "app" as const, app: app.name, page, version },
        name: app.title,
        at: null,
        size: null,
      }),
      [app.name, app.title, page, version],
    ),
  );
  useShownPart(pointing, marks);
  const { connect, hear } = pointing;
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
  const typedRef = useRef(typed);
  typedRef.current = typed;

  const frameKey =
    !failed && opened && start?.version === opened.version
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
      storage: appStorage(() => localStorage, personId, app.name),
      fonts: () => pageFontFaces(opened.fonts),
      followRecords: (onChange) => followAppRecords(client, app.name, onChange),
      typed: (unsaved) => typedRef.current(unsaved),
      onPoint: hear,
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
    const disconnect = connect(host.point);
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
      disconnect();
      host.close();
      hostRef.current = null;
      setTaking(null);
    };
  }, [frameKey, opened, personId, personName, app.name, locale, router, connect, hear]);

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
      className={cn("relative flex min-h-0 flex-col gap-3 overflow-hidden rounded-2xl", className)}
    >
      {newer ? <NewerVersion onOpen={openNewer} /> : null}
      <ChangedVersion app={app} quiet={newer || earlier !== null} />
      <PointBar pointing={pointing} marks={marks} />
      {failed ? (
        <div className="flex h-full items-center justify-center p-4">
          <LoadError message={t("apps.openFailed")} onRetry={again} />
        </div>
      ) : frameKey && opened && start ? (
        <div className="relative flex min-h-0 flex-1 flex-col">
          <iframe
            ref={frame}
            key={frameKey}
            title={app.title}
            src={`${SERVER_URL}${opened.url}?scheme=${start.scheme}&page=${encodeURIComponent(start.page)}`}
            sandbox={APP_SANDBOX}
            // `*`, because Safari's engine never matches a sandboxed frame against the default `src`.
            allow="fullscreen *; clipboard-write"
            referrerPolicy="no-referrer"
            className="block min-h-0 w-full flex-1 border-0 bg-transparent"
          />
          {marks ? <CornerPins marks={marks} list={marks.marks} className="top-2" /> : null}
        </div>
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
