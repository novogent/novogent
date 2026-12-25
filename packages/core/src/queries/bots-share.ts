import type {
  PrivateChoice,
  TemplateShare,
  TemplateSources,
} from "@novogent/api/schemas/templates";
import { joinList, useLanguage, useTranslation } from "@novogent/i18n";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo, useState } from "react";

import { dateFormat, templateLink } from "../index.ts";
import { useApi } from "./api.ts";
import { toggled } from "./group-people.ts";
import { choicesOf, useReplacedWords, useShareReview } from "./share-review.ts";

/** What a Bot can share as a template: its instructions, know-how and routines. */
export function useTemplateSources(botId: string) {
  const { orpc } = useApi();
  return useQuery({
    ...orpc.templates.sources.queryOptions({ input: { botId } }),
    meta: { ownErrorState: true },
  });
}

/** The parts of a Bot the person shares, everything at first, and the link that carries them. */
export function useTemplateShare({
  botId,
  sources,
  origin,
  reviews = false,
}: {
  botId: string;
  sources: TemplateSources;
  /** The address of the server as others reach it. */
  origin: string;
  /** Whether the screen shows `review`; without it a Bot with private details is not shared. */
  reviews?: boolean;
}) {
  const { t } = useTranslation();
  const language = useLanguage();
  const { client, orpc, tell } = useApi();
  const queryClient = useQueryClient();
  const [instructions, setInstructions] = useState(sources.instructions);
  const [skills, setSkills] = useState<ReadonlySet<string>>(
    () => new Set(sources.skills.map((skill) => skill.name)),
  );
  const [routines, setRoutines] = useState<ReadonlySet<string>>(
    () => new Set(sources.routines.map((routine) => routine.id)),
  );
  const [link, setLink] = useState<string | null>(null);
  const parts = {
    botId,
    language,
    instructions,
    skills: [...skills],
    routines: [...routines],
  };
  const review = useShareReview();
  const share = useMutation({
    mutationFn: (details: PrivateChoice[]) => client.templates.share({ ...parts, details }),
    onSuccess: ({ token }) => {
      setLink(templateLink(origin, token));
      review.clear();
      void queryClient.invalidateQueries({ queryKey: orpc.templates.shares.key() });
    },
    onError: (error) => {
      if (!review.outOfDate(error)) {
        tell({ tone: "error", text: t("botEditor.share.failed") });
        return;
      }
      tell({ tone: "error", text: t("botEditor.share.review.changed") });
      review.search(parts);
    },
  });
  return {
    instructions,
    setInstructions,
    skills,
    toggleSkill: (name: string) => setSkills((was) => toggled(was, name)),
    routines,
    toggleRoutine: (id: string) => setRoutines((was) => toggled(was, id)),
    /** The private details found in the picked parts, once `share` met some. */
    finds: review.finds,
    changeFind: review.change,
    /** Back to the parts, which may be picked again. */
    leaveReview: review.clear,
    /** At least one part is picked. */
    picked: instructions || skills.size + routines.size > 0,
    /** The link made, which only this answer carries. */
    link,
    busy: share.isPending || review.searching,
    /** Searches the picked parts, and makes the link when there is nothing to ask about. */
    share: () =>
      review.search(parts, (found) => {
        if (!found) share.mutate([]);
        else if (!reviews) tell({ tone: "error", text: t("botEditor.share.review.elsewhere") });
      }),
    /** Makes the link with each find as the person left it. */
    shareReviewed: () => share.mutate(choicesOf(review.finds ?? [])),
  };
}

/** The open links of a Bot, each with what it carries and who shared it, and the way to stop one. */
export function useOpenShares(botId: string) {
  const { t, i18n } = useTranslation();
  const { client, orpc, tell } = useApi();
  const queryClient = useQueryClient();
  const shares = useQuery({
    ...orpc.templates.shares.queryOptions({ input: { botId } }),
    meta: { ownErrorState: true },
  });
  const day = useMemo(() => dateFormat(i18n.language, { dateStyle: "medium" }), [i18n.language]);
  const stop = useMutation({
    mutationFn: (id: string) => client.templates.stop({ id }),
    onSuccess: () => {
      tell({ text: t("botEditor.share.stopped") });
      void queryClient.invalidateQueries({ queryKey: orpc.templates.shares.key() });
    },
    onError: () => tell({ tone: "error", text: t("botEditor.share.stopFailed") }),
  });
  const replaced = useReplacedWords();
  const parts = (share: TemplateShare) =>
    joinList(
      [
        share.instructions ? t("botEditor.share.partInstructions") : null,
        share.skills.length > 0
          ? t("botEditor.share.partSkills", { count: share.skills.length })
          : null,
        share.routines.length > 0
          ? t("botEditor.share.partRoutines", { count: share.routines.length })
          : null,
      ].filter((each) => each !== null),
      i18n.language,
    );
  return {
    shares: (shares.data ?? []).map((share) => {
      const when = day.format(share.createdAt);
      const by = share.sharedBy
        ? t("botEditor.share.sharedBy", { name: share.sharedBy, when })
        : t("botEditor.share.sharedWhen", { when });
      const what = replaced(share.replaced);
      return {
        id: share.id,
        parts: parts(share),
        by: what ? `${by}. ${t("botEditor.share.review.replaced", { what })}` : by,
      };
    }),
    stopping: stop.isPending,
    stop: (id: string) => stop.mutate(id),
  };
}
