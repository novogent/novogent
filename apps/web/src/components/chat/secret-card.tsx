import type { SecretAnswer } from "@novogent/api/schemas/chat";
import { useSecretRequest } from "@novogent/core/queries";
import { joinList, useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui/components/button";
import { Field, Input } from "@novogent/ui/components/field";
import { KeyRound } from "lucide-react";

import { AskDone, useAsker } from "@/components/for-you/ask-card";

import { Buttons } from "./ask-card";
import { RequestEndLine, RequestFrame } from "./request-card";

/**
 * The chat's line for a person's answer to a Bot's request for a secret: who gave what, and whether
 * the action took it.
 */
export function SecretAnswerLine({
  answer,
  by,
  dimmed,
}: {
  answer: SecretAnswer;
  by: string | undefined;
  dimmed: boolean;
}) {
  const { t, i18n } = useTranslation();
  return (
    <RequestEndLine
      request="secrets"
      call={answer.call}
      outcome={answer.outcome}
      icon={KeyRound}
      dimmed={dimmed}
    >
      {t(`chat.wake.secret.${answer.outcome}`, {
        name: by ?? t("chat.wake.secret.someone"),
        labels: joinList(answer.labels, i18n.language),
      })}
    </RequestEndLine>
  );
}

/**
 * A Bot's request for a secret, where it asked in its chat: the card of a value only the person
 * has, with a masked field for each value. What is typed stays in this card until it is sent, goes
 * to the server with the person's own sign-in and is then dropped; the Bot hears only how it went.
 */
export function SecretCard({
  botId,
  topic,
  callId,
}: {
  botId: string;
  topic: string | null;
  callId: string;
}) {
  const { t, i18n } = useTranslation();
  const asker = useAsker(botId, null);
  const request = useSecretRequest({ botId, topic, callId });
  const { view, ready } = request;
  if (view.kind === "hidden") return null;
  if (view.kind !== "form") {
    return (
      <div data-secret={view.kind} className="max-w-full">
        <AskDone
          botId={botId}
          hue={asker.hue}
          title={t(`asks.request.${view.kind}`)}
          line={t(`asks.request.${view.kind}Line`, { name: asker.name })}
          className="animate-rise"
        />
      </div>
    );
  }
  const label = t("asks.request.title", { name: asker.name });
  return (
    <div data-secret="waiting" className="max-w-full">
      <RequestFrame
        botId={botId}
        asker={asker}
        label={label}
        what={
          <>
            <span className="block text-ink" data-secret-for={view.action}>
              {t(`asks.request.for.${view.action}`)}
            </span>
            {view.hosts.length > 0 ? (
              <span className="block text-ink" data-secret-hosts>
                {t("asks.request.goesTo", { hosts: joinList(view.hosts, i18n.language) })}
              </span>
            ) : null}
          </>
        }
        reason={view.reason}
      >
        <form
          onSubmit={(event) => {
            event.preventDefault();
            request.send();
          }}
        >
          <div className="flex flex-col gap-3">
            {view.fields.map((field, index) => (
              <Field
                key={field.name}
                label={field.label}
                hint={
                  index === view.fields.length - 1
                    ? t("asks.request.note", { name: asker.name })
                    : undefined
                }
              >
                {({ id, describedBy }) => (
                  <Input
                    id={id}
                    type="password"
                    value={request.valueOf(field.name)}
                    onChange={(event) => request.type(field.name, event.target.value)}
                    aria-describedby={describedBy}
                    autoComplete="off"
                    spellCheck={false}
                  />
                )}
              </Field>
            ))}
          </div>
          {view.refused ? (
            <p role="alert" className="mt-3 text-footnote text-pretty text-danger">
              {t("asks.request.refused", { name: asker.name })}
            </p>
          ) : null}
          <Buttons>
            <Button variant="primary" type="submit" busy={request.busy} disabled={!ready}>
              {t("asks.secret.save")}
            </Button>
          </Buttons>
        </form>
      </RequestFrame>
    </div>
  );
}
