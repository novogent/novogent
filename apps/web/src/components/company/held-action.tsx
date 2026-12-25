import type { DecisionView } from "@novogent/api/schemas/company";
import { draftBasisOf } from "@novogent/api/schemas/draft-basis";
import type { HeldAction } from "@novogent/api/schemas/held-action";
import {
  drawnAction,
  goesTo,
  hidesArguments,
  sourceLine,
  useHeldActionWords,
} from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import {
  AlignLeft,
  CalendarDays,
  Clock,
  Mail,
  MapPin,
  Paperclip,
  Users,
  type LucideIcon,
} from "lucide-react";
import type { ReactNode } from "react";

import { Markdown } from "@/components/chat/markdown";

/** One fact of a mail's head or of what the drawing has no place for: its name, then its words. */
function Row({ name, children }: { name: string; children: ReactNode }) {
  return (
    <div className="flex gap-3 py-1.5">
      <dt className="w-20 shrink-0 text-ink-2 first-letter:uppercase">{name}</dt>
      <dd className="min-w-0 flex-1 break-words whitespace-pre-wrap">{children}</dd>
    </div>
  );
}

/** One fact of an invitation behind its icon, which `name` says to a screen reader. */
function Fact({ Icon, name, children }: { Icon: LucideIcon; name: string; children: ReactNode }) {
  return (
    <div className="flex gap-3 py-1.5">
      <dt className="flex-none pt-0.5">
        <Icon aria-hidden className="size-4 text-ink-2" />
        <span className="sr-only">{name}</span>
      </dt>
      <dd className="min-w-0 flex-1 break-words whitespace-pre-wrap">{children}</dd>
    </div>
  );
}

/** A table of the call's values, which scrolls inside the card where it is wider. */
function Table({ label, head, rows }: { label: string; head?: string[]; rows: string[][] }) {
  return (
    <section
      aria-label={label}
      // Its own scroller, so the arrow keys reach what is off its side.
      tabIndex={0}
      className="my-1.5 overflow-x-auto rounded-md border border-line"
    >
      <table className="w-full border-collapse text-start tabular-nums">
        {head ? (
          <thead>
            <tr>
              {head.map((cell) => (
                <th
                  key={cell}
                  scope="col"
                  className="px-2.5 py-1.5 text-start font-medium text-ink-2"
                >
                  {cell}
                </th>
              ))}
            </tr>
          </thead>
        ) : null}
        <tbody>
          {rows.map((row, at) => (
            <tr key={`${at} ${row[0] ?? ""}`} className="border-t border-line first:border-t-0">
              {row.map((cell, column) => (
                <td
                  key={`${column} ${cell}`}
                  className="px-2.5 py-1.5 align-top whitespace-pre-wrap"
                >
                  {cell}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}

function Drawing({ view, action }: { view: DecisionView; action: HeldAction }) {
  const { t } = useTranslation();
  const words = useHeldActionWords();
  const to = goesTo(view, action).join("\n");
  switch (action.kind) {
    case "mail":
      return (
        <>
          <dl>
            <Row name={t("company.decisions.held.to")}>{to}</Row>
            {action.cc.length > 0 ? (
              <Row name={t("company.decisions.held.cc")}>{action.cc.join("\n")}</Row>
            ) : null}
            {action.bcc.length > 0 ? (
              <Row name={t("company.decisions.held.bcc")}>{action.bcc.join("\n")}</Row>
            ) : null}
            <Row name={t("company.decisions.held.subject")}>
              <span className="font-medium">
                {action.subject ?? t("company.decisions.held.noSubject")}
              </span>
            </Row>
          </dl>
          <p className="mt-1.5 border-t border-line pt-3 pb-1.5 break-words whitespace-pre-wrap">
            {action.body}
          </p>
          <Files files={action.files} />
        </>
      );
    case "message":
      return (
        <>
          <dl>
            <Row name={t("company.decisions.held.to")}>{to}</Row>
          </dl>
          <blockquote className="mt-1.5 border-t border-line pt-3 pb-1.5 break-words whitespace-pre-wrap">
            {action.text}
          </blockquote>
          <Files files={action.files} />
        </>
      );
    case "invitation":
      return (
        <>
          {action.title ? (
            <p className="pt-1.5 font-heading text-body font-medium break-words">{action.title}</p>
          ) : null}
          <dl>
            <Fact Icon={Clock} name={t("company.decisions.held.when")}>
              {words.when(action)}
            </Fact>
            {action.place ? (
              <Fact Icon={MapPin} name={t("company.decisions.held.place")}>
                {action.place}
              </Fact>
            ) : null}
            <Fact Icon={Users} name={t("company.decisions.held.guests")}>
              {action.guests.length > 0
                ? action.guests.join("\n")
                : t("company.decisions.held.noGuests")}
            </Fact>
            {action.calendar ? (
              <Fact Icon={CalendarDays} name={t("company.decisions.held.calendar")}>
                {words.calendar(action.calendar)}
              </Fact>
            ) : null}
            {action.guests.length > 0 ? (
              <Fact Icon={Mail} name={t("company.decisions.held.mailed")}>
                {words.tells(action)}
              </Fact>
            ) : null}
            {action.details ? (
              <Fact Icon={AlignLeft} name={t("company.decisions.held.details")}>
                {action.details}
              </Fact>
            ) : null}
          </dl>
        </>
      );
    case "change":
      return (
        <Table
          label={t("company.decisions.held.changes")}
          head={[
            t("company.decisions.held.field"),
            t("company.decisions.held.before"),
            t("company.decisions.held.after"),
          ]}
          rows={action.rows.map((row) => [row.field, row.before, row.after])}
        />
      );
    case "cells":
      return (
        <>
          {action.place ? <p className="pt-1.5 font-medium">{action.place}</p> : null}
          <Table label={t("company.decisions.held.cells")} rows={action.rows} />
        </>
      );
  }
}

function Files({ files }: { files: string[] }) {
  const { t } = useTranslation();
  if (files.length === 0) return null;
  return (
    <dl>
      <Fact Icon={Paperclip} name={t("company.decisions.held.files")}>
        {files.join("\n")}
      </Fact>
    </dl>
  );
}

/**
 * What the Bot said the message rests on and where it is not sure. A line it left empty is not
 * there: no doubt named is no promise that everything is certain.
 */
export function DraftBasisLines({ view }: { view: DecisionView }) {
  const { t } = useTranslation();
  const basis = draftBasisOf(view);
  if (!basis) return null;
  return (
    <dl className="mt-2 flex flex-col gap-1 px-1 text-footnote text-pretty break-words select-text">
      {basis.basedOn.length > 0 ? (
        <div data-draft-based-on>
          <dt className="font-medium text-ink-2">{t("company.decisions.held.basedOn")}</dt>
          <dd>
            <Markdown text={sourceLine(basis.basedOn)} />
          </dd>
        </div>
      ) : null}
      {basis.unsure.length > 0 ? (
        <div data-draft-unsure>
          <dt className="font-medium text-ink-2">{t("company.decisions.held.unsure")}</dt>
          <dd className="font-medium">{basis.unsure.join(", ")}</dd>
        </div>
      ) : null}
    </dl>
  );
}

/**
 * What a held send makes, drawn as that thing: a mail, a message, an invitation, changed values or
 * table cells. A call that cannot be read whole keeps its text, and says when it holds more.
 */
export function HeldActionView({ view }: { view: DecisionView }) {
  const { t } = useTranslation();
  const words = useHeldActionWords();
  const action = drawnAction(view);
  const frame = "rounded-lg bg-fill-2 px-3 py-1.5 text-subhead font-normal select-text";
  if (!action)
    return view.detail ? (
      <div data-held="text" className={frame}>
        <blockquote className="py-0.5 text-pretty break-words whitespace-pre-wrap">
          {view.detail}
        </blockquote>
        {hidesArguments(view) ? (
          <details className="mt-1.5 border-t border-line text-footnote">
            <summary className="flex min-h-11 cursor-pointer items-center font-medium select-none">
              {t("company.decisions.held.whole")}
            </summary>
            <pre className="pb-2 font-mono break-words whitespace-pre-wrap">
              {JSON.stringify(view.data?.args, null, 2)}
            </pre>
          </details>
        ) : null}
      </div>
    ) : null;
  return (
    <div data-held={action.kind} className={frame}>
      <Drawing view={view} action={action} />
      {action.more.length > 0 ? (
        <dl className="mt-1.5 border-t border-line py-1 text-footnote">
          {action.more.map((each) => (
            <Row key={each.name} name={each.name}>
              {words.value(each)}
            </Row>
          ))}
        </dl>
      ) : null}
    </div>
  );
}
