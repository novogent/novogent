import type { BotAvatar, BotMakeStep, BotSaved } from "@novogent/api/schemas/bots";
import { joinList, useLanguage, useTranslation } from "@novogent/i18n";
import { ORPCError } from "@orpc/client";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useRef, useState } from "react";

import {
  blankBotDraft,
  type BotDraft,
  botDraftFromTemplate,
  botDraftReady,
  draftAvatar,
  freeHue,
  newBotInput,
  profileNameFor,
} from "../index.ts";
import type { RosterState } from "../react/use-roster.ts";
import { useApi } from "./api.ts";
import { type HomeChoiceState, usePlacement } from "./bots-home.ts";
import { useMaking } from "./setup-making.ts";

/** What of a ready-made Bot the person keeps: the routines turned off, and its first task. */
export interface KeptParts {
  off: ReadonlySet<string>;
  firstTask: boolean;
}

export const EVERY_PART: KeptParts = { off: new Set(), firstTask: true };

/** The Bot being made, as the screen draws it before Hermes has it. */
export interface MakingFace {
  name: string;
  botId: string;
  hue: number;
  look: BotAvatar | null;
  image: string | null;
}

/** The start that begins with nothing filled in; any other names a ready-made Bot. */
export const FROM_SCRATCH = "scratch";

/** The born face plays its moment before the chat opens. */
const CEREMONY_MS = 1000;

/**
 * Making a Bot: from a ready-made one, from scratch or by chat. `start` is where the screen opened;
 * without it the ready-made Bots show. `born` hears the Bot was made, and `open` opens its chat
 * after its moment.
 */
export function useNewBot({
  roster,
  choice,
  start,
  busy,
  born,
  open,
}: {
  roster: RosterState;
  choice: HomeChoiceState;
  start: string | undefined;
  /** Something else on the screen is at work, so nothing is made now. */
  busy: boolean;
  born?: () => void;
  open: (botId: string) => void;
}) {
  const { t, i18n } = useTranslation();
  const language = useLanguage();
  const { client, orpc, tell } = useApi();
  const queryClient = useQueryClient();
  const pending = usePlacement();
  const { home, takenProfiles } = choice;
  const takenNames = useMemo(() => roster.rows.map(({ bot }) => bot.name), [roster.rows]);

  const catalog = useQuery({
    ...orpc.templates.catalog.queryOptions({ input: { language } }),
    // A ready-made Bot brings routines and files with it, so only an owner starts from one.
    enabled: roster.owner,
    staleTime: Number.POSITIVE_INFINITY,
    meta: { ownErrorState: true },
  });
  const roles = catalog.data?.roles;
  const scratch = start === FROM_SCRATCH;
  // A `start` no ready-made Bot has (an old link) shows the grid once the list is in.
  const picked = scratch ? undefined : start;
  const offered = roles?.some((role) => role.id === picked) === true;
  const opened = useQuery({
    ...orpc.templates.role.queryOptions({ input: { id: picked ?? "", language } }),
    enabled: offered,
    staleTime: Number.POSITIVE_INFINITY,
    meta: { ownErrorState: true },
  });
  const role = offered ? opened.data : undefined;
  const editing = scratch || (roster.owner && picked !== undefined && (offered || !roles));
  // A colour no Bot here wears yet, for a Bot started from scratch.
  const hue = useMemo(() => freeHue(roster.rows.map(({ bot }) => bot)), [roster.rows]);

  const [draft, setDraft] = useState<BotDraft>(() => blankBotDraft(hue));
  const [kept, setKept] = useState<KeptParts>(EVERY_PART);
  const [failure, setFailure] = useState<"taken" | "container" | "failed" | null>(null);
  const { making, make } = useMaking<MakingFace, BotMakeStep, BotSaved>();
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  // Each way into the editor starts from its own draft. A ready-made Bot's name is the first one
  // free here, so its draft waits for the Bots as well as for the role.
  const [openedFrom, setOpenedFrom] = useState<string | undefined>(undefined);
  const filled = choice.available && (scratch || role !== undefined);
  if (filled && openedFrom !== start) {
    setOpenedFrom(start);
    setFailure(null);
    setKept(EVERY_PART);
    setDraft(role ? botDraftFromTemplate(role, takenNames) : blankBotDraft(hue));
  }

  const futureProfile = profileNameFor(draft.name.trim() || "new", takenProfiles);
  const name = draft.name.trim();
  const ready = botDraftReady(draft) && !busy;

  /** The new Bot's moment, then its chat. */
  const openMade = (saved: BotSaved) => {
    pending.clear();
    born?.();
    void queryClient.invalidateQueries();
    timers.current.push(setTimeout(() => open(saved.bot.id), CEREMONY_MS));
  };

  /** A Bot made by chat names itself in its chat; until then it wears this name and a free colour. */
  const createByChat = async () => {
    if (!choice.available || making || busy) return;
    const label = t("botEditor.byChatName");
    const first = pending.take(`${home}:chat`, {
      name: label,
      hue,
      profileName: profileNameFor(label, takenProfiles),
    });
    try {
      const saved = await make(
        { name: first.name, botId: first.profileName, hue: first.hue, look: null, image: null },
        (signal) => client.botAdmin.createByChat({ home, ...first }, { signal }),
      );
      if (saved) openMade(saved);
    } catch (error) {
      pending.failed(error);
      void queryClient.invalidateQueries({ queryKey: orpc.bots.list.key() });
      const contained = error instanceof ORPCError && error.code === "NO_CONTAINER";
      tell({
        tone: "error",
        text: t(contained ? "botEditor.noContainer" : "botEditor.byChatFailed"),
      });
    }
  };

  const create = async () => {
    if (!choice.available || !ready || making) return;
    setFailure(null);
    const { profileName } = pending.take(JSON.stringify([home, start, name]), {
      name,
      hue: draft.hue,
      profileName: futureProfile,
    });
    try {
      const saved = await make(
        {
          name: name || t("botEditor.newTitle"),
          botId: profileName,
          hue: draft.hue,
          look: draftAvatar(draft.avatar, profileName),
          image: draft.image,
        },
        (signal) => {
          const input = { ...newBotInput(draft), home, profileName };
          if (!role) return client.botAdmin.create(input, { signal });
          const routines = role.routines.map(({ id }) => id).filter((id) => !kept.off.has(id));
          return client.templates.addBot(
            { ...input, template: role.id, language, routines, firstTask: kept.firstTask },
            { signal },
          );
        },
      );
      if (!saved) return;
      if (saved.missed) {
        const parts = joinList(saved.missed, i18n.language);
        tell({ tone: "error", text: t("botEditor.missed", { name: saved.bot.name, parts }) });
      }
      if (saved.look === "unavailable")
        tell({ text: t("botEditor.lookUnavailable", { name: saved.bot.name }) });
      openMade(saved);
    } catch (error) {
      void queryClient.invalidateQueries({ queryKey: orpc.bots.list.key() });
      pending.failed(error);
      const code = error instanceof ORPCError ? error.code : undefined;
      setFailure(code === "CONFLICT" ? "taken" : code === "NO_CONTAINER" ? "container" : "failed");
    }
  };

  return {
    takenNames,
    /** The ready-made Bots; undefined while they load. */
    roles,
    catalog,
    /** The ready-made Bot the editor opened from. */
    role,
    /** The editor shows, or waits for its first draft while not `filled`. */
    editing,
    filled,
    openFailed: catalog.isError || opened.isError,
    openAgain: () => void (catalog.isError ? catalog.refetch() : opened.refetch()),
    draft,
    setDraft,
    kept,
    setKept,
    /** The id the Bot will get, whose face the preview shows. */
    futureProfile,
    ready,
    /** Why the last try made nothing, in words. */
    failure:
      failure === "taken"
        ? t("botEditor.createTaken")
        : failure === "container"
          ? t("botEditor.noContainer")
          : failure
            ? t("botEditor.createFailed", { name: name || t("botEditor.newTitle") })
            : null,
    clearFailure: () => setFailure(null),
    making,
    create,
    createByChat,
  };
}
