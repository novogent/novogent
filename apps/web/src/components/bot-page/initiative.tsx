import { INITIATIVE_MAX } from "@novogent/api/schemas/initiative";
import { useInitiative } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui/components/button";
import { Field, Textarea } from "@novogent/ui/components/field";
import { Select } from "@novogent/ui/components/select";
import { Link } from "@tanstack/react-router";
import { Plus } from "lucide-react";

import { Section } from "@/components/page";
import { LoadError } from "@/components/states";

/**
 * What the Bot brings up by itself: when it speaks up, what to raise and leave out in the person's
 * own words, and what the Bot made of the ratings of its cards.
 */
export function InitiativeSection({ botId, name }: { botId: string; name: string }) {
  const { t } = useTranslation();
  const { read, busy, advice, wishes, learned } = useInitiative(botId);
  return (
    <Section title={t("botPage.initiative.title")} id="initiative">
      {read.isError ? (
        <LoadError
          message={t("botPage.initiative.loadError")}
          retry={t("common.retry")}
          onRetry={() => void read.refetch()}
        />
      ) : (
        <div className="card space-y-5 p-4" aria-busy={read.isPending}>
          <Field label={t("botPage.initiative.advice")} hint={advice.hint}>
            {({ id, describedBy }) => (
              <Select
                id={id}
                name="bot-advice"
                value={advice.value}
                options={advice.options}
                disabled={!read.isSuccess}
                onValueChange={(next) => next && advice.choose(next)}
                aria-describedby={describedBy}
              />
            )}
          </Field>

          <div className="space-y-2">
            <Field
              label={t("botPage.initiative.wishes")}
              hint={t("botPage.initiative.wishesHint", { name })}
            >
              {({ id, describedBy }) => (
                <Textarea
                  id={id}
                  name="bot-wishes"
                  value={wishes.value}
                  maxLength={INITIATIVE_MAX}
                  disabled={!read.isSuccess}
                  onChange={(event) => wishes.edit(event.target.value)}
                  aria-describedby={describedBy}
                />
              )}
            </Field>
            <ul
              aria-label={t("botPage.initiative.examplesLabel")}
              className="flex flex-wrap gap-2 pointer-coarse:gap-y-4 pointer-coarse:py-2"
            >
              {wishes.examples.map((example) => (
                <li key={example.name} className="max-w-full">
                  <Button
                    size="sm"
                    data-example={example.name}
                    disabled={!read.isSuccess}
                    icon={<Plus aria-hidden strokeWidth={2} />}
                    onClick={() => wishes.add(example.text)}
                    className="max-w-full"
                  >
                    <span className="truncate">{example.text}</span>
                  </Button>
                </li>
              ))}
            </ul>
            {wishes.changed ? (
              <TextActions
                name="wishes"
                busy={busy}
                saving={wishes.saving}
                onSave={wishes.save}
                onDiscard={wishes.drop}
              />
            ) : null}
          </div>

          <div className="space-y-2">
            <Field
              label={t("botPage.initiative.learned")}
              hint={
                learned.known || learned.changed
                  ? t("botPage.initiative.learnedHint", { name })
                  : t("botPage.initiative.learnedNone", { name })
              }
            >
              {({ id, describedBy }) => (
                <Textarea
                  id={id}
                  name="bot-learned"
                  value={learned.value}
                  maxLength={INITIATIVE_MAX}
                  disabled={!read.isSuccess}
                  onChange={(event) => learned.edit(event.target.value)}
                  aria-describedby={describedBy}
                />
              )}
            </Field>
            {learned.changed ? (
              <TextActions
                name="learned"
                busy={busy}
                saving={learned.saving}
                onSave={learned.save}
                onDiscard={learned.drop}
              />
            ) : learned.known ? (
              <Button size="sm" name="clear-learned" disabled={busy} onClick={learned.clear}>
                {t("botPage.initiative.clear")}
              </Button>
            ) : null}
          </div>

          <div className="space-y-1 text-footnote text-pretty text-ink-2">
            <p>{t("botPage.initiative.always", { name })}</p>
            <p>
              {t("botPage.initiative.onlyMe")}{" "}
              <Link to="/company/rules" className="font-medium text-accent hover:underline">
                {t("botPage.initiative.ownRules")}
              </Link>
            </p>
          </div>
        </div>
      )}
    </Section>
  );
}

function TextActions({
  name,
  busy,
  saving,
  onSave,
  onDiscard,
}: {
  name: string;
  busy: boolean;
  saving: boolean;
  onSave: () => void;
  onDiscard: () => void;
}) {
  const { t } = useTranslation();
  return (
    <div className="flex gap-2">
      <Button
        variant="primary"
        size="sm"
        name={`save-${name}`}
        busy={saving}
        disabled={busy}
        onClick={onSave}
      >
        {t("botPage.initiative.save")}
      </Button>
      <Button
        variant="quiet"
        size="sm"
        name={`discard-${name}`}
        disabled={busy}
        onClick={onDiscard}
      >
        {t("botPage.look.discard")}
      </Button>
    </div>
  );
}
