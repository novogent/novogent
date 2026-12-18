import { GROUP_MAX_MEMBERS, GROUP_MIN_MEMBERS, GROUP_NAME_MAX } from "@novogent/api/schemas/groups";
import { useTranslation } from "@novogent/i18n";
import { hueForBot } from "@novogent/tokens";
import { Button, buttonVariants } from "@novogent/ui/components/button";
import { Input } from "@novogent/ui/components/field";
import { cn } from "@novogent/ui/lib/utils";
import { ORPCError } from "@orpc/client";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate } from "@tanstack/react-router";
import { Check } from "lucide-react";
import { useId, useMemo, useState } from "react";

import { BotFace } from "@/components/bot-face";
import { Page } from "@/components/page";
import { useShell } from "@/components/shell/shell-context";
import { EmptyState, ListSkeleton, LoadError, Notice } from "@/components/states";
import { client, orpc } from "@/utils/orpc";

import { FaceStack } from "./faces";
import { useJoinNames } from "./members";

/**
 * Making a group: pick 2 to 6 Bots, name it if you like, and the conversation opens. Who is in it
 * is fixed from then on; changing that is a new group.
 */
export function NewGroup() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { groups } = useShell();
  const bots = useQuery({ ...orpc.bots.list.queryOptions(), meta: { ownErrorState: true } });
  const joinNames = useJoinNames();
  const formId = useId();
  const hintId = useId();
  const [picked, setPicked] = useState<string[]>([]);
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<"failed" | "seat" | "unavailable" | null>(null);

  const list = bots.data ?? [];
  const chosen = useMemo(
    () => picked.flatMap((id) => list.find((bot) => bot.id === id) ?? []),
    [picked, list],
  );
  const memberNames = joinNames(chosen.map((bot) => bot.name));
  const full = picked.length >= GROUP_MAX_MEMBERS;
  const missing = Math.max(0, GROUP_MIN_MEMBERS - picked.length);

  const toggle = (id: string) =>
    setPicked((current) =>
      current.includes(id)
        ? current.filter((each) => each !== id)
        : current.length >= GROUP_MAX_MEMBERS
          ? current
          : [...current, id],
    );

  const create = async () => {
    if (missing > 0 || busy) return;
    setBusy(true);
    setFailure(null);
    try {
      const made = await client.groups.create({
        name: name.trim() || memberNames.slice(0, GROUP_NAME_MAX),
        botIds: picked,
      });
      void queryClient.invalidateQueries();
      void navigate({ to: "/groups/$groupId", params: { groupId: made.id }, replace: true });
    } catch (error) {
      setBusy(false);
      setFailure(
        error instanceof ORPCError && error.code === "PRECONDITION_FAILED"
          ? "seat"
          : error instanceof ORPCError && error.code === "SERVICE_UNAVAILABLE"
            ? "unavailable"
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
          {bots.isPending ? (
            <ListSkeleton label={t("groups.loading")} />
          ) : bots.isError ? (
            <LoadError message={t("groups.loadBotsFailed")} onRetry={() => void bots.refetch()} />
          ) : list.length < GROUP_MIN_MEMBERS ? (
            <EmptyState
              action={
                <Link to="/bots/new" className={buttonVariants()}>
                  {t("groups.needBotsAction")}
                </Link>
              }
            >
              {t("groups.needBots")}
            </EmptyState>
          ) : (
            <ul className="card overflow-hidden">
              {list.map((bot, index) => {
                const on = picked.includes(bot.id);
                const locked = !on && full;
                return (
                  <li key={bot.id}>
                    <label
                      className={cn(
                        "relative flex min-h-13 cursor-pointer items-center gap-3 px-4 py-2 transition-opacity select-none hover:bg-fill-1 has-focus-visible:outline-2 has-focus-visible:-outline-offset-2 has-focus-visible:outline-focus-ring",
                        locked && "cursor-default opacity-40",
                      )}
                    >
                      <input
                        type="checkbox"
                        className="peer sr-only"
                        checked={on}
                        disabled={locked}
                        onChange={() => toggle(bot.id)}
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
                        {bot.description ? (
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
        {failure ? (
          <Notice tone="danger">
            {failure === "seat"
              ? t("groups.cannotSeat")
              : failure === "unavailable"
                ? t("groups.unavailable")
                : t("groups.createFailed")}
          </Notice>
        ) : groups.status === "unavailable" ? (
          <Notice role="status">{t("groups.unavailable")}</Notice>
        ) : null}
        <Button
          variant="primary"
          size="lg"
          type="submit"
          form={formId}
          disabled={missing > 0}
          busy={busy}
        >
          {busy
            ? t("groups.creating")
            : missing > 0
              ? t("groups.pickMore", { count: missing })
              : t("groups.create")}
        </Button>
      </div>
    </Page>
  );
}
