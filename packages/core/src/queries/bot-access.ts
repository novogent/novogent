import type { AccessState } from "@novogent/api/schemas/bot-access";
import { BOT_RIGHTS, type BotRights, type ChatReach } from "@novogent/api/schemas/company";
import type { OrgMember } from "@novogent/api/schemas/organization";
import { joinList, useTranslation } from "@novogent/i18n";
import { ORPCError } from "@orpc/client";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { linked } from "../index.ts";
import { useApi } from "./api.ts";

export const NO_ACCESS: BotRights = { message: false, share: false, assign: false, manage: false };

/** Who works with which Bot and which Bots write to each other; only an owner may read it. */
export function useAccessState(owner: boolean) {
  const { orpc } = useApi();
  return useQuery({
    ...orpc.botAccess.state.queryOptions(),
    enabled: owner,
    meta: { ownErrorState: true },
  });
}

/** The rights in words, "No access" for none; an owner has every one without being given it. */
export function useRightsLine() {
  const { t } = useTranslation();
  return (rights: BotRights, owner: boolean) =>
    BOT_RIGHTS.filter((right) => owner || rights[right])
      .map((right) => t(`company.access.rights.${right}`))
      .join(" · ") || t("company.access.none");
}

function useAccessWrite<Input>(write: (input: Input) => Promise<AccessState>) {
  const { t } = useTranslation();
  const { orpc, tell } = useApi();
  const queryClient = useQueryClient();
  const key = orpc.botAccess.state.queryKey();
  return useMutation({
    mutationFn: write,
    onSuccess: (state) => {
      queryClient.setQueryData(key, state);
      void queryClient.invalidateQueries({ queryKey: orpc.company.audit.key() });
    },
    onError: (error) => {
      const conflict = error instanceof ORPCError && error.code === "CONFLICT";
      tell({
        tone: "error",
        text: t(conflict ? "company.access.changedMeanwhile" : "company.access.saveFailed"),
      });
      void queryClient.invalidateQueries({ queryKey: key });
    },
  });
}

/** What one person may do with one Bot; a change saves at once. */
export function usePairAccess(state: AccessState, person: OrgMember, bot: OrgMember) {
  const { client } = useApi();
  const rights =
    state.grants.find((grant) => grant.userId === person.ref && grant.botId === bot.ref)?.rights ??
    NO_ACCESS;
  const save = useAccessWrite((next: BotRights) =>
    client.botAccess.set({ userId: person.ref, botId: bot.ref, rights: next, expected: rights }),
  );
  return {
    rights: save.isPending ? save.variables : rights,
    busy: save.isPending,
    change: (next: BotRights) => save.mutate(next),
  };
}

/**
 * Whether a person may read what others write to a Bot in messaging apps. `offered` is false while
 * they have no right on the Bot, which the server asks for first.
 */
export function useReaderAccess(state: AccessState, person: OrgMember, bot: OrgMember) {
  const { client } = useApi();
  const here = (each: { userId: string; botId: string }) =>
    each.userId === person.ref && each.botId === bot.ref;
  const allowed = state.readers.some(here);
  const save = useAccessWrite((next: boolean) =>
    client.botAccess.setReader({
      userId: person.ref,
      botId: bot.ref,
      allowed: next,
      expected: allowed,
    }),
  );
  return {
    offered: person.superadmin || state.grants.some(here),
    allowed: person.superadmin || (save.isPending ? save.variables : allowed),
    busy: save.isPending,
    change: (next: boolean) => save.mutate(next),
  };
}

/** Whether one Bot may write to another; the way back is a link of its own. */
export function useLinkAccess(state: AccessState, from: OrgMember, to: OrgMember) {
  const { client } = useApi();
  const allowed = linked(state, from.ref, to.ref);
  const save = useAccessWrite((next: boolean) =>
    client.botAccess.setLink({ from: from.ref, to: to.ref, allowed: next, expected: allowed }),
  );
  return {
    allowed: save.isPending ? save.variables : allowed,
    busy: save.isPending,
    change: (next: boolean) => save.mutate(next),
  };
}

const FULL_REACH: ChatReach = { computer: true, accounts: true, files: true };

/**
 * What a Bot may use when people talk with it. A command reaches the accounts and the files, so the
 * computer is `held` off until both are on.
 */
export function useReachAccess(state: AccessState, bot: OrgMember) {
  const { client } = useApi();
  const reach = state.limits.find(({ botId }) => botId === bot.ref)?.reach ?? FULL_REACH;
  const save = useAccessWrite((next: ChatReach) =>
    client.botAccess.setReach({ botId: bot.ref, reach: next, expected: reach }),
  );
  const shown = save.isPending ? save.variables : reach;
  const short = !(shown.accounts && shown.files);
  return {
    busy: save.isPending,
    held: (part: keyof ChatReach) => part === "computer" && short,
    on: (part: keyof ChatReach) => shown[part] && !(part === "computer" && short),
    change: (part: keyof ChatReach, on: boolean) => save.mutate({ ...reach, [part]: on }),
  };
}

/** From this many choices on, a list of members has a search. */
const SEARCH_FROM = 9;

/** The other members of one member's sheet, by the search: the Bots and the people. */
export function accessOthers(members: readonly OrgMember[], member: OrgMember, query: string) {
  const words = query.trim().toLocaleLowerCase();
  const others = members.filter((each) => each.key !== member.key);
  const found = others.filter((each) => each.name.toLocaleLowerCase().includes(words));
  return {
    bots: found.filter((each) => each.kind === "bot"),
    people: found.filter((each) => each.kind === "person"),
    searchable: others.length >= SEARCH_FROM,
  };
}

/** A member's access in a line: a person's Bots, or a Bot's people and the Bots it writes to. */
export function useAccessLine(members: readonly OrgMember[]) {
  const { t, i18n } = useTranslation();
  const named = (refs: string[], of: OrgMember["kind"]) =>
    members.filter((each) => each.kind === of && refs.includes(each.ref)).map(({ name }) => name);
  return (state: AccessState, member: OrgMember): string => {
    if (member.superadmin) return t("people.everything");
    if (member.kind === "person")
      return (
        joinList(
          named(
            state.grants.filter(({ userId }) => userId === member.ref).map(({ botId }) => botId),
            "bot",
          ),
          i18n.language,
        ) || t("company.access.noBotYet")
      );
    const people = named(
      state.grants.filter(({ botId }) => botId === member.ref).map(({ userId }) => userId),
      "person",
    );
    const to = named(
      state.links.filter(({ from }) => from === member.ref).map((link) => link.to),
      "bot",
    );
    return [
      people.length > 0 ? joinList(people, i18n.language) : t("company.access.nobodyYet"),
      ...(to.length > 0
        ? [t("company.access.writesToList", { names: joinList(to, i18n.language) })]
        : []),
    ].join(" · ");
  };
}
