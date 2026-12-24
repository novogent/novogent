import type { SkillDetail, SkillPlace, SkillReaders } from "@novogent/api/schemas/abilities";
import {
  SKILL_DESCRIPTION_MAX,
  type Skill,
  type SkillReader,
  type SkillUse,
} from "@novogent/api/schemas/abilities";
import { useTranslation } from "@novogent/i18n";
import {
  type QueryKey,
  useMutation,
  useQuery,
  useQueryClient,
  type UseQueryResult,
} from "@tanstack/react-query";
import { useState } from "react";

import { countUsed, readableName, skillNameFor } from "../knowledge/index.ts";
import { errorCode } from "../voice/problems.ts";
import { useApi } from "./api.ts";
import { changeCached } from "./change-cached.ts";

/** The Bot page's abilities tile: "12 on", "None yet", or no note while the count is unknown. */
export function useAbilitiesNote(botId: string): { label: string; note?: string } {
  const { t } = useTranslation();
  const { orpc } = useApi();
  const list = useQuery({
    ...orpc.abilities.skills.queryOptions({ input: { botId } }),
    meta: { ownErrorState: true },
  }).data;
  return {
    label: t("abilities.tile"),
    note:
      list === undefined
        ? undefined
        : list.length === 0
          ? t("abilities.tileNone")
          : t("abilities.tileOn", { count: countUsed(list) }),
  };
}

/** Whether the reader is an owner of the installation, once the server has said. */
export function useOwner(): { owner: boolean; known: boolean } {
  const { orpc } = useApi();
  const access = useQuery({ ...orpc.access.status.queryOptions(), meta: { ownErrorState: true } });
  return { owner: access.data?.superadmin === true, known: access.isSuccess };
}

/**
 * Changes an item of a cached list at once and sends the change; a refusal puts the old state back
 * and offers to try again. Returns the names whose change is on its way.
 */
export function useSwitching<T extends { name: string }>(options: {
  queryKey: QueryKey;
  /** Sends the item as the person wants it. */
  send: (next: T) => Promise<unknown>;
  failed: (item: T) => string;
}) {
  const { t } = useTranslation();
  const { tell } = useApi();
  const queryClient = useQueryClient();
  const [pending, setPending] = useState<ReadonlySet<string>>(new Set());

  const put = (next: T) =>
    changeCached<T[]>(queryClient, options.queryKey, (list) =>
      list.map((item) => (item.name === next.name ? next : item)),
    );

  const change = async (item: T, next: T): Promise<void> => {
    setPending((names) => new Set(names).add(item.name));
    await put(next);
    try {
      await options.send(next);
    } catch {
      await put(item);
      tell({
        tone: "error",
        text: options.failed(item),
        action: { label: t("common.retry"), onPress: () => void change(item, next) },
      });
    } finally {
      setPending((names) => {
        const left = new Set(names);
        left.delete(item.name);
        return left;
      });
      void queryClient.invalidateQueries({ queryKey: options.queryKey });
    }
  };

  return { pending, change: (item: T, next: T) => void change(item, next) };
}

/** Reads every Bot's know-how again: one piece of it can be several Bots'. */
function useRereadSkills() {
  const { orpc } = useApi();
  const queryClient = useQueryClient();
  return () =>
    Promise.all(
      [
        orpc.abilities.skills.key(),
        orpc.abilities.skill.key(),
        orpc.abilities.skillReaders.key(),
        orpc.abilities.skillChanges.key(),
      ].map((queryKey) => queryClient.invalidateQueries({ queryKey })),
    );
}

/** Takes a change to a piece of know-how back, and the notice that offers to. */
export function useSkillUndo(botId: string) {
  const { t } = useTranslation();
  const { client, tell } = useApi();
  const reread = useRereadSkills();
  const undo = useMutation({
    mutationFn: ({ id }: { id: string; skill: string }) =>
      client.abilities.undoSkillChange({ botId, id }),
    onSuccess: (_result, { skill }) =>
      tell({
        tone: "success",
        text: t("abilities.changes.undone", { title: readableName(skill) }),
      }),
    onError: (_error, { skill }) =>
      tell({
        tone: "error",
        text: t("abilities.changes.undoFailed", { title: readableName(skill) }),
      }),
    onSettled: reread,
  });
  const offer = (message: string, skill: string, id: string | null) =>
    tell({
      tone: "success",
      text: message,
      action: id
        ? { label: t("abilities.changes.undo"), onPress: () => undo.mutate({ id, skill }) }
        : undefined,
    });
  return { undo, offer };
}

/** The Bot's know-how and its switches. */
export function useBotSkills(botId: string) {
  const { t } = useTranslation();
  const { client, orpc } = useApi();
  const input = { botId };
  const skills = useQuery({
    ...orpc.abilities.skills.queryOptions({ input }),
    meta: { ownErrorState: true },
  });
  const switching = useSwitching<Skill>({
    queryKey: orpc.abilities.skills.queryKey({ input }),
    send: ({ name, use }) => client.abilities.setSkill({ botId, name, use }),
    failed: (skill) => t("abilities.skills.changeFailed", { title: readableName(skill.name) }),
  });
  return {
    skills,
    pending: switching.pending,
    setUse: (skill: Skill, use: SkillUse) => switching.change(skill, { ...skill, use }),
  };
}

/** One piece of know-how with its text, and whether the reader may write it. */
export function useSkillPage(botId: string, skillName: string) {
  const { orpc } = useApi();
  const { skills, setUse } = useBotSkills(botId);
  const skill = skills.data?.find((each) => each.name === skillName);
  const text: UseQueryResult<SkillDetail> = useQuery({
    ...orpc.abilities.skill.queryOptions({ input: { botId, name: skillName } }),
    enabled: skill !== undefined,
    meta: { ownErrorState: true },
  });
  const { owner } = useOwner();
  const place = text.data?.place;
  return {
    skills,
    skill,
    setUse,
    text,
    company: place === "company",
    // A company skill is every reader's instructions, so an owner writes it.
    writable: place === "own" || (place === "company" && owner),
  };
}

/** Removes know-how at one press: the notice after it, and the list of changes, bring it back. */
export function useRemoveSkill({
  botId,
  name,
  skill,
  company,
  onRemoved,
}: {
  botId: string;
  name: string;
  /** Its technical name. */
  skill: string;
  company: boolean;
  onRemoved: () => unknown;
}) {
  const { t } = useTranslation();
  const { client, tell } = useApi();
  const reread = useRereadSkills();
  const { offer } = useSkillUndo(botId);
  const title = readableName(skill);
  return useMutation({
    mutationFn: () => client.abilities.removeSkill({ botId, name: skill }),
    onSuccess: async ({ undo }) => {
      offer(
        t(company ? "abilities.skill.removedForAll" : "abilities.skill.removed", { name, title }),
        skill,
        undo,
      );
      await onRemoved();
    },
    onError: () => tell({ tone: "error", text: t("abilities.skill.removeFailed", { title }) }),
    onSettled: reread,
  });
}

/** The newest changes to a Bot's know-how. */
export function useSkillChanges(botId: string) {
  const { orpc } = useApi();
  return useQuery({
    ...orpc.abilities.skillChanges.queryOptions({ input: { botId } }),
    meta: { ownErrorState: true },
  });
}

/** A file beside a piece of know-how, read as text. */
export function useSkillFile(input: {
  botId: string;
  name: SkillDetail["name"];
  version: string;
  path: string;
}): UseQueryResult<{ path: string; content: string }> {
  const { orpc } = useApi();
  return useQuery({
    ...orpc.abilities.skillFile.queryOptions({ input }),
    retry: false,
    meta: { ownErrorState: true },
  });
}

/** A piece of know-how as it is saved. */
export interface SavedSkill {
  name: string;
  description: string;
  body: string;
  version: string;
  /** Whether it is the company's, so a change reaches every Bot that uses it. */
  company: boolean;
}

interface SkillDraft {
  title: string;
  description: string;
  body: string;
  /** The text the person started from. */
  version: string;
}

/**
 * A new piece of know-how, or a change to the saved one, as a form edits it. What was typed stays
 * when the form closes, until it is saved or discarded.
 */
export function useSkillForm({
  botId,
  name,
  saved,
  taken,
  open,
  onSaved,
}: {
  botId: string;
  name: string;
  /** The know-how to change; left out for a new one. */
  saved?: SavedSkill;
  /** The names this Bot has already. */
  taken: readonly string[];
  open: boolean;
  onSaved: () => void;
}) {
  const { t } = useTranslation();
  const { client, orpc } = useApi();
  const reread = useRereadSkills();
  const { offer } = useSkillUndo(botId);
  const [typed, setTyped] = useState<SkillDraft | null>(null);
  const draft: SkillDraft = typed ?? {
    title: "",
    description: saved?.description ?? "",
    body: saved?.body ?? "",
    version: saved?.version ?? "",
  };
  const policy = useQuery({
    ...orpc.company.policy.queryOptions(),
    enabled: open && !saved,
    meta: { ownErrorState: true },
  });
  const forCompany = saved ? saved.company : policy.data?.policy.reviewBot === botId;

  const skill = saved?.name ?? skillNameFor(draft.title);
  const description = draft.description.trim();
  const body = draft.body.trim();
  const isTaken = !saved && taken.includes(skill);
  // Hermes keeps a longer description it already had, but takes no new one.
  const tooLong = description.length > SKILL_DESCRIPTION_MAX && description !== saved?.description;
  const changed = !saved || description !== saved.description || body !== saved.body.trim();
  const complete = skill !== "" && description !== "" && body !== "" && !isTaken && !tooLong;

  const save = useMutation({
    mutationFn: () =>
      saved
        ? client.abilities.saveSkill({
            botId,
            name: skill,
            description,
            body,
            version: draft.version,
          })
        : client.abilities.createSkill({ botId, name: skill, description, body }),
    onSuccess: ({ undo }) => {
      setTyped(null);
      onSaved();
      const title = readableName(skill);
      offer(
        t(
          saved
            ? "abilities.form.saved"
            : forCompany
              ? "abilities.form.addedForAll"
              : "abilities.form.added",
          { name, title },
        ),
        skill,
        undo,
      );
    },
    onSettled: reread,
  });
  const code = errorCode(save.error);
  const overtaken = code === "SKILL_CHANGED";
  const takenText = () => t("abilities.form.taken", { title: readableName(skill) });
  return {
    draft,
    set: (patch: Partial<Omit<SkillDraft, "version">>) => setTyped({ ...draft, ...patch }),
    /** The technical name it is kept under. */
    skill,
    forCompany,
    taken: isTaken ? takenText() : null,
    tooLong: tooLong
      ? t("abilities.form.whenLong", { used: description.length, max: SKILL_DESCRIPTION_MAX })
      : null,
    length: `${description.length}/${SKILL_DESCRIPTION_MAX}`,
    failure: !save.isError
      ? null
      : overtaken
        ? t("abilities.form.overtaken")
        : code === "SKILL_TAKEN"
          ? takenText()
          : code === "SKILL_REFUSED" && save.error.message
            ? t("abilities.form.refused", { reason: save.error.message })
            : t("abilities.form.failed"),
    saving: save.isPending,
    ready: complete && changed,
    /** Something typed over the saved text can be thrown away. */
    discardable: Boolean(saved && typed && changed),
    discard: () => {
      setTyped(null);
      save.reset();
    },
    save: () => {
      if (!complete || !changed || save.isPending) return;
      // A second press puts the person's text in place of the newer one they were told about.
      if (overtaken && saved) setTyped({ ...draft, version: saved.version });
      save.mutate();
    },
  };
}

/** What a switch here changes: one Bot's use of the know-how, or that of the Bots made later. */
type ReaderChange = { botId: string; on: boolean } | { newBots: boolean };

const applied = (readers: SkillReaders, change: ReaderChange): SkillReaders =>
  "newBots" in change
    ? { ...readers, newBots: change.newBots }
    : {
        ...readers,
        bots: readers.bots.map((bot) =>
          bot.id === change.botId ? { ...bot, use: change.on ? "needed" : "off" } : bot,
        ),
      };

/**
 * The other Bots that use a piece of know-how. It stays one text: turning a Bot's own on for
 * another makes it the company's, and a change reaches every Bot that uses it.
 */
export function useSkillReaders({
  botId,
  skillName,
  place,
  version,
}: {
  botId: string;
  skillName: string;
  place: SkillPlace;
  /** The text the page shows, so that only what was read is shared. */
  version: string;
}) {
  const { t } = useTranslation();
  const { client, orpc, tell } = useApi();
  const queryClient = useQueryClient();
  const reread = useRereadSkills();
  const title = readableName(skillName);
  const options = orpc.abilities.skillReaders.queryOptions({ input: { botId, name: skillName } });
  const readers: UseQueryResult<SkillReaders | null> = useQuery({
    ...options,
    meta: { ownErrorState: true },
  });
  const { owner } = useOwner();
  const change = useMutation({
    mutationKey: ["skill-readers"],
    scope: { id: "skill-readers" },
    mutationFn: async (next: ReaderChange) => {
      if ("newBots" in next)
        await client.abilities.setSkillForNewBots({ botId, name: skillName, on: next.newBots });
      else if (next.on)
        await client.abilities.shareSkill({ botId, name: skillName, version, with: [next.botId] });
      else await client.abilities.setSkill({ botId: next.botId, name: skillName, use: "off" });
    },
    onMutate: (next) =>
      changeCached<SkillReaders | null>(queryClient, options.queryKey, (data) =>
        data ? applied(data, next) : data,
      ),
    onError: (error) =>
      tell({
        tone: "error",
        text:
          errorCode(error) === "SKILL_TAKEN"
            ? t("abilities.readers.taken", { title })
            : t("abilities.skills.changeFailed", { title }),
      }),
    // The last of several quick changes reads the result of them all.
    onSettled: () =>
      queryClient.isMutating({ mutationKey: ["skill-readers"] }) > 1 ? undefined : reread(),
  });
  // Giving an installed one to more Bots is the owner's, as installing it is.
  const ownerOnly = place === "installed" && !owner;
  return {
    readers,
    /** There is a card to show: other Bots, or a company skill's choice for new ones. */
    shown: Boolean(readers.data && (readers.data.bots.length > 0 || place === "company")),
    note: t(
      ownerOnly
        ? "abilities.readers.ownerOnly"
        : place !== "company"
          ? "abilities.readers.own"
          : owner
            ? "abilities.readers.shared"
            : "abilities.readers.sharedByOwner",
    ),
    /** How a Bot stands with the know-how, when its switch does not say it all. */
    words: (bot: SkillReader): string | undefined =>
      bot.state === "localOnly"
        ? t("abilities.readers.localOnly")
        : bot.state === "pending"
          ? t("abilities.readers.pending")
          : bot.other
            ? t("abilities.readers.other")
            : bot.use === "always"
              ? t("abilities.use.always")
              : undefined,
    switchable: (bot: SkillReader) => !bot.other && bot.state !== "localOnly",
    locked: (bot: SkillReader) => (ownerOnly || bot.state === "pending") && bot.use === "off",
    use: (bot: string, on: boolean) => change.mutate({ botId: bot, on }),
    useForNewBots: (on: boolean) => change.mutate({ newBots: on }),
  };
}
