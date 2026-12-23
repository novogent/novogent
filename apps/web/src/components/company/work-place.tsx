import type { WorkPlace, WorkPlaceStops, WorkPlaceValue } from "@novogent/api/schemas/work-place";
import { joinList, useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui/components/button";
import { ORPCError } from "@orpc/client";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useState } from "react";
import { toast } from "sonner";

import { Sheet } from "@/components/bot-page/sheet";
import { ListGroup, Row } from "@/components/settings/list";
import { ListSkeleton, LoadError, Notice } from "@/components/states";
import { orpc } from "@/utils/orpc";

const useRule = () =>
  useQuery({
    ...orpc.company.workPlace.queryOptions(),
    meta: { ownErrorState: true },
    // The server puts a lost rule back by itself, and the warning goes with it.
    refetchInterval: ({ state: { data } }) => (data && !data.onHermes ? 10_000 : false),
  }).data;

/** What is true of the rule beside the choice; null while Hermes holds just what is set here. */
function exception(rule: WorkPlace) {
  if (rule.value === "one") {
    if (rule.onHermes === null) return "company.policy.ownComputer.unseen";
    if (rule.onHermes) return null;
    return rule.others
      ? "company.policy.ownComputer.missingOthers"
      : "company.policy.ownComputer.missing";
  }
  if (rule.others === "one") return "company.policy.ownComputer.held";
  if (rule.others && rule.value === "people") return "company.policy.ownComputer.heldWorkspace";
  return rule.value === "people" && rule.onHermes === false
    ? "company.policy.ownComputer.offLater"
    : null;
}

/** Whether Bots work only on their own computer; undefined until it is known. */
export function useOnlyOwnComputer(): boolean | undefined {
  const rule = useRule();
  return rule && rule.value === "one";
}

/** States the rule where it holds a page's choices back, with the way to it; nothing while it is off. */
export function OwnComputerNotice() {
  const { t } = useTranslation();
  const rule = useRule();
  const other = rule ? exception(rule) : null;
  if (!other && rule?.value !== "one") return null;
  return (
    <Notice tone={other ? "warning" : undefined} data-own-computer>
      {t(other ?? "company.policy.ownComputer.inForce")}{" "}
      <Link to="/company/policy" hash="own-computer" className="font-medium text-ink underline">
        {t("company.policy.ownComputer.open")}
      </Link>
    </Notice>
  );
}

const DONE = {
  people: "company.policy.ownComputer.off",
  workspace: "company.policy.ownComputer.onWorkspace",
  one: "company.policy.ownComputer.on",
} as const;

/**
 * The rule's choice on the policy page. It saves by itself, apart from the page's draft: at once, or
 * for Bots on their own computer only after a sheet shows what stops.
 */
export function useOwnComputerRule() {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const [looking, setLooking] = useState(false);
  const rule = useRule();
  const other = rule ? exception(rule) : null;
  const change = useMutation(
    orpc.company.setWorkPlace.mutationOptions({
      onSuccess: ({ rule: next, delivered }, input) => {
        queryClient.setQueryData(orpc.company.workPlace.queryKey(), next);
        void queryClient.invalidateQueries({ queryKey: orpc.company.audit.key() });
        setLooking(false);
        if (input.value === "people" && input.others)
          toast.success(t("company.policy.ownComputer.lifted"));
        else if (delivered && next.value !== "one" && exception(next))
          toast.warning(t(exception(next) ?? DONE[next.value]));
        else if (delivered) toast.success(t(DONE[next.value]));
        else toast.warning(t("company.policy.ownComputer.offLater"));
      },
      onError: (error, { value }) => {
        if (value !== "one") toast.error(t("company.policy.ownComputer.failed"));
        // The sheet stays open and says why; the owner looks at the new list before trying again.
        else void queryClient.invalidateQueries({ queryKey: orpc.company.workPlaceEffect.key() });
      },
    }),
  );
  return {
    known: rule !== undefined,
    value: rule?.value ?? "people",
    busy: change.isPending,
    set: (value: WorkPlaceValue) => {
      change.reset();
      if (value === "one") setLooking(true);
      else change.mutate({ value });
    },
    /**
     * Warns that Hermes does not hold what the choice says, with what an owner does next. Another
     * installation's rule on a workspace whose own is off can be ended here.
     */
    warning: (canEdit: boolean) =>
      other && (rule?.value === "one" || !rule?.others) ? (
        <Notice tone="warning" data-rule-astray>
          <p>{t(other)}</p>
          {canEdit && rule?.value === "one" ? (
            <p className="mt-1">
              {t(
                rule.onHermes === null
                  ? "company.policy.ownComputer.unseenAdvice"
                  : "company.policy.ownComputer.missingAdvice",
              )}
            </p>
          ) : null}
        </Notice>
      ) : other ? (
        <Notice tone="warning" data-other-rule>
          <p>{t(other)}</p>
          {canEdit && rule?.value === "people" ? (
            <>
              <p className="mt-1">{t("company.policy.ownComputer.heldAdvice")}</p>
              <Button
                className="mt-3"
                data-action="lift-other-rule"
                busy={change.isPending}
                onClick={() => change.mutate({ value: "people", others: true })}
              >
                {t("company.policy.ownComputer.lift")}
              </Button>
            </>
          ) : null}
        </Notice>
      ) : null,
    sheet: (
      <Sheet
        open={looking}
        onOpenChange={setLooking}
        title={t("company.policy.ownComputer.title")}
        description={t("company.policy.ownComputer.lead")}
      >
        <Preview
          saving={change.isPending}
          failure={change.isPending ? null : change.error}
          onTurnOn={(digest) => change.mutate({ value: "one", digest })}
        />
      </Sheet>
    ),
  };
}

function Preview({
  saving,
  failure,
  onTurnOn,
}: {
  saving: boolean;
  failure: unknown;
  onTurnOn: (digest: string) => void;
}) {
  const { t } = useTranslation();
  const effect = useQuery({
    ...orpc.company.workPlaceEffect.queryOptions(),
    gcTime: 0,
    staleTime: 0,
    refetchOnWindowFocus: false,
    retry: false,
    meta: { ownErrorState: true },
  });
  const changed = failure instanceof ORPCError && failure.code === "CONFLICT";
  if (effect.isPending) return <ListSkeleton rows={3} />;
  if (!effect.data)
    return (
      <LoadError
        message={t("company.policy.ownComputer.loadFailed")}
        onRetry={() => void effect.refetch()}
      />
    );
  const { stops, digest } = effect.data;
  return (
    <div className="space-y-4" data-own-computer-preview>
      {failure ? (
        <Notice tone={changed ? "warning" : "danger"} role="alert">
          {t(changed ? "company.policy.ownComputer.changed" : "company.policy.ownComputer.failed")}
        </Notice>
      ) : null}
      <Stops stops={stops} />
      <p className="px-1 text-footnote text-pretty text-ink-2">
        {t("company.policy.ownComputer.promise")}
      </p>
      <Button
        size="lg"
        variant="primary"
        data-action="turn-on-own-computer"
        busy={saving}
        disabled={effect.isFetching}
        onClick={() => onTurnOn(digest)}
      >
        {t("company.policy.ownComputer.turnOn")}
      </Button>
    </div>
  );
}

/** One row for each Bot the rule changes, with every reason in it, then what no Bot can use. */
function Stops({ stops }: { stops: WorkPlaceStops }) {
  const { t, i18n } = useTranslation();
  const bots = new Map<string, { name: string; why: string[] }>();
  const add = ({ botId, name }: { botId: string; name: string }, why: string) => {
    const row = bots.get(botId) ?? { name, why: [] };
    row.why.push(why);
    bots.set(botId, row);
  };
  for (const bot of stops.places)
    add(bot, t("company.policy.ownComputer.place", { place: bot.place }));
  for (const bot of stops.people) add(bot, t("company.policy.ownComputer.person"));
  for (const bot of stops.browsers) add(bot, t("company.policy.ownComputer.browser"));
  for (const bot of stops.paired) {
    add(bot, t("company.policy.ownComputer.paired"));
    if (bot.routines === null || bot.cards === null)
      add(bot, t("company.policy.ownComputer.pairedUnknown"));
    if (bot.routines) add(bot, t("company.policy.ownComputer.routines", { count: bot.routines }));
    if (bot.cards) add(bot, t("company.policy.ownComputer.cards", { count: bot.cards }));
  }
  const names = (list: { name: string }[]) =>
    joinList(
      list.map(({ name }) => name),
      i18n.language,
    );
  const nothing = bots.size === 0 && stops.machines.length === 0;
  return (
    <>
      <ListGroup
        title={t("company.policy.ownComputer.stops")}
        footer={nothing ? undefined : t("company.policy.ownComputer.notMoved")}
      >
        {nothing ? <Row title={t("company.policy.ownComputer.nothing")} wrap /> : null}
        {[...bots].map(([botId, { name, why }]) => (
          <Row key={botId} id={`stops-${botId}`} title={name} subtitle={why.join(" ")} wrap />
        ))}
        {stops.machines.map((label) => (
          <Row key={label} title={label} subtitle={t("company.policy.ownComputer.machine")} wrap />
        ))}
      </ListGroup>
      {stops.unguarded.length > 0 ? (
        <Notice tone="warning" data-unguarded>
          {t("company.policy.ownComputer.unguarded", { names: names(stops.unguarded) })}
        </Notice>
      ) : null}
      {stops.unchecked.length > 0 ? (
        <Notice tone="warning" data-unchecked>
          {t("company.policy.ownComputer.unchecked", { names: names(stops.unchecked) })}
        </Notice>
      ) : null}
      {stops.proxy ? <Notice>{t("company.policy.ownComputer.proxy")}</Notice> : null}
    </>
  );
}
