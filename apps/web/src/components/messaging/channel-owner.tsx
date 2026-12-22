import type { MessagingOverview } from "@novogent/api/schemas/messaging";
import { writtenOut } from "@novogent/api/schemas/written-out";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui/components/button";
import { Field, Input } from "@novogent/ui/components/field";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";

import { Row } from "@/components/settings/list";
import { client, orpc } from "@/utils/orpc";

import { channelIssue } from "./parts";

/**
 * Names somebody who runs every command on a platform and answers the steps that wait for approval
 * there, by the platform's own id. Until somebody is named, those steps wait: the people a platform
 * lets in may only talk to the Bot. An owner also says here which of them is their own account, so
 * that what it writes to the Bot alone is their work.
 */
export function ChannelOwner({
  botId,
  name,
  platform,
  platformName,
  overview,
  ownNumber = false,
}: {
  botId: string;
  name: string;
  /** Hermes's id for the platform. */
  platform: string;
  platformName: string;
  overview: Pick<MessagingOverview, "owners" | "accounts" | "provesSender">;
  /** The Bot answers in the linked person's own chat, so nobody else is ever named there. */
  ownNumber?: boolean;
}) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const [typed, setTyped] = useState("");
  const phone = platform === "whatsapp";
  // WhatsApp knows a person by the digits of their number alone.
  const known = (each: string) => (phone ? each.replace(/\D/g, "") : each.trim());
  const id = known(typed);
  const owners = overview.owners[platform] ?? [];
  const accounts = overview.accounts[platform] ?? [];
  const accountOf = (each: string) => accounts.find((account) => known(account.id) === known(each));
  const proven = overview.provesSender.includes(platform);
  // An account whose person no longer decides, after a change made in Hermes itself, stays in sight.
  const listed = [
    ...owners,
    ...accounts.flatMap((account) =>
      owners.some((each) => known(each) === known(account.id)) ? [] : [account.id],
    ),
  ];
  const claim = useMutation({
    mutationFn: async ({ owner, mine }: { owner: string; mine: boolean }) => {
      const result = await client.messaging.savePlatform({ botId, platform, owner, mine });
      if (!result.ok) throw new Error("refused");
    },
    onSuccess: (_, { owner, mine }) =>
      toast(
        t(mine ? "messaging.owner.claimed" : "messaging.owner.unclaimed", {
          id: writtenOut(owner),
          platform: platformName,
        }),
      ),
    onError: (error, { owner }) =>
      toast.error(
        t(channelIssue(error) ?? "messaging.owner.claimFailed", { id: writtenOut(owner) }),
      ),
    onSettled: () =>
      void queryClient.invalidateQueries({ queryKey: orpc.messaging.overview.key() }),
  });
  const remove = useMutation({
    mutationFn: async (removeOwner: string) => {
      const result = await client.messaging.savePlatform({ botId, platform, removeOwner });
      if (!result.ok) throw new Error("refused");
    },
    onSuccess: (_, left) =>
      toast(t("messaging.owner.removed", { id: writtenOut(left), platform: platformName })),
    onError: (error, left) =>
      toast.error(
        t(channelIssue(error) ?? "messaging.owner.removeFailed", { id: writtenOut(left) }),
      ),
    onSettled: () =>
      void queryClient.invalidateQueries({ queryKey: orpc.messaging.overview.key() }),
  });
  const save = useMutation({
    mutationFn: async () => {
      const result = await client.messaging.savePlatform({ botId, platform, owner: id });
      if (!result.ok) throw new Error("refused");
    },
    onSuccess: () => {
      toast(t("messaging.owner.added", { id, platform: platformName }));
      setTyped("");
      void queryClient.invalidateQueries({ queryKey: orpc.messaging.overview.key() });
    },
  });
  const busy = claim.isPending || remove.isPending;
  if (ownNumber && listed.length === 0) return null;
  const people = (
    <>
      <div className="space-y-1 px-4">
        <h3 className="text-footnote font-semibold text-ink-2">
          {t("messaging.owner.title", { platform: platformName })}
        </h3>
        {ownNumber ? null : (
          <p className="text-footnote text-pretty text-ink-2">
            {t("messaging.owner.note", { name, platform: platformName })}
            {platform === "telegram" ? ` ${t("messaging.owner.linked")}` : null}
          </p>
        )}
        {proven && listed.length > 0 ? (
          <p className="text-footnote text-pretty text-ink-2">
            {t("messaging.owner.accountNote", { name })}
          </p>
        ) : null}
      </div>
      {listed.length > 0 ? (
        <ul className="card overflow-hidden py-1">
          {listed.map((each) => {
            const account = accountOf(each);
            const decides = owners.includes(each);
            const shown = writtenOut(each);
            return (
              <Row
                key={each}
                wrap
                title={<span dir="ltr">{shown}</span>}
                subtitle={
                  account
                    ? account.mine
                      ? t("messaging.owner.yours")
                      : t("messaging.owner.theirs", { person: account.name })
                    : undefined
                }
                trailing={
                  <span className="flex shrink-0 items-center gap-1">
                    {decides && (proven || account) ? (
                      <Button
                        variant="quiet"
                        size="sm"
                        data-claim-owner={each}
                        aria-label={t(
                          account ? "messaging.owner.unclaimNamed" : "messaging.owner.claimNamed",
                          { id: shown },
                        )}
                        busy={claim.isPending && claim.variables.owner === each}
                        disabled={busy}
                        onClick={() => claim.mutate({ owner: each, mine: !account })}
                      >
                        {t(account ? "messaging.owner.unclaim" : "messaging.owner.claim")}
                      </Button>
                    ) : null}
                    {ownNumber && decides ? null : (
                      <Button
                        variant="quiet"
                        size="sm"
                        data-remove-owner={each}
                        aria-label={t("messaging.owner.removeNamed", { id: shown })}
                        busy={remove.isPending && remove.variables === each}
                        disabled={busy}
                        onClick={() => remove.mutate(each)}
                      >
                        {t("messaging.people.remove")}
                      </Button>
                    )}
                  </span>
                }
              />
            );
          })}
        </ul>
      ) : null}
    </>
  );
  if (ownNumber)
    return (
      <section id="channel-owner" className="mt-8 w-full space-y-3 text-start">
        {people}
      </section>
    );
  return (
    <form
      id="channel-owner"
      className="mt-8 w-full space-y-3 text-start"
      onSubmit={(event) => {
        event.preventDefault();
        if (id && !save.isPending) save.mutate();
      }}
    >
      {people}
      <Field
        label={t(phone ? "messaging.owner.phone" : "messaging.owner.field", {
          platform: platformName,
        })}
        hint={phone ? t("messaging.owner.phoneHint") : undefined}
        error={
          save.isError ? t(channelIssue(save.error, true) ?? "messaging.platform.failed") : null
        }
      >
        {({ id: field, describedBy, invalid }) => (
          <Input
            id={field}
            name="channel-owner"
            value={typed}
            maxLength={200}
            inputMode={phone ? "tel" : undefined}
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            onChange={(event) => setTyped(event.target.value)}
            aria-describedby={describedBy}
            aria-invalid={invalid || undefined}
          />
        )}
      </Field>
      <Button type="submit" size="lg" busy={save.isPending} disabled={!id || save.isPending}>
        {t("messaging.owner.add")}
      </Button>
    </form>
  );
}
