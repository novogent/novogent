import type { Bot } from "@novogent/api/schemas/bots";
import { GROUP_MAX_MEMBERS, GROUP_MIN_MEMBERS, GROUP_NAME_MAX } from "@novogent/api/schemas/groups";
import { useTranslation } from "@novogent/i18n";
import { hueForBot } from "@novogent/tokens";
import { Button, buttonVariants } from "@novogent/ui/components/button";
import { Input } from "@novogent/ui/components/field";
import { cn } from "@novogent/ui/lib/utils";
import { ORPCError } from "@orpc/client";
import { keepPreviousData, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate } from "@tanstack/react-router";
import { Check } from "lucide-react";
import { useId, useState } from "react";

import { BotFace } from "@/components/bot-face";
import { Page } from "@/components/page";
import { MachineLabel, MachineStatus, useBotMachines } from "@/components/roster/machines";
import { useShell } from "@/components/shell/shell-context";
import { EmptyState, ListSkeleton, LoadError, Notice } from "@/components/states";
import { useRefreshTopics } from "@/components/topics/use-topics";
import { client, orpc } from "@/utils/orpc";

import { FaceStack } from "./faces";
import { useJoinNames } from "./members";
import { PeoplePicker } from "./people-picker";

/**
 * Making a conversation of several: pick 2 to 6 Bots, or one with another person, name it if you
 * like, and it opens. One Bot with other people is a topic they share. Who is in it is fixed from
 * then on, but for leaving; more people is a new one. `bots` and `people` are picked at first.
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
  const queryClient = useQueryClient();
  const { groups, roster } = useShell();
  const machines = useBotMachines();
  const remote = roster.rows.filter(({ bot }) => bot.machine && !bot.machine.primary);
  const multiple = remote.length > 0;
  // A new or reconnected Bot cannot inherit a check made without it.
  const online = remote
    .filter(({ bot, face }) => bot.machine?.state === "online" && face !== "offline")
    .map(({ id }) => id)
    .sort();
  const eligibility = useQuery({
    ...orpc.groups.eligibility.queryOptions({
      queryKey: [...orpc.groups.eligibility.queryKey(), online],
    }),
    enabled: multiple && roster.status === "ready",
    retry: 1,
    meta: { ownErrorState: true },
  });
  const joinNames = useJoinNames();
  const formId = useId();
  const hintId = useId();
  const [picked, setPicked] = useState<Bot[]>(() =>
    roster.rows.flatMap(({ id, bot }) => (bots.includes(id) ? [bot] : [])),
  );
  const [people, setPeople] = useState<ReadonlySet<string>>(() => new Set(invited));
  const refresh = useRefreshTopics();
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<"failed" | "seat" | "unavailable" | "person" | null>(null);
  const allowed = useQuery({
    ...orpc.shared.people.queryOptions({ input: { botIds: picked.map(({ id }) => id).sort() } }),
    enabled: picked.length > 0,
    placeholderData: keepPreviousData,
    meta: { ownErrorState: true },
  });
  const others = picked.length === 0 ? [] : allowed.data;
  // Somebody picked who may not share a Bot picked later is left out, as the list shows.
  const joining = (others ?? []).flatMap(({ id }) => (people.has(id) ? [id] : []));
  const pair = picked.length === 1 && joining.length > 0;

  const current = new Map(roster.rows.map((row) => [row.id, row]));
  // Keep a vanished selection on screen until the person unchecks it.
  const list = [
    ...roster.rows.map(({ bot }) => bot),
    ...picked.filter((bot) => !current.has(bot.id)),
  ];
  const chosen = picked.map((bot) => current.get(bot.id)?.bot ?? bot);
  const memberNames = joinNames(chosen.map((bot) => machines.get(bot.id)?.botName ?? bot.name));
  const full = picked.length >= GROUP_MAX_MEMBERS;
  const missing = pair ? 0 : Math.max(0, GROUP_MIN_MEMBERS - picked.length);
  const failed = multiple && (eligibility.isError || eligibility.isPaused);
  const unavailable = new Set(eligibility.data?.unavailable);
  const unsupported = new Set(eligibility.data?.unsupported);
  const problem = (bot: Bot) => {
    const row = current.get(bot.id);
    if (!row || roster.status !== "ready") return t("groups.memberUnavailable");
    const status = machines.get(bot.id)?.status;
    if (status) return status;
    if (multiple && unavailable.has(bot.id)) return t("groups.memberUnavailable");
    if (multiple && unsupported.has(bot.id)) return t("groups.memberUnsupported");
    if (bot.machine && !bot.machine.primary) {
      if (groups.status === "unavailable") return t("groups.unavailable");
      if (failed || row.face === "offline" || groups.status === "unreachable")
        return t("groups.memberUnavailable");
      if (!eligibility.isSuccess || eligibility.isFetching || groups.status === "loading")
        return t("groups.checkingMember");
    }
    return null;
  };
  const blocked =
    missing > 0 ||
    chosen.some(problem) ||
    (picked.length > 0 && !allowed.isSuccess) ||
    allowed.isPlaceholderData ||
    (!pair && groups.status === "unavailable");

  const toggle = (bot: Bot) => {
    setFailure(null);
    setPicked((prior) =>
      prior.some(({ id }) => id === bot.id)
        ? prior.filter(({ id }) => id !== bot.id)
        : prior.length >= GROUP_MAX_MEMBERS || problem(bot)
          ? prior
          : [...prior, bot],
    );
  };

  const create = async () => {
    if (blocked || busy) return;
    setBusy(true);
    setFailure(null);
    try {
      const [only] = chosen;
      if (pair && only) {
        const title = name.trim();
        const topic = await client.topics.create({
          botId: only.id,
          people: joining,
          ...(title ? { title } : {}),
        });
        void refresh(only.id);
        void navigate({
          to: "/bots/$botId",
          params: { botId: only.id },
          search: { topic: topic.id },
          replace: true,
        });
        return;
      }
      const made = await client.groups.create({
        people: joining,
        name: name.trim() || memberNames.slice(0, GROUP_NAME_MAX),
        botIds: chosen.map((bot) => bot.id),
      });
      void queryClient.invalidateQueries();
      void navigate({ to: "/groups/$groupId", params: { groupId: made.id }, replace: true });
    } catch (error) {
      setBusy(false);
      if (multiple) void eligibility.refetch();
      void allowed.refetch();
      setFailure(
        error instanceof ORPCError && error.code === "PRECONDITION_FAILED"
          ? "seat"
          : error instanceof ORPCError && error.code === "SERVICE_UNAVAILABLE"
            ? "unavailable"
            : error instanceof ORPCError && error.code === "PERSON_NOT_ALLOWED"
              ? "person"
              : "failed",
      );
    }
  };

  return (
    <Page title={t("groups.newTitle")} intro={t("groups.newIntro")} back={{ to: "/" }}>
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
          void create();
        }}
        className="flex flex-col gap-7"
      >
        <fieldset aria-describedby={hintId} disabled={busy} className="min-w-0">
          <legend className="flex w-full items-baseline justify-between px-4 pb-2 text-footnote font-semibold text-ink-2">
            <span>{t("groups.members")}</span>
            <span className="font-normal tabular-nums" aria-live="polite">
              {t("groups.picked", { count: picked.length, max: GROUP_MAX_MEMBERS })}
            </span>
          </legend>
          {roster.status === "loading" && !list.length ? (
            <ListSkeleton label={t("groups.loading")} />
          ) : roster.status !== "ready" && !list.length ? (
            <LoadError message={t("groups.loadBotsFailed")} onRetry={roster.retry} />
          ) : list.length === 0 ? (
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
              {list.map((bot, index) => {
                const on = picked.some(({ id }) => id === bot.id);
                const machine = machines.get(bot.id);
                const reason = problem(bot);
                const locked = !on && (full || !!reason);
                return (
                  <li key={bot.id}>
                    <label
                      className={cn(
                        "relative flex min-h-13 cursor-pointer items-center gap-3 px-4 py-2 transition-opacity select-none hover:bg-fill-1 has-focus-visible:outline-2 has-focus-visible:-outline-offset-2 has-focus-visible:outline-focus-ring",
                        locked && "cursor-default",
                        locked && !reason && "opacity-40",
                      )}
                    >
                      <input
                        type="checkbox"
                        className="peer sr-only"
                        checked={on}
                        disabled={locked}
                        onChange={() => toggle(bot)}
                        data-member={bot.id}
                      />
                      <BotFace botId={bot.id} hue={hueForBot(bot)} size={28} />
                      <span
                        className={cn(
                          "flex min-w-0 flex-1 flex-col self-stretch justify-center",
                          index < list.length - 1 && "hairline-b",
                        )}
                      >
                        <span className="truncate text-body font-medium">{bot.name}</span>
                        <MachineLabel machine={machine} />
                        {machine?.status ? (
                          <MachineStatus machine={machine} />
                        ) : reason ? (
                          <span className="text-footnote text-ink-2">{reason}</span>
                        ) : bot.description ? (
                          <span className="truncate text-footnote text-ink-2">
                            {bot.description}
                          </span>
                        ) : null}
                      </span>
                      <span
                        aria-hidden
                        className={cn(
                          "grid size-6 flex-none place-items-center rounded-full transition-colors",
                          on
                            ? "bg-accent text-accent-ink"
                            : "ring-[1.5px] ring-line-strong ring-inset",
                        )}
                      >
                        {on ? <Check className="size-4" strokeWidth={2.75} /> : null}
                      </span>
                    </label>
                  </li>
                );
              })}
            </ul>
          )}
          <p id={hintId} className="px-4 pt-2 text-footnote text-ink-2">
            {full ? t("groups.full", { max: GROUP_MAX_MEMBERS }) : t("groups.membersHint")}
          </p>
        </fieldset>

        {picked.length > 0 ? (
          <PeoplePicker
            people={others}
            failed={allowed.isError}
            onRetry={() => void allowed.refetch()}
            picked={people}
            onToggle={(id) => {
              setFailure(null);
              setPeople((prior) => {
                const next = new Set(prior);
                if (!next.delete(id)) next.add(id);
                return next;
              });
            }}
            disabled={busy}
          />
        ) : null}

        <div className="space-y-2">
          <label
            htmlFor="group-name"
            className="flex items-baseline justify-between gap-3 px-4 text-footnote font-semibold text-ink-2"
          >
            <span>{t("groups.nameLabel")}</span>
            <span className="font-normal">{t("groups.optional")}</span>
          </label>
          <Input
            id="group-name"
            value={name}
            maxLength={GROUP_NAME_MAX}
            disabled={busy}
            onChange={(event) => setName(event.target.value)}
            placeholder={memberNames || t("groups.namePlaceholder")}
            autoComplete="off"
          />
        </div>
      </form>

      <div className="sticky bottom-0 z-10 space-y-3 bg-[linear-gradient(to_top,var(--ng-bg)_calc(100%-24px),transparent)] pt-6 pb-4">
        {roster.status !== "ready" && roster.status !== "loading" && list.length > 0 ? (
          <LoadError message={t("groups.loadBotsFailed")} onRetry={roster.retry} />
        ) : failed ? (
          <Notice
            tone="warning"
            action={
              <Button size="sm" onClick={() => void eligibility.refetch()}>
                {t("common.retry")}
              </Button>
            }
          >
            {t("groups.checkFailed")}
          </Notice>
        ) : failure ? (
          <Notice tone="danger">
            {failure === "seat"
              ? t("groups.cannotSeat")
              : failure === "unavailable"
                ? t("groups.unavailable")
                : failure === "person"
                  ? t("groups.people.notAllowed")
                  : t("groups.createFailed")}
          </Notice>
        ) : groups.status === "unavailable" && !pair ? (
          <Notice role="status">{t("groups.unavailable")}</Notice>
        ) : null}
        <Button
          variant="primary"
          size="lg"
          type="submit"
          form={formId}
          disabled={blocked}
          busy={busy}
        >
          {busy
            ? t("groups.creating")
            : missing > 0
              ? picked.length === 1 && others?.length
                ? t("groups.pickBotOrPerson")
                : t("groups.pickMore", { count: missing })
              : t(pair ? "groups.createShared" : "groups.create")}
        </Button>
      </div>
    </Page>
  );
}
