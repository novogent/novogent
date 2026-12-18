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
    if (!enabled) return;
    let stopped = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let blips = 0;
    const look = async () => {
      try {
        const next = await client.messaging.setups({ botId, watching: true });
        if (stopped) return;
        blips = 0;
        setFailed(false);
        accept(next);
        if (telegramActive(next.telegram) || whatsAppActive(next.whatsapp)) {
          timer = setTimeout(() => void look(), POLL_MS);
        }
      } catch {
        if (stopped) return;
        blips += 1;
        setFailed(latest.current === null);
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
      if (link && whatsAppActive(link) && link.phase !== "saving") {
        void client.messaging.whatsAppCancel({ botId }).catch(() => undefined);
      }
    },
    [client, botId],
  );

  const refresh = useCallback(() => setWake((n) => n + 1), []);

  const startTelegram = useCallback(
    async (name: string) => {
      setTelegramAsking({ phase: "asking" });
      try {
        const result = await client.messaging.telegramStart({ botId, name });
        if (!result.ok) {
          setTelegramAsking({ phase: "refused", reason: result.reason });
          return;
        }
        setTelegramAsking(null);
        accept({ telegram: result.setup, whatsapp: latest.current?.whatsapp ?? null });
        refresh();
      } catch {
        setTelegramAsking({ phase: "refused", reason: "unreachable" });
      }
    },
    [client, botId, accept, refresh],
  );

  const cancelTelegram = useCallback(() => {
    setTelegramAsking(null);
    if (latest.current?.telegram) {
      accept({ telegram: null, whatsapp: latest.current.whatsapp });
    }
    void client.messaging.telegramCancel({ botId }).catch(() => undefined);
  }, [client, botId, accept]);

  const startWhatsApp = useCallback(
    async (mode: WhatsAppMode, fresh = false) => {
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
      try {
        const link = await client.messaging.whatsAppStart({ botId, mode, fresh });
        accept({ telegram: latest.current?.telegram ?? null, whatsapp: link });
        refresh();
      } catch {
        // The server holds no link, so reading it again would wipe this failure off the screen.
        accept({
          telegram: latest.current?.telegram ?? null,
          whatsapp: { ...starting, phase: "failed", failure: "unreachable" },
        });
      }
    },
    [client, botId, accept, refresh],
  );

  const cancelWhatsApp = useCallback(() => {
    if (latest.current?.whatsapp) accept({ telegram: latest.current.telegram, whatsapp: null });
    void client.messaging.whatsAppCancel({ botId }).catch(() => undefined);
  }, [client, botId, accept]);

  const now = Date.now();
  const shown = setups && {
    telegram: setups.telegram && effectiveTelegram(setups.telegram, now),
    whatsapp: setups.whatsapp && effectiveWhatsApp(setups.whatsapp, now),
  };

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
