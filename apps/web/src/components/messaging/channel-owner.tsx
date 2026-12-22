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
 * lets in may only talk to the Bot.
 */
export function ChannelOwner({
  botId,
  name,
  platform,
  platformName,
  owners,
}: {
  botId: string;
  name: string;
  /** Hermes's id for the platform. */
  platform: string;
  platformName: string;
  /** Who decides there now, by the platform's own ids. */
  owners: readonly string[];
}) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const [typed, setTyped] = useState("");
  const phone = platform === "whatsapp";
  // WhatsApp knows a person by the digits of their number alone.
  const id = phone ? typed.replace(/\D/g, "") : typed.trim();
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
  return (
    <form
      id="channel-owner"
      className="mt-8 w-full space-y-3 text-start"
      onSubmit={(event) => {
        event.preventDefault();
        if (id && !save.isPending) save.mutate();
      }}
    >
      <div className="space-y-1 px-4">
        <h3 className="text-footnote font-semibold text-ink-2">
          {t("messaging.owner.title", { platform: platformName })}
        </h3>
        <p className="text-footnote text-pretty text-ink-2">
          {t("messaging.owner.note", { name, platform: platformName })}
          {platform === "telegram" ? ` ${t("messaging.owner.linked")}` : null}
        </p>
      </div>
      {owners.length > 0 ? (
        <ul className="card overflow-hidden py-1">
          {owners.map((each) => (
            <Row
              key={each}
              wrap
              title={<span dir="ltr">{writtenOut(each)}</span>}
              trailing={
                <Button
                  variant="quiet"
                  size="sm"
                  data-remove-owner={each}
                  aria-label={t("messaging.owner.removeNamed", { id: writtenOut(each) })}
                  busy={remove.isPending && remove.variables === each}
                  disabled={remove.isPending}
                  onClick={() => remove.mutate(each)}
                >
                  {t("messaging.people.remove")}
                </Button>
              }
            />
          ))}
        </ul>
      ) : null}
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
