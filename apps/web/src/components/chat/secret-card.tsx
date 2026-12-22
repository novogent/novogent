import type { SecretAnswer } from "@novogent/api/schemas/chat";
import type { SecretOutcome } from "@novogent/api/schemas/secret-requests";
import { secretCardView, secretValuesReady } from "@novogent/core";
import { joinList, useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui/components/button";
import { Field, Input } from "@novogent/ui/components/field";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { KeyRound } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { AskDone, useAsker } from "@/components/for-you/ask-card";
import { client, orpc } from "@/utils/orpc";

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

/** How often and how long a card looks for a request Hermes has not stored yet. */
const LOOK_EVERY_MS = 2000;
const LOOKS = 15;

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
  const queryClient = useQueryClient();
  const asker = useAsker(botId, null);
  const input = { botId, topic, callId };
  const request = useQuery({
    ...orpc.secrets.request.queryOptions({ input }),
    refetchInterval: (query) =>
      query.state.data?.state === "missing" && query.state.dataUpdateCount < LOOKS
        ? LOOK_EVERY_MS
        : false,
    meta: { ownErrorState: true },
  });
  const revision = request.data?.state === "waiting" ? request.data.revision : null;
  const [entry, setEntry] = useState<{ revision: string; values: Record<string, string> } | null>(
    null,
  );
  const values = entry?.revision === revision ? entry.values : {};
  const [outcome, setOutcome] = useState<SecretOutcome | null>(null);
  const send = useMutation({
    mutationFn: (submission: { revision: string; values: Record<string, string> }) =>
      client.secrets.submit({ ...input, ...submission }),
    onSuccess: (result) => {
      setOutcome(result);
      setEntry(null);
      if (result.outcome !== "done")
        void queryClient.invalidateQueries({
          queryKey: orpc.secrets.request.queryKey({ input }),
        });
    },
    onError: () => {
      setEntry(null);
      void request.refetch();
      toast.error(t("asks.request.failed"));
    },
  });
  const view = secretCardView(request.data, outcome);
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
  const ready = secretValuesReady(view.fields, values);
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
            if (revision && ready && !send.isPending) send.mutate({ revision, values });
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
                    value={values[field.name] ?? ""}
                    onChange={(event) =>
                      revision &&
                      setEntry({
                        revision,
                        values: { ...values, [field.name]: event.target.value },
                      })
                    }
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
            <Button variant="primary" type="submit" busy={send.isPending} disabled={!ready}>
              {t("asks.secret.save")}
            </Button>
          </Buttons>
        </form>
      </RequestFrame>
    </div>
  );
}
