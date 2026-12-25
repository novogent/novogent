import type { ReviewedFind } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui/components/button";
import { Input } from "@novogent/ui/components/field";
import { Segmented } from "@novogent/ui/components/segmented";
import { useEffect, useId, useRef } from "react";

type Change = (id: string, next: Partial<Pick<ReviewedFind, "replacement" | "kept">>) => void;

/**
 * The private details in the parts a person is about to share, each in its sentence with the words
 * that would replace it. Making the link takes them all; a person changes one or keeps it.
 */
export function ShareReview({
  name,
  finds,
  onChange,
  onShare,
  onBack,
  busy,
}: {
  name: string;
  finds: readonly ReviewedFind[];
  onChange: Change;
  onShare: () => void;
  onBack: () => void;
  busy: boolean;
}) {
  const { t } = useTranslation();
  const titleId = useId();
  const title = useRef<HTMLHeadingElement>(null);
  // It takes the place of the parts, where the pressed button stood.
  useEffect(() => title.current?.focus(), []);
  return (
    <section aria-labelledby={titleId} data-share-review className="flex flex-col gap-4">
      <div className="space-y-1 px-1">
        <h3 id={titleId} ref={title} tabIndex={-1} className="text-body font-semibold outline-none">
          {t("botEditor.share.review.title")}
        </h3>
        <p className="text-subhead text-pretty text-ink-2">
          {t("botEditor.share.review.intro", { name })}
        </p>
      </div>
      <ul className="card py-1">
        {finds.map((find) => (
          <Find key={find.id} find={find} onChange={onChange} />
        ))}
      </ul>
      <p className="px-1 text-footnote text-pretty text-ink-2">
        {t("botEditor.share.review.limit")}
      </p>
      <div className="grid gap-2">
        <Button variant="primary" size="lg" busy={busy} data-share-reviewed onClick={onShare}>
          {busy ? t("botEditor.share.creating") : t("botEditor.share.review.create")}
        </Button>
        <Button size="lg" disabled={busy} onClick={onBack}>
          {t("botEditor.share.review.back")}
        </Button>
      </div>
    </section>
  );
}

function Find({ find, onChange }: { find: ReviewedFind; onChange: Change }) {
  const { t } = useTranslation();
  const noteId = useId();
  const { id, kind, text, before, after, place, name, times, replacement, kept } = find;
  const where =
    place === "skill" || place === "routine"
      ? t(`botEditor.share.review.${place}`, { name: name ?? "" })
      : t(`botEditor.share.review.${place}`);
  const note =
    kind === "key"
      ? t("botEditor.share.review.keyStays")
      : kept
        ? t("botEditor.share.review.kept")
        : null;
  return (
    <li data-share-find={kind} className="space-y-2.5 px-4 py-3 not-first:separator-t">
      <div className="space-y-0.5">
        <p className="text-subhead font-medium">{t(`botEditor.share.review.kind.${kind}`)}</p>
        <p className="text-footnote text-ink-2 [overflow-wrap:anywhere]">
          {where}
          {times > 1 ? `, ${t("botEditor.share.review.times", { count: times })}` : null}
        </p>
      </div>
      <p
        dir="auto"
        className="rounded-xl bg-fill-1 px-3.5 py-2.5 text-subhead whitespace-pre-wrap text-ink-2 [overflow-wrap:anywhere]"
      >
        {before}
        <mark className="bg-transparent font-semibold text-ink underline decoration-2 underline-offset-3">
          {text}
        </mark>
        {after}
      </p>
      <div className="flex flex-wrap items-center gap-2">
        {kind === "key" ? null : (
          <Segmented
            legend={t("botEditor.share.review.choice", { text })}
            value={kept ? "keep" : "replace"}
            options={(["replace", "keep"] as const).map((value) => ({
              value,
              label: t(`botEditor.share.review.${value}`),
              name: t(`botEditor.share.review.${value}`),
            }))}
            onChange={(value) => onChange(id, { kept: value === "keep" })}
          />
        )}
        {kept ? null : (
          <Input
            name="replacement"
            dir="auto"
            maxLength={200}
            value={replacement}
            aria-label={t("botEditor.share.review.with", { text })}
            aria-describedby={note ? noteId : undefined}
            onChange={(event) => onChange(id, { replacement: event.target.value })}
            className="min-w-40 flex-1"
          />
        )}
      </div>
      {note ? (
        <p id={noteId} className="text-footnote text-pretty text-ink-2">
          {note}
        </p>
      ) : null}
    </li>
  );
}
