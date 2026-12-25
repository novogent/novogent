import type { AppSummary, OpenApp } from "@novogent/api/schemas/apps";
import {
  type AppCapture,
  type AppHostMessage,
  appCarrier,
  appStorage,
  carrierPost,
  createAppHost,
  followAppRecords,
  readCarrier,
} from "@novogent/core";
import { useOpenedApp } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { LoadError } from "@novogent/ui-native/components/states";
import { uuid } from "expo";
import { File as StoredFile } from "expo-file-system";
import { useEffect, useRef, useState } from "react";
import { View } from "react-native";

import {
  IsolatedFrame,
  type IsolatedFrameHandle,
  pageFontFaces,
  useFrameTheme,
} from "@/components/chat/live-frame";
import { useShare } from "@/components/files/shared";
import { go, type Path, swap } from "@/lib/go";
import { useSession } from "@/lib/session";
import { removeTemporary } from "@/lib/temporary-files";
import { LocalFile, useUploadClient } from "@/lib/upload";

import { CaptureSheet } from "./capture";
import { carryFile, receiveFile } from "./carry";
import { NewerVersion } from "./versions";

/** One opening of an app: the page that holds its frame, and what that page was made from. */
interface Opening {
  key: string;
  opened: OpenApp;
  origin: string;
  /** Marks the carrier's messages. The app's page never sees it. */
  token: string;
  html: string;
  broken: boolean;
}

/** A photo or a recording an app waits for. */
interface Taking {
  id: number;
  kind: AppCapture;
  done: (file: File | null) => void;
}

const needsPress = () =>
  Object.assign(new Error("Call capture from a press, such as a button's click."), {
    code: "NEEDS_PRESS",
  });

/**
 * A company app open (ADR-028) at one of its pages (`""` for its home): its page in a sandboxed
 * frame inside a page of Novogent's own (`appCarrier`), and the host that answers the page's bridge
 * as the person looking at it. `earlier` draws a version before the newest, which only reads.
 * `onPage` keeps the app's moves between its pages where it is drawn; without it the address follows
 * them. `onLeave` takes the person to another page, for a frame that stands over the pages.
 */
export function AppFrame({
  app,
  page,
  earlier = null,
  onPage,
  onLeave = go,
}: {
  app: AppSummary;
  page: string;
  earlier?: string | null;
  onPage?: (page: string) => void;
  onLeave?: (path: Path) => void;
}) {
  const { t, i18n } = useTranslation();
  const locale = i18n.resolvedLanguage ?? i18n.language;
  const { client, workspace, person, storage } = useSession();
  const uploads = useUploadClient();
  const share = useShare();
  const theme = useFrameTheme();
  const { opened, failed, asking, again, typed, newer, openNewer } = useOpenedApp(
    app,
    earlier,
    person.id,
  );
  const frame = useRef<IsolatedFrameHandle>(null);
  const host = useRef<ReturnType<typeof createAppHost> | null>(null);
  /** The files of uploads on their way, by the page's number for each. */
  const sending = useRef(new Map<number, string>());
  /** The last file the page asked to save, until the share sheet has it. */
  const saving = useRef<string | null>(null);
  const [taking, setTaking] = useState<Taking | null>(null);

  // The address, the scheme and the page an opening starts with stay: the bridge carries later ones,
  // so neither another network nor the dark reloads the app and what the person wrote in it.
  const [opening, setOpening] = useState<Opening | null>(null);
  const key = opened ? JSON.stringify([opened.grant, locale, person.id, person.name]) : null;
  if (opened && key && opening?.key !== key && !asking) {
    const token = uuid.v4();
    const { origin } = workspace;
    const search = { scheme: theme.scheme, page };
    setOpening({
      key,
      opened,
      origin,
      token,
      html: appCarrier({ origin, url: opened.url, search, title: app.title, token }),
      broken: false,
    });
  }

  // The host outlives a move between pages, so it asks here for what moves then.
  const moves = useRef({ onPage, onLeave, typed });
  useEffect(() => {
    moves.current = { onPage, onLeave, typed };
  });

  /** Ends what the last page began, before another starts and as the frame goes. */
  const end = useRef(() => {
    host.current?.close();
    host.current = null;
    sending.current.clear();
    if (saving.current) removeTemporary(saving.current);
    saving.current = null;
    setTaking(null);
  });
  useEffect(() => {
    const ended = end.current;
    return () => ended();
  }, [opening?.key]);
  useEffect(() => host.current?.setTheme(theme), [theme]);
  useEffect(() => host.current?.setPage(page), [page]);

  const begin = ({ opened: started, token }: Opening) => {
    end.current();
    const post = async (message: AppHostMessage) => {
      const deliver = (next: AppHostMessage, file?: Awaited<ReturnType<typeof carryFile>>) =>
        frame.current?.post(carrierPost(token, next, file));
      if (message.type !== "novogent:result") return deliver(message);
      const sent = sending.current.get(message.id);
      if (sent) removeTemporary(sent);
      sending.current.delete(message.id);
      if (!message.ok || !(message.value instanceof Blob)) return deliver(message);
      try {
        const file = await carryFile(message.value);
        if (host.current === made) deliver({ ...message, value: null }, file);
      } catch {
        const error = { code: "INTERNAL_SERVER_ERROR", message: "The file could not be read." };
        if (host.current === made)
          deliver({ type: message.type, id: message.id, ok: false, error });
      }
    };
    const pressed = async (what: string, title?: string) =>
      (await frame.current?.pressed(what, title)) ?? false;
    const made = createAppHost({
      client: uploads,
      app: { ...started, name: app.name },
      person: { id: person.id, name: person.name },
      locale,
      page,
      post: (message) => void post(message),
      pressed: (what) =>
        pressed(what, t(what.startsWith("/") ? "phone.cards.frameOpens" : "phone.apps.saves")),
      pressedInside: (prompt) => pressed(prompt, t("phone.cards.frameSends")),
      navigate: (to) => moves.current.onLeave(to as Path),
      openPage: (next, replace) => {
        if (moves.current.onPage) return moves.current.onPage(next);
        (replace ? swap : go)(next ? `/apps/${app.name}/${next}` : `/apps/${app.name}`);
      },
      storage: appStorage(() => storage, person.id, app.name),
      fonts: () => pageFontFaces(started.fonts),
      followRecords: (onChange) => followAppRecords(client, app.name, onChange),
      typed: (unsaved) => moves.current.typed(unsaved),
      capture: async (kind) => {
        if (!(await pressed(t(`apps.capture.${kind}`)))) throw needsPress();
        return new Promise((resolve) => setTaking({ id: Date.now(), kind, done: resolve }));
      },
      save: (name, file) => {
        if (!(file instanceof LocalFile)) return;
        saving.current = null;
        const move = (target: StoredFile) => new StoredFile(file.uri).move(target);
        share.mutate([{ name, save: move }]);
      },
    });
    host.current = made;
    made.setTheme(theme);
    made.receive({ type: "novogent:ready" });
  };

  const onMessage = async (text: string) => {
    const said = opening ? readCarrier(text, opening.token) : null;
    if (!opening || !said) return;
    if (said.kind === "broken") {
      end.current();
      setOpening({ ...opening, broken: true });
      return;
    }
    const { message, file } = said;
    if (message.type === "novogent:ready") return begin(opening);
    const to = host.current;
    if (!to) return;
    if (!file) return to.receive(message);
    const saves = message.type === "novogent:save";
    if (!saves && (message.type !== "novogent:upload" || typeof message.id !== "number")) return;
    const local = await receiveFile(file.name, file).catch(() => null);
    if (!local) return;
    if (host.current !== to) return removeTemporary(local.uri);
    if (saves) {
      if (saving.current) removeTemporary(saving.current);
      saving.current = local.uri;
    } else sending.current.set(Number(message.id), local.uri);
    to.receive({ ...message, file: local });
  };

  const isBroken = failed || opening?.broken === true;
  const drawn = opening && opening.key === key ? opening : null;
  return (
    <View testID={`app-frame-${app.name}`} className="min-h-0 flex-1 px-4">
      {newer ? <NewerVersion onOpen={openNewer} /> : null}
      {isBroken ? (
        <View className="flex-1 justify-center">
          <LoadError
            message={t("apps.openFailed")}
            onRetry={() => {
              setOpening(null);
              again();
            }}
          />
        </View>
      ) : drawn ? (
        <View className="flex-1 overflow-hidden rounded-2xl">
          <IsolatedFrame
            key={drawn.key}
            ref={frame}
            html={drawn.html}
            origin={drawn.origin}
            title={app.title}
            onMessage={(text) => void onMessage(text)}
            onError={() => setOpening({ ...drawn, broken: true })}
          />
        </View>
      ) : (
        <View
          accessible
          accessibilityLabel={t("apps.opening", { app: app.title })}
          accessibilityState={{ busy: true }}
          className="flex-1 rounded-2xl bg-fill-1"
        />
      )}
      {taking ? (
        <CaptureSheet
          key={taking.id}
          kind={taking.kind}
          app={app.title}
          onDone={taking.done}
          onGone={() => setTaking(null)}
        />
      ) : null}
    </View>
  );
}
