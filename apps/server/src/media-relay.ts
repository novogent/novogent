import { followAccess } from "@novogent/auth/bot-access";
import { accessFor } from "@novogent/api/access/access";
import { requireScreen } from "@novogent/api/access/reach";
import { screenOwner } from "@novogent/api/company/computer-actions";
import {
  MEDIA_BACKLOG,
  type MediaPort,
  type MediaView,
  type MediaSink,
} from "@novogent/api/company/media";
import { mediaPort } from "@novogent/api/company/media-host";
import { locateProfile } from "@novogent/api/company/profile-dispatch";
import { speechWordsOf } from "@novogent/api/company/speech-words";
import { LIVE_CLOSE as CLOSE } from "@novogent/api/schemas/computer";
import { voiceSocketInSchema, type VoiceSocketIn } from "@novogent/api/schemas/voice";
import type { WebSocket } from "ws";

import { watchSocket, type SocketPerson } from "./sockets";

export function relayMedia(
  browser: WebSocket,
  person: SocketPerson,
  botId: string,
  viewer?: string,
) {
  const owner = screenOwner(botId, person.userId, { session: person.session.session.id });
  const pending: (Uint8Array | VoiceSocketIn)[] = [];
  let bytes = 0;
  let port: MediaPort | undefined;
  let verify: (() => Promise<unknown>) | undefined;
  const controller = new AbortController();
  const { signal } = controller;
  // A screen and a call are a conversation with the Bot, so both end with the right to have one.
  const permitted = async () => {
    const access = await accessFor(person.server, person.userId);
    if (viewer) await requireScreen(person.server.db, access, botId);
    else access.require(botId, "message");
  };
  const check = () => {
    void Promise.all([permitted(), verify?.()]).catch(() => finish(CLOSE.dropped, false));
  };
  const unwatch = watchSocket(browser, person, {
    signedOut: () => finish(CLOSE.signedOut, true),
    gone: () => finish(CLOSE.dropped, false),
    checked: check,
  });
  const unbind = person.server.installations?.followConnections(check);
  const unfollow = followAccess(person.server.db, check);
  let ended = false;
  function finish(code: number, clean: boolean) {
    if (ended) return;
    ended = true;
    unwatch();
    unbind?.();
    unfollow();
    pending.length = 0;
    port?.close(clean);
    controller.abort();
    if (browser.readyState === browser.OPEN)
      browser.close(
        code === 1000 || code === 1003 || code === 1009 || (code >= 4000 && code <= 4999)
          ? code
          : CLOSE.dropped,
      );
  }
  const sink: MediaSink = {
    end: (code) => finish(code, false),
    send: (frame) => {
      if (ended || browser.readyState !== browser.OPEN) return;
      if (browser.bufferedAmount > MEDIA_BACKLOG) return finish(CLOSE.dropped, false);
      if (frame instanceof Uint8Array) browser.send(frame, { binary: true });
      else browser.send(JSON.stringify(frame));
    },
  };
  browser.on("close", (code) => finish(code, code === 1000 || code === 1001));
  browser.on("error", () => finish(CLOSE.dropped, false));
  browser.on("message", (data, binary) => {
    if (ended) return;
    let message: VoiceSocketIn | Uint8Array;
    if (binary)
      message = Array.isArray(data)
        ? Buffer.concat(data)
        : data instanceof ArrayBuffer
          ? new Uint8Array(data)
          : data;
    else {
      if (viewer) return finish(1003, false);
      try {
        message = voiceSocketInSchema.parse(JSON.parse(String(data)));
      } catch {
        return finish(1003, false);
      }
    }
    if (port) return port.write(message);
    bytes += message instanceof Uint8Array ? message.length : Buffer.byteLength(String(data));
    if (bytes > MEDIA_BACKLOG || pending.length >= 512) return finish(1009, false);
    pending.push(message);
  });
  const open = async () => {
    await permitted();
    const bound = await locateProfile(person.server, botId);
    const view: MediaView = viewer
      ? { kind: "screen", owner, viewer }
      : { kind: "voice", owner, words: await speechWordsOf(person.server.db, person.userId) };
    if (ended) return;
    verify = bound.verify;
    const opened =
      bound.kind === "local"
        ? await mediaPort(bound.hub, bound.bot.profile.name, view, sink, signal)
        : bound.home.openMedia(bound.bot, view, sink);
    if (ended) return opened.close(false);
    port = opened;
    for (const input of pending.splice(0)) {
      if (ended) break;
      opened.write(input);
    }
    await bound.verify();
  };
  void open().catch(() => finish(CLOSE.dropped, false));
}
