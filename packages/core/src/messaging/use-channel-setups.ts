import type { AppRouterClient } from "@novogent/api/routers/index";
import type {
  ChannelSetups,
  TELEGRAM_START_ERRORS,
  WhatsAppLink,
  WhatsAppMode,
} from "@novogent/api/schemas/messaging";
import { useCallback, useEffect, useRef, useState } from "react";

import { effectiveTelegram, effectiveWhatsApp, telegramActive, whatsAppActive } from "./words.ts";

const POLL_MS = 1500;
const BLIP_MAX_MS = 15_000;

/** A Telegram code being asked for, or one Hermes could not make, before the server has a setup. */
export type TelegramAsking =
  | { phase: "asking" }
  | { phase: "refused"; reason: (typeof TELEGRAM_START_ERRORS)[number] };

export interface ChannelSetupsState {
  /** The server's setups; null until the first read. */
  setups: ChannelSetups | null;
  telegramAsking: TelegramAsking | null;
  failed: boolean;
  startTelegram: (name: string) => Promise<void>;
  cancelTelegram: () => void;
  startWhatsApp: (mode: WhatsAppMode, fresh?: boolean) => Promise<void>;
  cancelWhatsApp: () => void;
  /** Reads the setups again now (after a change made elsewhere). */
  refresh: () => void;
}

/**
 * A Bot's Telegram setup and WhatsApp link as one screen follows them: read closely while one is
 * under way and left alone once settled. The server sees both through; this screen only watches.
 * Leaving the screen lets a WhatsApp code go (nobody can scan a code nobody looks at), while a
 * Telegram setup carries on, since the person finishes it on their phone.
 */
export function useChannelSetups({
  client,
  botId,
  enabled = true,
  onDone,
}: {
  client: AppRouterClient;
  botId: string;
  /** False for a person who may not set channels up: nothing is read. */
  enabled?: boolean;
  /** Runs when a setup finishes, so the screen reads the channels again. */
  onDone?: () => void;
}): ChannelSetupsState {
  const [setups, setSetups] = useState<ChannelSetups | null>(null);
  const [telegramAsking, setTelegramAsking] = useState<TelegramAsking | null>(null);
  const [failed, setFailed] = useState(false);
  const [wake, setWake] = useState(0);
  const latest = useRef<ChannelSetups | null>(null);
  const writing = useRef(false);
  const revision = useRef(0);
  const done = useRef(onDone);
  done.current = onDone;

  const accept = useCallback((next: ChannelSetups) => {
    const before = latest.current;
    latest.current = next;
    setSetups(next);
    const finished = (was: string | undefined, now: string | undefined) =>
      now === "done" && was !== undefined && was !== "done";
    if (
      finished(before?.telegram?.phase, next.telegram?.phase) ||
      finished(before?.whatsapp?.phase, next.whatsapp?.phase)
    ) {
      done.current?.();
    }
  }, []);

  useEffect(() => {
    if (!enabled || writing.current) return;
    const observed = revision.current;
    let stopped = false;
    const stale = () => stopped || observed !== revision.current;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let blips = 0;
    const look = async () => {
      if (stale()) return;
      try {
        const next = await client.messaging.setups({ botId, watching: true });
        if (stale()) return;
        blips = 0;
        setFailed(false);
        accept(next);
        if (telegramActive(next.telegram) || whatsAppActive(next.whatsapp)) {
          timer = setTimeout(() => void look(), POLL_MS);
        }
      } catch {
        if (stale()) return;
        blips += 1;
        setFailed(true);
        timer = setTimeout(() => void look(), Math.min(BLIP_MAX_MS, POLL_MS * 2 ** blips));
      }
    };
    void look();
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [client, botId, enabled, wake, accept]);

  // Leaving the screen stops a WhatsApp code; a link already saving finishes regardless.
  useEffect(
    () => () => {
      const link = latest.current?.whatsapp;
      if (!writing.current && link && whatsAppActive(link) && link.phase !== "saving") {
        void client.messaging.whatsAppCancel({ botId }).catch(() => undefined);
      }
    },
    [client, botId],
  );

  const refresh = useCallback(() => setWake((n) => n + 1), []);

  // A read started before this change cannot confirm it. If the reply is lost, the only retry
  // offered is to read the setup again. Never replay the start or cancellation.
  const change = useCallback(
    async (write: () => Promise<void>) => {
      if (!enabled || writing.current || failed) return;
      writing.current = true;
      revision.current++;
      try {
        await write();
        refresh();
      } catch {
        latest.current = null;
        setSetups(null);
        setTelegramAsking(null);
        setFailed(true);
      } finally {
        writing.current = false;
      }
    },
    [enabled, failed, refresh],
  );

  const startTelegram = useCallback(
    (name: string) =>
      change(async () => {
        setTelegramAsking({ phase: "asking" });
        const result = await client.messaging.telegramStart({ botId, name });
        if (!result.ok) {
          setTelegramAsking({ phase: "refused", reason: result.reason });
          return;
        }
        setTelegramAsking(null);
        accept({ telegram: result.setup, whatsapp: latest.current?.whatsapp ?? null });
      }),
    [client, botId, accept, change],
  );

  const cancelTelegram = useCallback(() => {
    void change(async () => {
      setTelegramAsking(null);
      await client.messaging.telegramCancel({ botId });
      accept({ telegram: null, whatsapp: latest.current?.whatsapp ?? null });
    });
  }, [client, botId, accept, change]);

  const startWhatsApp = useCallback(
    (mode: WhatsAppMode, fresh = false) =>
      change(async () => {
        const starting: WhatsAppLink = {
          phase: "starting",
          mode,
          qr: null,
          expiresAt: null,
          account: null,
          failure: null,
          restart: null,
        };
        accept({ telegram: latest.current?.telegram ?? null, whatsapp: starting });
        const link = await client.messaging.whatsAppStart({ botId, mode, fresh });
        accept({ telegram: latest.current?.telegram ?? null, whatsapp: link });
      }),
    [client, botId, accept, change],
  );

  const cancelWhatsApp = useCallback(() => {
    void change(async () => {
      await client.messaging.whatsAppCancel({ botId });
      accept({ telegram: latest.current?.telegram ?? null, whatsapp: null });
    });
  }, [client, botId, accept, change]);

  const now = Date.now();
  const shown =
    enabled && !failed && setups
      ? {
          telegram: setups.telegram && effectiveTelegram(setups.telegram, now),
          whatsapp: setups.whatsapp && effectiveWhatsApp(setups.whatsapp, now),
        }
      : null;

  return {
    setups: shown,
    telegramAsking,
    failed,
    startTelegram,
    cancelTelegram,
    startWhatsApp,
    cancelWhatsApp,
    refresh,
  };
}
