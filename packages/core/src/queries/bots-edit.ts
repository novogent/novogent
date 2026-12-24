import type { BotDetails } from "@novogent/api/schemas/bots";
import type { AvatarExpression } from "@novogent/avatar";
import { useTranslation } from "@novogent/i18n";
import { type BotFaceState, hueForBot } from "@novogent/tokens";
import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useRef, useState } from "react";

import {
  type BotDraft,
  botDraftChanged,
  botDraftFromDetails,
  botDraftReady,
  editedBotInput,
  isRefused,
} from "../index.ts";
import { useApi } from "./api.ts";

export type BotEdit = ReturnType<typeof useBotEdit>;

/**
 * The Bot's look and what it is told as the page edits them: the draft over the Bot as it is saved,
 * whether anything changed, and the save, which reads every list again so the Bot shows its new
 * self everywhere.
 */
export function useBotEdit(details: BotDetails) {
  const { t } = useTranslation();
  const { client, tell } = useApi();
  const queryClient = useQueryClient();
  const original = useMemo(() => botDraftFromDetails(details, hueForBot(details.bot)), [details]);
  const [edited, setEdited] = useState<BotDraft | null>(null);
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState<"lost" | "failed" | null>(null);
  const draft = edited ?? original;
  const changed = edited !== null && botDraftChanged(edited, original);
  const ready = botDraftReady(draft, original);

  const save = async () => {
    if (!changed || !ready || saving) return;
    setSaving(true);
    setFailed(null);
    try {
      const saved = await client.botAdmin.update({
        botId: details.bot.id,
        ...editedBotInput(draft, original),
      });
      if (saved.look === "unavailable")
        tell({ text: t("botEditor.lookUnavailable", { name: saved.bot.name }) });
      else tell({ tone: "success", text: t("botEditor.saved") });
      await queryClient.invalidateQueries();
      setEdited(null);
    } catch (error) {
      setFailed(isRefused(error) ? "lost" : "failed");
    } finally {
      setSaving(false);
    }
  };

  const discard = () => {
    setEdited(null);
    setFailed(null);
  };

  return { draft, original, change: setEdited, changed, ready, saving, failed, save, discard };
}

const SETTLE_MS = 650;
const HOP_MS = 900;

/**
 * The face an editor previews: it changes once a typed name settles, with a hop, not on every
 * keystroke, and works while the Bot is saved.
 */
export function useEditedFace(faceId: string, busy: boolean) {
  const [hop, setHop] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  const playDone = () => {
    setHop(true);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setHop(false), HOP_MS);
  };
  const [settled, setSettled] = useState(faceId);
  useEffect(() => {
    if (faceId === settled) return;
    const wait = setTimeout(
      () => {
        setSettled(faceId);
        if (!busy) playDone();
      },
      busy ? 0 : SETTLE_MS,
    );
    return () => clearTimeout(wait);
  }, [faceId, settled, busy]);
  const state: BotFaceState = busy ? "working" : hop ? "done" : "idle";
  return { settled, state, playDone };
}

/** How long the preview listens or speaks when that is what a person asked to see. */
const VOICE_MS = 4200;

/**
 * What the look editor's face plays when a person asks to see it. Listening and speaking need a
 * voice, which only the Bot's state brings, so they are its `state` for a while.
 */
export function useFacePreview() {
  const [playing, setPlaying] = useState<{ expression: AvatarExpression } | null>(null);
  const [talking, setTalking] = useState<BotFaceState | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  const talk = (state: "listening" | "speaking") => {
    clearTimeout(timer.current);
    setTalking(state);
    timer.current = setTimeout(() => setTalking(null), VOICE_MS);
  };
  const state: BotFaceState = talking ?? "idle";
  return {
    state,
    playing,
    talk,
    play: (expression: AvatarExpression) => {
      if (expression === "listening" || expression === "speaking") return talk(expression);
      clearTimeout(timer.current);
      setTalking(null);
      setPlaying({ expression });
    },
  };
}

/** Steps through `items` every `ms` while `active`, which is false where motion is unwanted. */
export function useRotating<T>(items: readonly T[], ms: number, active: boolean): T | undefined {
  const [index, setIndex] = useState(0);
  useEffect(() => {
    if (!active || items.length < 2) return;
    const timer = setInterval(() => setIndex((i) => (i + 1) % items.length), ms);
    return () => clearInterval(timer);
  }, [items, ms, active]);
  return items[index % Math.max(1, items.length)];
}
