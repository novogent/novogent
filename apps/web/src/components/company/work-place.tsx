import type { WorkPlaceStops } from "@novogent/api/schemas/work-place";
import {
  useWorkPlaceEffect,
  useWorkPlaceNotice,
  useWorkPlaceRule,
  useWorkPlaceStops,
} from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui/components/button";
import { Link } from "@tanstack/react-router";
import { toast } from "sonner";

import { Sheet } from "@/components/bot-page/sheet";
import { ListGroup, Row } from "@/components/settings/list";
import { ListSkeleton, LoadError, Notice } from "@/components/states";

/** States the rule where it holds a page's choices back, with the way to it; nothing while it is off. */
export function OwnComputerNotice() {
  const { t } = useTranslation();
  const notice = useWorkPlaceNotice();
  if (!notice) return null;
  return (
    <Notice tone={notice.warns ? "warning" : undefined} data-own-computer>
      {notice.text}{" "}
      <Link to="/company/policy" hash="own-computer" className="font-medium text-ink underline">
        {t("company.policy.ownComputer.open")}
      </Link>
    </Notice>
  );
}

/**
 * The rule's choice on the policy page. It saves by itself, apart from the page's draft: at once, or
 * for Bots on their own computer only after a sheet shows what stops.
 */
export function useOwnComputerRule() {
  const { t } = useTranslation();
  const rule = useWorkPlaceRule((tone, text) => toast[tone](text));
  const { astray } = rule;
  return {
    known: rule.known,
    value: rule.value,
    busy: rule.busy,
    set: rule.set,
    /**
     * Warns that Hermes does not hold what the choice says, with what an owner does next. Another
     * installation's rule on a workspace whose own is off can be ended here.
     */
    warning: (canEdit: boolean) =>
      astray ? (
        <Notice
          tone="warning"
          {...(astray.others ? { "data-other-rule": true } : { "data-rule-astray": true })}
        >
          <p>{astray.text}</p>
          {canEdit && astray.advice ? <p className="mt-1">{astray.advice}</p> : null}
          {canEdit && astray.liftable ? (
            <Button
              className="mt-3"
              data-action="lift-other-rule"
              busy={rule.busy}
              onClick={rule.lift}
            >
              {t("company.policy.ownComputer.lift")}
            </Button>
          ) : null}
        </Notice>
      ) : null,
    sheet: (
      <Sheet
        open={rule.looking}
        onOpenChange={rule.setLooking}
        title={t("company.policy.ownComputer.title")}
        description={t("company.policy.ownComputer.lead")}
      >
        <Preview saving={rule.busy} failure={rule.failure} onTurnOn={rule.turnOn} />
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
  failure: ReturnType<typeof useWorkPlaceRule>["failure"];
  onTurnOn: (digest: string) => void;
}) {
  const { t } = useTranslation();
  const effect = useWorkPlaceEffect();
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
        <Notice tone={failure === "changed" ? "warning" : "danger"} role="alert">
          {t(`company.policy.ownComputer.${failure}`)}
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
  const { t } = useTranslation();
  const { bots, nothing, unguarded, unchecked } = useWorkPlaceStops(stops);
  return (
    <>
      <ListGroup
        title={t("company.policy.ownComputer.stops")}
        footer={nothing ? undefined : t("company.policy.ownComputer.notMoved")}
      >
        {nothing ? <Row title={t("company.policy.ownComputer.nothing")} wrap /> : null}
        {bots.map(({ id, name, why }) => (
          <Row key={id} id={`stops-${id}`} title={name} subtitle={why} wrap />
        ))}
        {stops.machines.map((label) => (
          <Row key={label} title={label} subtitle={t("company.policy.ownComputer.machine")} wrap />
        ))}
      </ListGroup>
      {unguarded ? (
        <Notice tone="warning" data-unguarded>
          {unguarded}
        </Notice>
      ) : null}
      {unchecked ? (
        <Notice tone="warning" data-unchecked>
          {unchecked}
        </Notice>
      ) : null}
      {stops.proxy ? <Notice>{t("company.policy.ownComputer.proxy")}</Notice> : null}
    </>
  );
}
