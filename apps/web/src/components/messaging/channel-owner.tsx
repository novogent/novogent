import type { MessagingOverview } from "@novogent/api/schemas/messaging";
import { useChannelOwners } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui/components/button";
import { Field, Input } from "@novogent/ui/components/field";

import { Row } from "@/components/settings/list";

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
  const form = useChannelOwners({ botId, platform, platformName, overview });
  const { phone, proven, people: listed } = form;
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
          {listed.map((each) => (
            <Row
              key={each.id}
              wrap
              title={<span dir="ltr">{each.shown}</span>}
              subtitle={each.whose}
              trailing={
                <span className="flex shrink-0 items-center gap-1">
                  {each.claimable ? (
                    <Button
                      variant="quiet"
                      size="sm"
                      data-claim-owner={each.id}
                      aria-label={t(
                        each.claimed
                          ? "messaging.owner.unclaimNamed"
                          : "messaging.owner.claimNamed",
                        { id: each.shown },
                      )}
                      busy={each.claiming}
                      disabled={form.busy}
                      onClick={each.claim}
                    >
                      {t(each.claimed ? "messaging.owner.unclaim" : "messaging.owner.claim")}
                    </Button>
                  ) : null}
                  {ownNumber && each.decides ? null : (
                    <Button
                      variant="quiet"
                      size="sm"
                      data-remove-owner={each.id}
                      aria-label={t("messaging.owner.removeNamed", { id: each.shown })}
                      busy={each.removing}
                      disabled={form.busy}
                      onClick={each.remove}
                    >
                      {t("messaging.people.remove")}
                    </Button>
                  )}
                </span>
              }
            />
          ))}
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
        form.add();
      }}
    >
      {people}
      <Field
        label={t(phone ? "messaging.owner.phone" : "messaging.owner.field", {
          platform: platformName,
        })}
        hint={phone ? t("messaging.owner.phoneHint") : undefined}
        error={form.problem}
      >
        {({ id: field, describedBy, invalid }) => (
          <Input
            id={field}
            name="channel-owner"
            value={form.typed}
            maxLength={200}
            inputMode={phone ? "tel" : undefined}
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            onChange={(event) => form.setTyped(event.target.value)}
            aria-describedby={describedBy}
            aria-invalid={invalid || undefined}
          />
        )}
      </Field>
      <Button type="submit" size="form" busy={form.adding} disabled={!form.ready}>
        {t("messaging.owner.add")}
      </Button>
    </form>
  );
}
