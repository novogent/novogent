import { writtenOut } from "@novogent/api/schemas/written-out";
import type { ConnectionOperation, ConnectionTarget } from "@novogent/api/schemas/connections";
import {
  isConnecting,
  isOperationDone,
  isSecureReturn,
  newerOperation,
  operationCounts,
  rowNeed,
  type ConnectionRowNeed,
} from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { Button, buttonVariants } from "@novogent/ui/components/button";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useState } from "react";

import { BotFace } from "@/components/bot-face";
import { orpc } from "@/utils/orpc";

import { ConnectionMark } from "./connection-mark";
import { SecretField, TextField } from "./fields";

export interface ConnectCardProps {
  botId: string;
  /** The Bot's name, for the card's title. */
  name: string;
  hue?: number;
  /**
   * The latest frame the chat holds for this operation (`connection.request` or a later
   * `connection.update`), already in the API's shape. The card fetches the current state itself
   * after it answers, and keeps whichever frame has the higher `seq`.
   */
  operation: ConnectionOperation;
}

/**
 * The card a Bot's chat shows when the Bot asks to add connections on a turn: one row per
 * connection, each with what it needs (a sign-in, values typed here, an OK), and Not now / Done.
 * Values typed here go to the Bot's settings through Hermes, never into the chat.
 */
export function ConnectCard({ botId, name, hue, operation: frame }: ConnectCardProps) {
  const { t } = useTranslation();
  const live = useQuery({
    ...orpc.connections.operation.queryOptions({ input: { botId, operationId: frame.id } }),
    enabled: false,
    meta: { ownErrorState: true },
  });
  const operation = live.data ? newerOperation(frame, live.data) : frame;
  const closed = live.isSuccess && live.data === null;
  const respond = useMutation(
    orpc.connections.respond.mutationOptions({ onSettled: () => void live.refetch() }),
  );
  const local = isLocalPage();
  const done = closed || isOperationDone(operation);
  // Finishing while an answered row connects would end it unconnected; the card waits a moment.
  const connecting = isConnecting(operation);
  const holding = respond.isPending || live.isFetching || connecting;
  const counts = operationCounts(operation);

  const answer = (
    targets: { name: string; approved: boolean; values?: Record<string, string> }[],
    finish: boolean,
  ) => respond.mutate({ botId, operationId: operation.id, answer: { targets, finish } });

  if (done) {
    return (
      <p className="animate-fade card px-4 py-3 text-subhead text-ink-2" role="status">
        {closed && counts.connected === 0
          ? t("connections.card.closed")
          : t("connections.card.receipt", counts)}
      </p>
    );
  }

  const title =
    operation.targets.length === 0
      ? t("connections.card.suggest", { name })
      : t("connections.card.title", { name, count: operation.targets.length });

  return (
    <section aria-label={title} className="card animate-rise p-4">
      <div className="flex items-center gap-3">
        <BotFace botId={botId} hue={hue} size={28} state="waiting" />
        <h3 className="min-w-0 flex-1 text-subhead font-semibold">{title}</h3>
      </div>

      <ul className="mt-3 space-y-2">
        {operation.targets.map((target) => (
          <Row
            key={target.name}
            botId={botId}
            name={name}
            target={target}
            need={rowNeed(target, local)}
            sending={respond.isPending}
            onAnswer={(approved, values) =>
              answer([{ name: target.name, approved, ...(values ? { values } : {}) }], false)
            }
          />
        ))}
        {operation.suggested.map((connection) => (
          <li
            key={connection}
            className="flex min-h-13 items-center gap-3 rounded-lg bg-fill-1 px-3 py-2"
          >
            <ConnectionMark name={connection} />
            <span className="min-w-0 flex-1 truncate text-body font-medium">{connection}</span>
            <Link
              to="/bots/$botId/connections"
              params={{ botId }}
              search={{ connection }}
              className={buttonVariants({ size: "sm" })}
            >
              {t("connections.connect")}
            </Link>
          </li>
        ))}
      </ul>

      {operation.targets.some((target) => target.kind === "partner") ? (
        <p className="mt-3 text-footnote text-ink-2">{t("connections.card.partner")}</p>
      ) : null}
      {respond.isError ? (
        <p role="alert" className="mt-3 text-footnote text-danger">
          {t("connections.card.sendFailed")}
        </p>
      ) : null}

      <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:justify-end">
        <Button
          disabled={holding}
          onClick={() =>
            answer(
              operation.targets
                .filter((target) => !target.resolved && target.state === "waiting")
                .map((target) => ({ name: target.name, approved: false })),
              true,
            )
          }
        >
          {t("connections.card.notNow")}
        </Button>
        <Button variant="primary" disabled={holding} onClick={() => answer([], true)}>
          {respond.isPending
            ? t("connections.card.sending")
            : connecting
              ? t("connections.card.connecting")
              : t("connections.card.finish")}
        </Button>
      </div>
    </section>
  );
}

/** The page runs on the server's own machine, where Hermes's loopback sign-in return works. */
function isLocalPage(): boolean {
  return /^(localhost|127\.0\.0\.1|\[::1\])$/.test(window.location.hostname);
}

function Row({
  botId,
  name,
  target,
  need,
  sending,
  onAnswer,
}: {
  botId: string;
  name: string;
  target: ConnectionTarget;
  need: ConnectionRowNeed;
  sending: boolean;
  onAnswer: (approved: boolean, values?: Record<string, string>) => void;
}) {
  const { t } = useTranslation();
  const [values, setValues] = useState<Record<string, string>>({});
  const missing = target.fields.some((field) => field.required && !values[field.key]?.trim());
  const state: Partial<Record<ConnectionRowNeed, string>> = {
    done: t("connections.card.done"),
    skipped: t("connections.card.skipped"),
    failed: t("connections.card.failed"),
    waiting: t("connections.card.waiting"),
  };
  const secure = isSecureReturn(window.location);
  // What the connection contacts or runs is what the person approves; the Bot picks only the title.
  const address = target.kind === "connection" && !state[need] ? target.description : "";
  const control =
    need === "sign-in" && target.signInUrl ? (
      <a
        href={target.signInUrl}
        target="_blank"
        rel="noopener noreferrer"
        className={buttonVariants({ variant: "primary", size: "sm" })}
      >
        {t("connections.card.signIn")}
      </a>
    ) : need === "connections-page" ? (
      <Link
        to="/bots/$botId/connections"
        params={{ botId }}
        search={{ connection: target.name }}
        className={buttonVariants({ size: "sm" })}
      >
        {t("connections.card.connectionsPage")}
      </Link>
    ) : need === "approve" ? (
      <RowButtons sending={sending} onAnswer={onAnswer} />
    ) : null;

  return (
    <li className="rounded-lg bg-fill-1 px-3 py-2">
      <div className="flex min-h-11 items-center gap-3">
        <ConnectionMark name={target.name} />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-body font-medium">{target.title}</span>
          {state[need] ? (
            <span
              className={`block truncate text-footnote ${need === "failed" ? "text-danger" : "text-ink-2"}`}
            >
              {state[need]}
            </span>
          ) : target.description && !address ? (
            <span className="block truncate text-footnote text-ink-2">{target.description}</span>
          ) : null}
        </span>
        {address ? null : control}
      </div>
      {address ? (
        <>
          <p
            dir="ltr"
            data-connection-address
            className="pb-1 text-footnote break-all whitespace-pre-wrap text-ink-2 select-text"
          >
            {writtenOut(address)}
          </p>
          {control ? <div className="flex justify-end pt-1 pb-1">{control}</div> : null}
        </>
      ) : null}
      {need === "values" ? (
        <form
          className="space-y-3 pt-2 pb-1"
          onSubmit={(event) => {
            event.preventDefault();
            if (missing || sending) return;
            onAnswer(
              true,
              Object.fromEntries(
                Object.entries(values)
                  .map(([key, value]) => [key, value.trim()] as const)
                  .filter(([, value]) => value !== ""),
              ),
            );
          }}
        >
          {target.fields.map((field) =>
            field.secret ? (
              <SecretField
                key={field.key}
                id={`connect-${target.name}-${field.key}`}
                label={field.prompt}
                value={values[field.key] ?? ""}
                onChange={(value) => setValues((all) => ({ ...all, [field.key]: value }))}
                maxLength={8192}
                required={field.required}
              />
            ) : (
              <TextField
                key={field.key}
                id={`connect-${target.name}-${field.key}`}
                label={field.prompt}
                value={values[field.key] ?? ""}
                onChange={(value) => setValues((all) => ({ ...all, [field.key]: value }))}
                autoComplete="off"
                spellCheck={false}
                maxLength={8192}
                required={field.required}
              />
            ),
          )}
          <p className="px-4 text-footnote text-ink-2">
            {t("connections.card.valuesNote", { name })}
          </p>
          <div className="flex justify-end gap-2">
            <Button disabled={sending} onClick={() => onAnswer(false)}>
              {t("connections.card.skip")}
            </Button>
            <Button type="submit" variant="primary" disabled={missing || sending}>
              {t("connections.card.approve")}
            </Button>
          </div>
        </form>
      ) : null}
      {need === "connections-page" && !secure ? (
        <p className="pt-1 pb-1 text-footnote text-ink-2">{t("connections.insecure")}</p>
      ) : null}
    </li>
  );
}

function RowButtons({
  sending,
  onAnswer,
}: {
  sending: boolean;
  onAnswer: (approved: boolean) => void;
}) {
  const { t } = useTranslation();
  return (
    <div className="flex shrink-0 gap-2">
      <Button size="sm" disabled={sending} onClick={() => onAnswer(false)}>
        {t("connections.card.skip")}
      </Button>
      <Button size="sm" variant="primary" disabled={sending} onClick={() => onAnswer(true)}>
        {t("connections.card.approve")}
      </Button>
    </div>
  );
}
