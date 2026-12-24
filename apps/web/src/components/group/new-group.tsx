import { GROUP_MAX_MEMBERS, GROUP_NAME_MAX } from "@novogent/api/schemas/groups";
import { useNewGroup } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { hueForBot } from "@novogent/tokens";
import { Button, buttonVariants } from "@novogent/ui/components/button";
import { Input } from "@novogent/ui/components/field";
import { Link, useNavigate } from "@tanstack/react-router";
import { useId } from "react";

import { BotFace } from "@/components/bot-face";
import { Page } from "@/components/page";
import { useBotMachines } from "@/components/roster/machines";
import { useShell } from "@/components/shell/shell-context";
import { EmptyState, ListSkeleton, LoadError, Notice } from "@/components/states";

import { BotCheckRow } from "./bot-check-row";
import { FaceStack } from "./faces";
import { PeoplePicker } from "./people-picker";
import { ReadersChoice } from "./readers-choice";

/**
 * Making a conversation of several: pick 2 to 6 Bots, or one with another person, name it if you
 * like, and it opens. `bots` and `people` are picked at first; the rules are `useNewGroup`'s.
 */
export function NewGroup({
  bots,
  people: invited,
}: {
  bots: readonly string[];
  people: readonly string[];
}) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { groups, roster } = useShell();
  const machines = useBotMachines();
  const formId = useId();
  const hintId = useId();
  const form = useNewGroup({
    roster,
    groups,
    machines,
    bots,
    invited,
    open: (made) =>
      made.kind === "topic"
        ? void navigate({
            to: "/bots/$botId",
            params: { botId: made.botId },
            search: { topic: made.topic },
            replace: true,
          })
        : void navigate({
            to: "/groups/$groupId",
            params: { groupId: made.groupId },
            replace: true,
          }),
  });
  const { choices, chosen, memberNames, name, busy } = form;

  return (
    <Page title={t("groups.newTitle")} intro={t("groups.newIntro")} back={{ to: "/" }} together>
      <div className="flex flex-col items-center gap-3" aria-live="polite">
        <div className="grid size-24 place-items-center">
          {chosen.length === 0 ? (
            <span
              aria-hidden
              className="size-20 rounded-full border-2 border-dashed border-line-strong"
            />
          ) : chosen.length === 1 && chosen[0] ? (
            <BotFace
              key="one"
              botId={chosen[0].id}
              hue={hueForBot(chosen[0])}
              size={56}
              className="animate-pop"
            />
          ) : (
            <FaceStack
              key="many"
              className="animate-pop"
              size={88}
              faces={chosen.map((bot) => ({ id: bot.id, hue: hueForBot(bot) }))}
            />
          )}
        </div>
        <p className="max-w-full truncate text-title">
          {name.trim() || memberNames || t("groups.nobodyYet")}
        </p>
      </div>

      <form
        id={formId}
        onSubmit={(event) => {
          event.preventDefault();
          void form.create();
        }}
        className="flex flex-col gap-7"
      >
        <fieldset aria-describedby={hintId} disabled={busy} className="min-w-0">
          <legend className="flex w-full items-baseline justify-between px-4 pb-2 text-footnote font-semibold text-ink-2">
            <span>{t("groups.members")}</span>
            <span className="font-normal tabular-nums" aria-live="polite">
              {t("groups.picked", { count: form.count, max: GROUP_MAX_MEMBERS })}
            </span>
          </legend>
          {roster.status === "loading" && !choices.length ? (
            <ListSkeleton label={t("groups.loading")} />
          ) : roster.status !== "ready" && !choices.length ? (
            <LoadError message={t("groups.loadBotsFailed")} onRetry={roster.retry} />
          ) : choices.length === 0 ? (
            <EmptyState
              action={
                roster.canMake ? (
                  <Link to="/bots/new" className={buttonVariants()}>
                    {t("groups.needBotsAction")}
                  </Link>
                ) : undefined
              }
            >
              {t("groups.needBots")}
            </EmptyState>
          ) : (
            <ul className="card overflow-hidden">
              {choices.map((choice, index) => (
                <BotCheckRow
                  key={choice.bot.id}
                  {...choice}
                  last={index === choices.length - 1}
                  onToggle={() => form.toggle(choice.bot)}
                />
              ))}
            </ul>
          )}
          <p id={hintId} className="px-4 pt-2 text-footnote text-ink-2">
            {form.full ? t("groups.full", { max: GROUP_MAX_MEMBERS }) : t("groups.membersHint")}
          </p>
        </fieldset>

        {form.count === 1 ? (
          <ReadersChoice
            choices={["people", "everyone"]}
            value={form.readers}
            onChange={form.setReaders}
            surface="ground"
            {...form.people}
          />
        ) : form.count > 1 ? (
          <PeoplePicker {...form.people} />
        ) : null}

        <div className="space-y-2">
          <label
            htmlFor="group-name"
            className="flex items-baseline justify-between gap-3 px-1 text-footnote font-medium text-ink-2"
          >
            <span>{t("groups.nameLabel")}</span>
            <span className="font-normal">{t("groups.optional")}</span>
          </label>
          <Input
            id="group-name"
            value={name}
            maxLength={GROUP_NAME_MAX}
            disabled={busy}
            onChange={(event) => form.setName(event.target.value)}
            placeholder={memberNames || t("groups.namePlaceholder")}
            autoComplete="off"
          />
        </div>
      </form>

      <div className="sticky bottom-0 z-10 space-y-3 bg-[linear-gradient(to_top,var(--ng-bg)_calc(100%-24px),transparent)] pt-6 pb-4">
        {roster.status !== "ready" && roster.status !== "loading" && choices.length > 0 ? (
          <LoadError message={t("groups.loadBotsFailed")} onRetry={roster.retry} />
        ) : form.checkFailed ? (
          <Notice
            tone="warning"
            action={
              <Button size="sm" onClick={form.checkAgain}>
                {t("common.retry")}
              </Button>
            }
          >
            {t("groups.checkFailed")}
          </Notice>
        ) : form.failure ? (
          <Notice tone="danger">{form.failure}</Notice>
        ) : form.unavailable ? (
          <Notice role="status">{t("groups.unavailable")}</Notice>
        ) : null}
        <Button
          variant="primary"
          size="lg"
          type="submit"
          form={formId}
          disabled={form.blocked}
          busy={busy}
        >
          {form.action}
        </Button>
      </div>
    </Page>
  );
}
