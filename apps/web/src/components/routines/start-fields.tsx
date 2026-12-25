import type { RoutineDraft, StartChoice, StartDraft } from "@novogent/core";
import { looksAtApp, SOON_MINUTES, withStart } from "@novogent/core";
import { useReadyStarts, useStartPreview } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Input, Textarea } from "@novogent/ui/components/field";
import { Segmented } from "@novogent/ui/components/segmented";
import { Select } from "@novogent/ui/components/select";
import { Link } from "@tanstack/react-router";
import { useId, type ReactNode } from "react";

import { Field } from "./controls";

const link = "font-medium text-ink underline underline-offset-2";

/** What starts a routine: its time, or something that happens, with what that has to be. */
export function StartFields({
  botId,
  botName,
  draft,
  onChange,
  owner,
}: {
  botId: string;
  botName: string;
  draft: RoutineDraft;
  onChange: (draft: RoutineDraft) => void;
  /** An address other services call is an owner's to open. */
  owner: boolean;
}) {
  const { t } = useTranslation();
  const { starts } = draft;
  const choices: StartChoice[] = [
    "mail",
    "calendar",
    "row",
    "item",
    "page",
    ...(owner ? (["call"] as const) : []),
  ];
  return (
    <>
      <Segmented
        legend={t("routines.starts.legend")}
        value={starts ? "event" : "time"}
        onChange={(value) => {
          if ((value === "event") !== (starts !== null))
            onChange(withStart(draft, value === "event" ? "mail" : null));
        }}
        options={(["time", "event"] as const).map((value) => ({
          value,
          label: t(`routines.starts.by.${value}`),
          name: t(`routines.starts.by.${value}`),
        }))}
      />
      {starts ? (
        <>
          <Part label={t("routines.starts.what")}>
            {({ id }) => (
              <Select
                id={id}
                name="routine-start"
                value={starts.kind}
                onValueChange={(kind) => onChange(withStart(draft, kind))}
                options={choices.map((kind) => ({
                  value: kind,
                  label: t(`routines.starts.choice.${kind}`),
                }))}
                className="h-12"
              />
            )}
          </Part>
          <Details
            key={starts.kind}
            botId={botId}
            botName={botName}
            start={starts}
            onChange={(change) => onChange({ ...draft, starts: { ...starts, ...change } })}
          />
          {looksAtApp(draft) && (starts.kind !== "item" || starts.item) ? (
            <Wanted
              start={starts}
              botName={botName}
              onChange={(change) => onChange({ ...draft, starts: { ...starts, ...change } })}
            />
          ) : null}
          {looksAtApp(draft) ? <Preview botId={botId} start={starts} /> : null}
        </>
      ) : null}
    </>
  );
}

/** One field of the form, its sentence under it read out with it. */
function Part({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: string;
  children: (ids: { id: string; describedBy: string | undefined }) => ReactNode;
}) {
  const id = useId();
  const note = useId();
  return (
    <Field label={label} labelFor={id}>
      {children({ id, describedBy: hint ? note : undefined })}
      {hint ? (
        <p id={note} className="px-4 text-footnote text-pretty text-ink-2">
          {hint}
        </p>
      ) : null}
    </Field>
  );
}

interface PartProps {
  start: StartDraft;
  onChange: (change: Partial<StartDraft>) => void;
  botName: string;
}

/** What each start asks for by itself. */
function Details({ botId, botName, start, onChange }: PartProps & { botId: string }) {
  const { t } = useTranslation();
  const { connected } = useReadyStarts(botId);
  const note = "px-4 text-footnote text-pretty text-ink-2";
  const missing =
    connected(start.kind) === false ? (
      <p role="status" data-start-unconnected className={note}>
        {t("routines.starts.notConnected", { name: botName })}{" "}
        <Link to="/bots/$botId/connections" params={{ botId }} className={link}>
          {t("routines.starts.connect")}
        </Link>
      </p>
    ) : null;
  switch (start.kind) {
    case "mail":
      return (
        <>
          {missing}
          <Text
            name="from"
            value={start.from}
            onChange={(from) => onChange({ from })}
            label={t("routines.starts.from")}
            hint={t("routines.starts.fromNote")}
          />
        </>
      );
    case "calendar":
      return (
        <>
          {missing}
          <Part label={t("routines.starts.moment")}>
            {({ id }) => (
              <Select
                id={id}
                name="start-moment"
                value={start.moment === "new" ? "new" : String(start.minutes)}
                onValueChange={(value) =>
                  onChange(
                    value === "new"
                      ? { moment: "new" }
                      : { moment: "soon", minutes: Number(value) },
                  )
                }
                options={[
                  { value: "new", label: t("routines.starts.momentNew") },
                  ...[...new Set([...SOON_MINUTES, start.minutes])]
                    .sort((a, b) => a - b)
                    .map((minutes) => ({
                      value: String(minutes),
                      label:
                        minutes % 60 === 0
                          ? t("routines.starts.momentHours", { count: minutes / 60 })
                          : t("routines.starts.momentMinutes", { count: minutes }),
                    })),
                ]}
                className="h-12"
              />
            )}
          </Part>
        </>
      );
    case "row":
      return (
        <>
          {missing}
          <Text
            name="table"
            value={start.table}
            onChange={(table) => onChange({ table })}
            label={t("routines.starts.table")}
            hint={t("routines.starts.tableNote")}
            address
          />
          <Text
            name="sheet"
            value={start.sheet}
            onChange={(sheet) => onChange({ sheet })}
            label={t("routines.starts.sheet")}
            hint={t("routines.starts.sheetNote")}
          />
        </>
      );
    case "item":
      return (
        <p className={note}>
          {start.item
            ? t("routines.starts.itemSet", {
                name: botName,
                app: start.item.app.replace(/^mcp:/, ""),
              })
            : t("routines.starts.itemAsk", { name: botName })}{" "}
          {start.item ? null : (
            <Link to="/bots/$botId" params={{ botId }} className={link}>
              {t("routines.detail.openChat")}
            </Link>
          )}
        </p>
      );
    case "page":
      return (
        <Text
          name="page"
          value={start.page}
          onChange={(page) => onChange({ page })}
          label={t("routines.starts.page")}
          hint={t("routines.starts.pageNote", { name: botName })}
          address
        />
      );
    case "call":
      return <p className={note}>{t("routines.starts.callNote")}</p>;
  }
}

/** The words it has to hold and, in plain words, what it has to be. */
function Wanted({ start, botName, onChange }: PartProps) {
  const { t } = useTranslation();
  return (
    <>
      <Text
        name="about"
        value={start.about}
        onChange={(about) => onChange({ about })}
        label={t("routines.starts.about")}
        hint={t("routines.starts.aboutNote")}
      />
      <Part
        label={t("routines.starts.condition")}
        hint={t("routines.starts.conditionNote", { name: botName })}
      >
        {({ id, describedBy }) => (
          <Textarea
            id={id}
            data-field="start-condition"
            value={start.condition}
            maxLength={500}
            rows={2}
            placeholder={t("routines.starts.conditionHint")}
            aria-describedby={describedBy}
            onChange={(event) => onChange({ condition: event.target.value })}
          />
        )}
      </Part>
    </>
  );
}

function Text({
  name,
  label,
  hint,
  value,
  onChange,
  address = false,
}: {
  name: string;
  label: string;
  hint: string;
  value: string;
  onChange: (value: string) => void;
  /** A web address, which reads from the left in every language. */
  address?: boolean;
}) {
  return (
    <Part label={label} hint={hint}>
      {({ id, describedBy }) => (
        <Input
          id={id}
          data-field={`start-${name}`}
          value={value}
          maxLength={address ? 500 : 900}
          autoComplete="off"
          {...(address
            ? {
                dir: "ltr" as const,
                inputMode: "url" as const,
                autoCapitalize: "none",
                spellCheck: false,
              }
            : {})}
          aria-describedby={describedBy}
          onChange={(event) => onChange(event.target.value)}
        />
      )}
    </Part>
  );
}

/** What the last week would have started, so a wide or an empty choice shows before it is saved. */
function Preview({ botId, start }: { botId: string; start: StartDraft }) {
  const { connected } = useReadyStarts(botId);
  const preview = useStartPreview(botId, start, connected(start.kind));
  if (!preview) return null;
  return (
    <div
      role="status"
      data-start-preview={preview.state}
      className="rounded-xl bg-fill-1 px-4 py-3 text-footnote"
    >
      <p className={preview.state === "trouble" ? "text-danger" : "font-medium"}>{preview.text}</p>
      {preview.titles.length ? (
        <ul className="mt-1 list-disc ps-5 text-ink-2">
          {preview.titles.map((title, at) => (
            <li key={at} className="break-words">
              {title}
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
