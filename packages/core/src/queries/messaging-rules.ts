import type {
  ChannelRules,
  ChannelRulesInput,
  MessagingOverview,
} from "@novogent/api/schemas/messaging";
import { writtenOut } from "@novogent/api/schemas/written-out";
import { useTranslation } from "@novogent/i18n";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";

import { channelIssue } from "../messaging/index.ts";
import { useApi } from "./api.ts";

const idsIn = (typed: string): string[] => [...new Set(typed.split(/[\s,]+/).filter(Boolean))];
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/**
 * When a Bot answers on a platform, as a form edits it: only what the platform has is there, what
 * the owner changed is saved together, and the notice takes it back. A form starts over whenever the
 * saved rules change under it.
 */
export function useChannelRules({
  botId,
  platform,
  rules,
}: {
  botId: string;
  platform: string;
  rules: ChannelRules;
}) {
  const { t } = useTranslation();
  const { client, orpc, tell } = useApi();
  const queryClient = useQueryClient();
  const [mention, setMention] = useState(rules.mention);
  const [free, setFree] = useState(rules.free?.join(", ") ?? "");
  const [allowed, setAllowed] = useState(rules.allowed?.join(", ") ?? "");
  const [together, setTogether] = useState(rules.together);
  const [strangers, setStrangers] = useState(rules.strangers);

  // A list set by hand is shown empty, so only what is typed there replaces it.
  const listChange = (typed: string, saved: string[] | null | undefined) => {
    const ids = idsIn(typed);
    return saved === undefined || (saved === null ? ids.length === 0 : same(ids, saved))
      ? undefined
      : ids;
  };
  const freeIds = listChange(free, rules.free);
  const allowedIds = listChange(allowed, rules.allowed);
  const change: ChannelRulesInput = {
    ...(mention == null || mention === rules.mention ? {} : { mention }),
    ...(freeIds ? { free: freeIds } : {}),
    ...(allowedIds ? { allowed: allowedIds } : {}),
    ...(together === rules.together ? {} : { together }),
    ...(strangers === rules.strangers ? {} : { strangers }),
  };
  const dirty = Object.keys(change).length > 0;
  /** What the change replaced, without what was never shown. */
  const before = Object.fromEntries(
    Object.entries(rules).filter(([rule, value]) => rule in change && value !== null),
  ) as ChannelRulesInput;

  const reread = () => queryClient.invalidateQueries({ queryKey: orpc.messaging.overview.key() });
  const save = useMutation({
    mutationFn: async (next: ChannelRulesInput) => {
      const result = await client.messaging.savePlatform({ botId, platform, rules: next });
      if (!result.ok) throw new Error("refused");
      await reread();
    },
  });
  const undo = async () => {
    try {
      const result = await client.messaging.savePlatform({ botId, platform, rules: before });
      if (!result.ok) throw new Error("refused");
      tell({ text: t("messaging.rules.undone") });
    } catch (error) {
      tell({ tone: "error", text: t(channelIssue(error, true) ?? "messaging.platform.failed") });
    }
    await reread();
  };
  return {
    mention,
    setMention,
    free,
    setFree,
    allowed,
    setAllowed,
    together,
    setTogether,
    strangers,
    setStrangers,
    dirty,
    /** The change takes a restart of Hermes's messaging. */
    restarts: change.together !== undefined || change.strangers !== undefined,
    saving: save.isPending,
    problem: save.isError ? t(channelIssue(save.error, true) ?? "messaging.platform.failed") : null,
    save: () => {
      if (!dirty || save.isPending) return;
      save.mutate(change, {
        onSuccess: () =>
          tell({
            text: t("messaging.rules.saved"),
            action:
              Object.keys(before).length > 0
                ? { label: t("messaging.rules.undo"), onPress: () => void undo() }
                : undefined,
          }),
      });
    },
  };
}

/**
 * Who runs every command on a platform and answers the steps that wait for approval there, by the
 * platform's own ids, and which of them is somebody's own account.
 */
export function useChannelOwners({
  botId,
  platform,
  platformName,
  overview,
}: {
  botId: string;
  /** Hermes's id for the platform. */
  platform: string;
  platformName: string;
  overview: Pick<MessagingOverview, "owners" | "accounts" | "provesSender">;
}) {
  const { t } = useTranslation();
  const { client, orpc, tell } = useApi();
  const queryClient = useQueryClient();
  const [typed, setTyped] = useState("");
  const phone = platform === "whatsapp";
  // WhatsApp knows a person by the digits of their number alone.
  const known = (each: string) => (phone ? each.replace(/\D/g, "") : each.trim());
  const id = known(typed);
  const owners = overview.owners[platform] ?? [];
  const accounts = overview.accounts[platform] ?? [];
  const proven = overview.provesSender.includes(platform);
  // An account whose person no longer decides, after a change made in Hermes itself, stays in sight.
  const listed = [
    ...owners,
    ...accounts.flatMap((account) =>
      owners.some((each) => known(each) === known(account.id)) ? [] : [account.id],
    ),
  ];
  const reread = () =>
    void queryClient.invalidateQueries({ queryKey: orpc.messaging.overview.key() });
  const change = async (input: { owner?: string; mine?: boolean; removeOwner?: string }) => {
    const result = await client.messaging.savePlatform({ botId, platform, ...input });
    if (!result.ok) throw new Error("refused");
  };
  const claim = useMutation({
    mutationFn: (input: { owner: string; mine: boolean }) => change(input),
    onSuccess: (_, { owner, mine }) =>
      tell({
        text: t(mine ? "messaging.owner.claimed" : "messaging.owner.unclaimed", {
          id: writtenOut(owner),
          platform: platformName,
        }),
      }),
    onError: (error, { owner }) =>
      tell({
        tone: "error",
        text: t(channelIssue(error) ?? "messaging.owner.claimFailed", { id: writtenOut(owner) }),
      }),
    onSettled: reread,
  });
  const remove = useMutation({
    mutationFn: (removeOwner: string) => change({ removeOwner }),
    onSuccess: (_, left) =>
      tell({
        text: t("messaging.owner.removed", { id: writtenOut(left), platform: platformName }),
      }),
    onError: (error, left) =>
      tell({
        tone: "error",
        text: t(channelIssue(error) ?? "messaging.owner.removeFailed", { id: writtenOut(left) }),
      }),
    onSettled: reread,
  });
  const save = useMutation({
    mutationFn: () => change({ owner: id }),
    onSuccess: () => {
      tell({ text: t("messaging.owner.added", { id, platform: platformName }) });
      setTyped("");
      reread();
    },
  });
  return {
    phone,
    proven,
    typed,
    setTyped,
    ready: Boolean(id) && !save.isPending,
    adding: save.isPending,
    problem: save.isError ? t(channelIssue(save.error, true) ?? "messaging.platform.failed") : null,
    add: () => {
      if (id && !save.isPending) save.mutate();
    },
    busy: claim.isPending || remove.isPending,
    people: listed.map((each) => {
      const account = accounts.find((one) => known(one.id) === known(each));
      const decides = owners.includes(each);
      return {
        id: each,
        shown: writtenOut(each),
        /** Whose account it is, when somebody said so. */
        whose: account
          ? account.mine
            ? t("messaging.owner.yours")
            : t("messaging.owner.theirs", { person: account.name })
          : undefined,
        claimed: Boolean(account),
        decides,
        claimable: decides && (proven || Boolean(account)),
        claiming: claim.isPending && claim.variables.owner === each,
        claim: () => claim.mutate({ owner: each, mine: !account }),
        removing: remove.isPending && remove.variables === each,
        remove: () => remove.mutate(each),
      };
    }),
  };
}
