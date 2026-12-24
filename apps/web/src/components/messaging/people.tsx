import type { AllowedPerson } from "@novogent/api/schemas/messaging";
import type { AccessRequestsState } from "@novogent/core";
import { useAllowedPerson } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui/components/button";
import { useId } from "react";

import { RequestCard } from "@/components/access/request-card";
import { ListGroup } from "@/components/settings/list";
import { Notice } from "@/components/states";

/** The Bot page and each channel share the same request feed. */
export function RequestsUnavailable({ name }: { name: string }) {
  const { t } = useTranslation();
  return (
    <Notice id="messaging-requests-unread" role="status">
      {t("messaging.request.botUnavailable", { name })}
    </Notice>
  );
}

/** Who is asking to message the Bot on one platform, and who it already answers there. */
export function People({
  botId,
  name,
  platform,
  access,
  allowed,
}: {
  botId: string;
  name: string;
  /** Hermes's id for the platform: `telegram`, `whatsapp`, `slack`, a plugin's. */
  platform: string;
  access: AccessRequestsState;
  allowed: AllowedPerson[];
}) {
  const { t } = useTranslation();
  const waitingTitle = useId();
  const pending = access.requests.filter((request) => request.platform === platform);
  const people = allowed.filter((person) => person.platform === platform);
  const unavailable = access.status === "unreachable";
  if (pending.length === 0 && people.length === 0 && !unavailable) return null;
  return (
    <div className="mt-8 w-full space-y-6 text-start">
      {unavailable ? <RequestsUnavailable name={name} /> : null}
      {pending.length > 0 ? (
        <section aria-labelledby={waitingTitle} className="space-y-2">
          <h2 id={waitingTitle} className="px-4 text-footnote font-semibold text-ink-2">
            {t("messaging.people.waiting")}
          </h2>
          <ul className="space-y-2">
            {pending.map((request) => (
              <li key={request.requestId}>
                <RequestCard request={request} access={access} density="compact" />
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      {people.length > 0 ? (
        <ListGroup title={t("messaging.people.allowed", { name })}>
          {people.map((person) => (
            <li
              key={`${person.platform}:${person.userId}`}
              className="flex min-h-13 items-center gap-3 py-2 ps-4 pe-2 not-first:separator-t"
            >
              <Person botId={botId} name={name} person={person} />
            </li>
          ))}
        </ListGroup>
      ) : null}
    </div>
  );
}

function Person({ botId, name, person }: { botId: string; name: string; person: AllowedPerson }) {
  const { t } = useTranslation();
  const { who, sure, busy, leave, press } = useAllowedPerson(botId, name, person);
  return (
    <>
      <span
        aria-hidden
        className="grid size-7 flex-none place-items-center rounded-full bg-fill-2 text-footnote font-semibold text-ink-2 uppercase"
      >
        {[...who][0]}
      </span>
      <span className="min-w-0 flex-1 truncate text-body">{who}</span>
      <Button
        variant={sure ? "danger" : "quiet"}
        size="sm"
        data-remove
        onBlur={leave}
        onClick={press}
        busy={busy}
      >
        {sure ? t("messaging.people.removeSure") : t("messaging.people.remove")}
      </Button>
    </>
  );
}
