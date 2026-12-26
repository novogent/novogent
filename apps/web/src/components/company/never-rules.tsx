import { neverToSchema, neverWhatSchema, type NeverRule } from "@novogent/api/schemas/never-rules";
import {
  useNeverExample,
  useNeverForm,
  useNeverRules,
  useNeverWords,
  type NeverDraft,
} from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button, IconButton } from "@novogent/ui/components/button";
import { Field, Input, Textarea } from "@novogent/ui/components/field";
import { Segmented } from "@novogent/ui/components/segmented";
import { Select, type SelectOption } from "@novogent/ui/components/select";
import { cn } from "@novogent/ui/lib/utils";
import { Ban, Plus, X } from "lucide-react";
import { useContext, useMemo, useState, type KeyboardEvent } from "react";

import { Sheet } from "@/components/bot-page/sheet";
import { useBotOptions } from "@/components/bot-options";
import { IconDisc } from "@/components/icon-disc";
import { ShellContext } from "@/components/shell/shell-context";
import { Notice } from "@/components/states";
import { useBotNames } from "@/lib/use-bot-names";

/**
 * What Bots never do, on the operating policy page: each rule as a sentence, and what no rule can
 * stop. Owners add one with its sheet, take one away with its undo and try an example; everybody
 * else reads the rules of their Bots.
 */
export function NeverRules({ canEdit, wide }: { canEdit: boolean; wide: boolean }) {
  const { t } = useTranslation();
  const name = useBotNames();
  const words = useNeverWords(name);
  const never = useNeverRules();
  const [open, setOpen] = useState<"add" | "try" | null>(null);
  const roster = useContext(ShellContext)?.roster.rows;
  const options = useBotOptions(useMemo(() => roster?.map(({ bot }) => bot), [roster]));
  const { rules } = never;
  return (
    <section
      id="never"
      aria-labelledby="never-title"
      className={wide ? "card pt-5 ps-6 pe-4 pb-4.5" : "card pt-4 ps-4 pe-2 pb-4"}
    >
      <h2 id="never-title" className="font-heading text-body compact:text-title">
        {t("company.policy.never.title")}
      </h2>
      <p className="mt-0.5 me-2 text-footnote text-pretty text-ink-2 compact:text-subhead">
        {t("company.policy.never.about")}
      </p>
      {never.list.isError ? (
        <div role="alert" className="mt-2.5 me-2 flex flex-wrap items-center gap-x-3 gap-y-2">
          <p className="text-footnote text-danger">{t("company.policy.never.unread")}</p>
          <Button size="sm" data-action="retry-never" onClick={() => void never.list.refetch()}>
            {t("common.retry")}
          </Button>
        </div>
      ) : null}
      {rules.length > 0 ? (
        <ul className="mt-1.5">
          {rules.map((rule) => (
            <li
              key={rule.id}
              data-never={rule.id}
              className="flex items-center gap-2.5 py-2.5 not-first:separator-t"
            >
              <IconDisc icon={Ban} />
              <span className="min-w-0 flex-1">
                <span className="block text-subhead break-words">{words.sentence(rule)}</span>
                <span className="block text-footnote break-words text-ink-2">
                  {words.scope(rule)}
                </span>
              </span>
              {canEdit ? (
                <IconButton
                  size="lg"
                  data-action="remove-never"
                  label={t("company.policy.never.remove", { rule: words.sentence(rule) })}
                  disabled={never.removing === rule.id}
                  onClick={() => never.remove(rule)}
                  className="text-ink-3"
                >
                  <X strokeWidth={2} aria-hidden />
                </IconButton>
              ) : null}
            </li>
          ))}
        </ul>
      ) : null}
      {canEdit ? (
        <div className="mt-3 me-2 flex flex-wrap gap-2">
          <Button
            data-action="add-never"
            disabled={options.length === 0}
            onClick={() => setOpen("add")}
            icon={<Plus strokeWidth={2.25} aria-hidden />}
          >
            {t("company.policy.never.add")}
          </Button>
          {rules.length > 0 ? (
            <Button
              variant="quiet"
              data-action="try-never"
              disabled={options.length === 0}
              onClick={() => setOpen("try")}
            >
              {t("company.policy.never.try")}
            </Button>
          ) : null}
        </div>
      ) : null}
      <p className="mt-2.5 me-2 text-caption text-pretty text-ink-3 compact:text-footnote">
        {t("company.policy.never.limits")}
      </p>
      <Sheet
        open={open === "add"}
        onOpenChange={(on) => (on ? null : setOpen(null))}
        title={t("company.policy.never.addTitle")}
        width="wide"
      >
        {open === "add" ? <AddRule bots={options} onSaved={() => setOpen(null)} /> : null}
      </Sheet>
      <Sheet
        open={open === "try"}
        onOpenChange={(on) => (on ? null : setOpen(null))}
        title={t("company.policy.never.try")}
        description={t("company.policy.never.tryAbout")}
        width="wide"
      >
        {open === "try" ? <TryExample bots={options} rules={rules} /> : null}
      </Sheet>
    </section>
  );
}

/** The policy page is one form, so Enter in a field of these sheets must not save the policy. */
const keepEnter = (event: KeyboardEvent<HTMLInputElement>, then: () => void) => {
  if (event.key !== "Enter" || event.nativeEvent.isComposing) return;
  event.preventDefault();
  then();
};

function AddRule({ bots, onSaved }: { bots: SelectOption<string>[]; onSaved: () => void }) {
  const { t } = useTranslation();
  const words = useNeverWords(useBotNames());
  const form = useNeverForm(
    useMemo(() => bots.map(({ value }) => value), [bots]),
    onSaved,
  );
  const { draft } = form;
  return (
    <div className="space-y-4" data-never-form>
      <BotsPart draft={draft} bots={bots} />
      <ActionPart draft={draft} />
      {draft.what === "remove" ? null : (
        <div className="space-y-2.5">
          <p className="text-subhead font-medium">{t("company.policy.never.to.label")}</p>
          <Segmented
            legend={t("company.policy.never.to.label")}
            value={form.to}
            options={neverToSchema.options.map((value) => ({
              value,
              label: t(`company.policy.never.to.${value}`),
              name: t(`company.policy.never.to.${value}Name`),
            }))}
            onChange={form.setTo}
          />
          {form.to === "anyone" ? null : (
            <Field
              label={t(`company.policy.never.addresses.${form.to}`)}
              hint={t("company.policy.never.addresses.hint")}
              error={form.error}
            >
              {({ id, describedBy, invalid }) => (
                <Textarea
                  id={id}
                  name="addresses"
                  rows={2}
                  autoComplete="off"
                  autoCapitalize="none"
                  spellCheck={false}
                  aria-describedby={describedBy}
                  aria-invalid={invalid}
                  value={form.text}
                  onChange={(event) => form.setText(event.target.value)}
                  className="min-h-20"
                />
              )}
            </Field>
          )}
        </div>
      )}
      {form.readable ? (
        <div className="rounded-xl bg-fill-1 px-4 py-3" data-never-sentence>
          <p className="text-subhead break-words">{words.sentence(form.rule)}</p>
          <p className="text-footnote break-words text-ink-2">{words.scope(form.rule)}</p>
        </div>
      ) : null}
      {form.incomplete ? (
        <p role="alert" className="text-footnote text-danger">
          {t("company.policy.never.incomplete")}
        </p>
      ) : null}
      <Button
        variant="primary"
        size="lg"
        data-action="save-never"
        busy={form.saving}
        onClick={form.save}
      >
        {t("company.policy.never.save")}
      </Button>
    </div>
  );
}

/** Every Bot, or some of them, each taken off by its own button. */
function BotsPart({ draft, bots }: { draft: NeverDraft; bots: SelectOption<string>[] }) {
  const { t } = useTranslation();
  const chosen = draft.bots;
  const left = bots.filter(({ value }) => !chosen?.includes(value));
  return (
    <div className="space-y-2.5">
      <p className="text-subhead font-medium">{t("company.policy.never.who.label")}</p>
      <Segmented
        legend={t("company.policy.never.who.label")}
        value={chosen === null ? "all" : "some"}
        options={(["all", "some"] as const).map((value) => ({
          value,
          label: t(`company.policy.never.who.${value}`),
          name: t(`company.policy.never.who.${value}`),
        }))}
        onChange={(value) => draft.setBots(value === "all" ? null : [])}
      />
      {chosen === null ? null : (
        <>
          {chosen.length > 0 ? (
            <ul className="flex flex-wrap gap-2">
              {chosen.map((id) => {
                const bot = bots.find(({ value }) => value === id);
                return (
                  <li
                    key={id}
                    className="flex min-h-11 items-center gap-2 rounded-full bg-fill-1 ps-2 text-subhead"
                  >
                    {bot?.lead}
                    {bot?.label ?? id}
                    <IconButton
                      size="lg"
                      label={t("company.policy.never.who.off", { bot: bot?.label ?? id })}
                      onClick={() => draft.setBots(chosen.filter((each) => each !== id))}
                    >
                      <X aria-hidden />
                    </IconButton>
                  </li>
                );
              })}
            </ul>
          ) : null}
          {left.length > 0 ? (
            <Select
              name="bot"
              aria-label={t("company.policy.never.who.pick")}
              placeholder={t("company.policy.never.who.pick")}
              value={null}
              options={left}
              onValueChange={(id) => draft.setBots([...chosen, id])}
            />
          ) : null}
        </>
      )}
    </div>
  );
}

/** What is forbidden and in which connection, as a rule and an example of one both say it. */
function ActionPart({ draft, onChange }: { draft: NeverDraft; onChange?: () => void }) {
  const { t } = useTranslation();
  const one = draft.what === "tool";
  return (
    <div className="space-y-2.5">
      <p className="text-subhead font-medium">{t("company.policy.never.what.label")}</p>
      <Segmented
        legend={t("company.policy.never.what.label")}
        value={draft.what}
        options={neverWhatSchema.options.map((value) => ({
          value,
          label: t(`company.policy.never.what.${value}`),
          name: t(`company.policy.never.what.${value}Name`),
        }))}
        onChange={(value) => {
          draft.setWhat(value);
          onChange?.();
        }}
      />
      <Select
        name="connection"
        aria-label={t("company.policy.never.where")}
        placeholder={t("company.policy.never.where")}
        value={one && draft.connection === "" ? null : draft.connection}
        disabled={one && draft.connections.length === 0}
        options={[
          ...(one ? [] : [{ value: "", label: t("company.policy.never.anywhere") }]),
          ...draft.connections,
        ]}
        onValueChange={(value) => {
          draft.setConnection(value);
          onChange?.();
        }}
      />
      {one && draft.connection ? (
        <Select
          name="tool"
          aria-label={t("company.policy.never.tool")}
          placeholder={t(
            draft.readingTools ? "company.policy.never.reading" : "company.policy.never.tool",
          )}
          value={draft.tool || null}
          disabled={draft.tools.length === 0}
          options={draft.tools}
          onValueChange={(value) => {
            draft.setTool(value);
            onChange?.();
          }}
        />
      ) : null}
      {draft.noTools || (one && !draft.reading && draft.connections.length === 0) ? (
        <p role="status" className="text-footnote text-pretty text-ink-2">
          {t(draft.noTools ? "company.policy.never.noTools" : "company.policy.never.noConnection")}
        </p>
      ) : null}
    </div>
  );
}

function TryExample({ bots, rules }: { bots: SelectOption<string>[]; rules: NeverRule[] }) {
  const { t } = useTranslation();
  const words = useNeverWords(useBotNames());
  const example = useNeverExample(
    useMemo(() => bots.map(({ value }) => value), [bots]),
    rules,
  );
  const { answer, draft } = example;
  const run = () => {
    if (example.ready && !example.asking) example.run();
  };
  return (
    <div className="space-y-4" data-never-example>
      <Field label={t("company.policy.never.example.bot")}>
        {({ id }) => (
          <Select
            id={id}
            name="example-bot"
            value={example.bot}
            options={bots}
            onValueChange={example.setBot}
          />
        )}
      </Field>
      <ActionPart draft={draft} onChange={example.forget} />
      {draft.what === "remove" ? null : (
        <Field
          label={t("company.policy.never.example.to")}
          hint={t("company.policy.never.example.toHint")}
        >
          {({ id, describedBy }) => (
            <Input
              id={id}
              name="example-to"
              autoComplete="off"
              autoCapitalize="none"
              spellCheck={false}
              aria-describedby={describedBy}
              value={example.to}
              onChange={(event) => example.setTo(event.target.value)}
              onKeyDown={(event) => keepEnter(event, run)}
            />
          )}
        </Field>
      )}
      <Button
        variant="primary"
        size="lg"
        data-action="run-never-example"
        disabled={!example.ready}
        busy={example.asking}
        onClick={run}
      >
        {t("company.policy.never.example.run")}
      </Button>
      <div role="status" className={cn(!example.failed && answer === undefined && "hidden")}>
        {example.failed ? (
          <Notice tone="danger">{t("company.policy.never.example.failed")}</Notice>
        ) : answer === undefined ? null : answer === null ? (
          <Notice data-never-answer="goes">{t("company.policy.never.example.goes")}</Notice>
        ) : (
          <Notice tone="warning" data-never-answer="refused">
            {answer.rule
              ? t("company.policy.never.example.refused", { rule: words.sentence(answer.rule) })
              : t("company.policy.never.example.unread")}
          </Notice>
        )}
      </div>
    </div>
  );
}
