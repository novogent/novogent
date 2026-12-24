import type { WorkPlaceStops } from "@novogent/api/schemas/work-place";
import {
  useApi,
  useWorkPlaceEffect,
  useWorkPlaceNotice,
  useWorkPlaceRule,
  useWorkPlaceStops,
} from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui-native/components/button";
import { ListGroup, Row } from "@novogent/ui-native/components/list";
import { Sheet } from "@novogent/ui-native/components/sheet";
import { ListSkeleton, LoadError, Notice } from "@novogent/ui-native/components/states";
import { Text } from "@novogent/ui-native/components/text";
import { Info, TriangleAlert } from "lucide-react-native";
import { View } from "react-native";

import { go } from "@/lib/go";

/** States the rule where it holds a page's choices back, with the way to it; nothing while it is off. */
export function OwnComputerNotice() {
  const { t } = useTranslation();
  const notice = useWorkPlaceNotice();
  if (!notice) return null;
  return (
    <Notice
      tone={notice.warns ? "warning" : "info"}
      icon={notice.warns ? TriangleAlert : Info}
      action={
        <Button testID="open-own-computer" size="sm" onPress={() => go("/company/policy")}>
          {t("company.policy.ownComputer.open")}
        </Button>
      }
    >
      {notice.text}
    </Notice>
  );
}

/**
 * The rule's choice on the policy page. It saves by itself, apart from the page's draft: at once, or
 * for Bots on their own computer only after a sheet shows what stops.
 */
export function useOwnComputerRule() {
  const { t } = useTranslation();
  const { tell } = useApi();
  const rule = useWorkPlaceRule((tone, text) =>
    tell(tone === "warning" ? { text } : { tone, text }),
  );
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
          icon={TriangleAlert}
          action={
            canEdit && astray.liftable ? (
              <Button testID="lift-other-rule" busy={rule.busy} onPress={rule.lift}>
                {t("company.policy.ownComputer.lift")}
              </Button>
            ) : undefined
          }
        >
          {[astray.text, ...(canEdit && astray.advice ? [astray.advice] : [])].join("\n")}
        </Notice>
      ) : null,
    sheet: (
      <Sheet
        open={rule.looking}
        onClose={() => rule.setLooking(false)}
        title={t("company.policy.ownComputer.title")}
      >
        <View className="gap-4 px-5">
          <Text size="subhead" tone="ink-2">
            {t("company.policy.ownComputer.lead")}
          </Text>
          <Preview saving={rule.busy} failure={rule.failure} onTurnOn={rule.turnOn} />
        </View>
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
    <View testID="own-computer-preview" className="gap-4">
      {failure ? (
        <Notice tone={failure === "changed" ? "warning" : "danger"} icon={TriangleAlert}>
          {t(`company.policy.ownComputer.${failure}`)}
        </Notice>
      ) : null}
      <Stops stops={stops} />
      <Text size="footnote" tone="ink-2" className="px-1">
        {t("company.policy.ownComputer.promise")}
      </Text>
      <Button
        testID="turn-on-own-computer"
        size="lg"
        variant="primary"
        busy={saving}
        disabled={effect.isFetching}
        onPress={() => onTurnOn(digest)}
      >
        {t("company.policy.ownComputer.turnOn")}
      </Button>
    </View>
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
        {nothing ? <Row title={t("company.policy.ownComputer.nothing")} /> : null}
        {bots.map(({ id, name, why }) => (
          <Row key={id} testID={`stops-${id}`} title={name} subtitle={why} />
        ))}
        {stops.machines.map((label) => (
          <Row key={label} title={label} subtitle={t("company.policy.ownComputer.machine")} />
        ))}
      </ListGroup>
      {unguarded ? (
        <Notice tone="warning" icon={TriangleAlert}>
          {unguarded}
        </Notice>
      ) : null}
      {unchecked ? (
        <Notice tone="warning" icon={TriangleAlert}>
          {unchecked}
        </Notice>
      ) : null}
      {stops.proxy ? <Notice icon={Info}>{t("company.policy.ownComputer.proxy")}</Notice> : null}
    </>
  );
}
