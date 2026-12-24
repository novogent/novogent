import type { AccessState } from "@novogent/api/schemas/bot-access";
import { BOT_RIGHTS, type BotRights, CHAT_REACH } from "@novogent/api/schemas/company";
import type { OrgMember } from "@novogent/api/schemas/organization";
import {
  accessOthers,
  useAccessLine,
  useAccessState,
  useLinkAccess,
  usePairAccess,
  useReachAccess,
  useRightsLine,
} from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Icon } from "@novogent/ui-native/components/icon";
import { ListGroup, Row } from "@novogent/ui-native/components/list";
import { SearchField } from "@novogent/ui-native/components/search-field";
import { Segmented } from "@novogent/ui-native/components/segmented";
import { Sheet } from "@novogent/ui-native/components/sheet";
import { Loaded, Notice } from "@novogent/ui-native/components/states";
import { Switch } from "@novogent/ui-native/components/switch";
import { Text } from "@novogent/ui-native/components/text";
import { ChevronDown, ChevronUp, Info } from "lucide-react-native";
import { type ReactNode, useState } from "react";
import { Pressable, View } from "react-native";

import { type ChartView, MemberMark } from "@/components/company/organization";

export { NO_ACCESS, useAccessState } from "@novogent/core/queries";

/** What a person may do with a Bot, folded to a line in words, each right with its switch. */
export function RightsCard({
  id,
  title,
  mark,
  rights,
  owner = false,
  offered,
  busy = false,
  switchLabel,
  onChange,
}: {
  /** The other end of the pair, for a spec to find. */
  id: string;
  title: string;
  mark: ReactNode;
  rights: BotRights;
  /** An owner has every right on every Bot, so the switches are on and fixed. */
  owner?: boolean;
  /** The rights the reader may give; missing where they may give all of them. */
  offered?: BotRights;
  busy?: boolean;
  switchLabel: (right: (typeof BOT_RIGHTS)[number]) => string;
  onChange: (rights: BotRights) => void;
}) {
  const { t } = useTranslation();
  const line = useRightsLine()(rights, owner);
  const [open, setOpen] = useState(false);
  return (
    <View>
      <Pressable
        testID={`access-pair-${id}`}
        accessibilityRole="button"
        accessibilityLabel={`${title}, ${line}`}
        accessibilityState={{ expanded: open }}
        onPress={() => setOpen(!open)}
        className="min-h-14 flex-row items-center gap-3 px-4 py-2 active:bg-fill-2"
      >
        {mark}
        <View className="flex-1">
          <Text numberOfLines={1}>{title}</Text>
          <Text size="footnote" tone="ink-2">
            {line}
          </Text>
        </View>
        <Icon icon={open ? ChevronUp : ChevronDown} size={18} tone="ink-3" />
      </Pressable>
      {open ? (
        <View className="ps-13 pe-4 pb-2">
          {BOT_RIGHTS.filter((right) => offered?.[right] !== false).map((right) => {
            return (
              <View key={right} className="min-h-12 flex-row items-center gap-3 py-1">
                <View className="flex-1">
                  <Text size="subhead">{t(`company.access.rights.${right}`)}</Text>
                  <Text size="footnote" tone="ink-2">
                    {t(owner ? "company.access.ownerManages" : `company.access.hints.${right}`)}
                  </Text>
                </View>
                <Switch
                  testID={`access-${id}-${right}`}
                  checked={owner || rights[right]}
                  disabled={owner}
                  busy={busy}
                  label={switchLabel(right)}
                  onCheckedChange={(on) => onChange({ ...rights, [right]: on })}
                />
              </View>
            );
          })}
        </View>
      ) : null}
    </View>
  );
}

/** One person and one Bot of the company: each switch saves at once. */
export function PairCard({
  state,
  person,
  bot,
  title,
  mark,
}: {
  state: AccessState;
  person: OrgMember;
  bot: OrgMember;
  /** The other end of the pair, as the sheet that shows it is about one of them. */
  title: OrgMember;
  mark: ReactNode;
}) {
  const { t } = useTranslation();
  const { rights, busy, change } = usePairAccess(state, person, bot);
  const names = { person: person.name, bot: bot.name };
  return (
    <RightsCard
      id={title.key}
      title={title.name}
      mark={mark}
      rights={rights}
      owner={person.superadmin}
      busy={busy}
      switchLabel={(right) => t(`company.access.switch.${right}`, names)}
      onChange={change}
    />
  );
}

/** One direction between two Bots, worded whole in its switch's name. */
function LinkRow({
  state,
  from,
  to,
  title,
  mark,
}: {
  state: AccessState;
  from: OrgMember;
  to: OrgMember;
  title: OrgMember;
  mark: ReactNode;
}) {
  const { t } = useTranslation();
  const { allowed, busy, change } = useLinkAccess(state, from, to);
  return (
    <Row
      leading={mark}
      title={title.name}
      trailing={
        <Switch
          checked={allowed}
          busy={busy}
          label={t("company.access.switch.link", { from: from.name, to: to.name })}
          onCheckedChange={change}
        />
      }
    />
  );
}

/**
 * What the Bot may use when people talk with it. A command reaches the other two, so the computer
 * needs both on.
 */
function ReachCard({ state, bot }: { state: AccessState; bot: OrgMember }) {
  const { t } = useTranslation();
  const { busy, held, on, change } = useReachAccess(state, bot);
  return (
    <ListGroup
      title={t("company.access.reach.title")}
      footer={t("company.access.reach.footer", { name: bot.name })}
    >
      {CHAT_REACH.map((part) => (
        <Row
          key={part}
          title={t(`company.access.reach.${part}`)}
          subtitle={t(
            held(part) ? "company.access.reach.computerHeld" : `company.access.reach.hints.${part}`,
          )}
          trailing={
            <Switch
              testID={`access-reach-${part}`}
              checked={on(part)}
              disabled={held(part)}
              busy={busy}
              label={t(`company.access.reach.switch.${part}`, { name: bot.name })}
              onCheckedChange={(next) => change(part, next)}
            />
          }
        />
      ))}
    </ListGroup>
  );
}

/**
 * What one member may do, from their end: a person's Bots, or a Bot's people and the Bots it writes
 * to and hears from. Each switch saves at once and is in the change log with its undo.
 */
export function AccessSheet({
  open,
  onOpenChange,
  view,
  member,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  view: ChartView;
  member: OrgMember;
}) {
  const { t } = useTranslation();
  const access = useAccessState(open);
  const [query, setQuery] = useState("");
  const { bots, people, searchable } = accessOthers(view.chart.members, member, query);
  const mark = (each: OrgMember) => <MemberMark member={each} bot={view.bots.get(each.ref)} />;
  const pairs = (list: OrgMember[], state: AccessState) => (
    <ListGroup>
      {list.map((each) => (
        <PairCard
          key={each.key}
          state={state}
          person={member.kind === "person" ? member : each}
          bot={member.kind === "person" ? each : member}
          title={each}
          mark={mark(each)}
        />
      ))}
    </ListGroup>
  );
  const direction = (state: AccessState, way: "to" | "from") => (
    <ListGroup
      title={t(way === "to" ? "company.access.writesTo" : "company.access.hearsFrom", {
        name: member.name,
      })}
    >
      {bots.map((each) => (
        <LinkRow
          key={each.key}
          state={state}
          from={way === "to" ? member : each}
          to={way === "to" ? each : member}
          title={each}
          mark={mark(each)}
        />
      ))}
    </ListGroup>
  );
  return (
    <Sheet
      open={open}
      onClose={() => onOpenChange(false)}
      title={t("company.access.sheetTitle", { name: member.name })}
    >
      <View testID={`access-sheet-${member.key}`} className="gap-5 px-4 pb-2">
        <View className="gap-1 px-1">
          <Text size="subhead" tone="ink-2">
            {t(
              member.kind === "person" ? "company.access.sheetPerson" : "company.access.sheetBot",
              {
                name: member.name,
              },
            )}
          </Text>
          <Text size="footnote" tone="ink-2">
            {t("company.access.keepsApart")}
          </Text>
        </View>
        {searchable ? (
          <SearchField label={t("company.access.search")} value={query} onChange={setQuery} />
        ) : null}
        <Loaded query={access} failed={t("company.access.loadError")}>
          {(state) =>
            member.kind === "person" ? (
              bots.length > 0 ? (
                pairs(bots, state)
              ) : (
                <Notice icon={Info}>{t("company.access.noBots")}</Notice>
              )
            ) : (
              <>
                {people.length > 0 ? pairs(people, state) : null}
                <ReachCard state={state} bot={member} />
                {bots.length > 0 ? (
                  <>
                    {direction(state, "to")}
                    {direction(state, "from")}
                  </>
                ) : null}
              </>
            )
          }
        </Loaded>
      </View>
    </Sheet>
  );
}

/**
 * Every person with their Bots, or every Bot with its people and links, as a list beside the chart,
 * so access is read and changed without finding anyone in the drawing.
 */
export function AccessList({
  view,
  onOpen,
}: {
  view: ChartView;
  onOpen: (member: OrgMember) => void;
}) {
  const { t } = useTranslation();
  const access = useAccessState(true);
  const [kind, setKind] = useState<OrgMember["kind"]>("person");
  const { members } = view.chart;
  const line = useAccessLine(members);
  return (
    <View testID="organization-access" className="gap-3">
      <View className="gap-1 px-1">
        <Text size="headline" accessibilityRole="header">
          {t("company.access.title")}
        </Text>
        <Text size="subhead" tone="ink-2">
          {t("company.access.intro")}
        </Text>
      </View>
      <Segmented
        legend={t("company.access.by")}
        value={kind}
        onChange={setKind}
        look="view"
        options={[
          { value: "person", label: t("company.access.people") },
          { value: "bot", label: t("company.access.bots") },
        ]}
      />
      <Loaded query={access} failed={t("company.access.loadError")}>
        {(state) => (
          <ListGroup>
            {members
              .filter((member) => member.kind === kind)
              .map((member) => (
                <Row
                  key={member.key}
                  testID={`access-${member.key}`}
                  leading={<MemberMark member={member} bot={view.bots.get(member.ref)} />}
                  title={member.name}
                  subtitle={line(state, member)}
                  opens
                  onPress={() => onOpen(member)}
                />
              ))}
          </ListGroup>
        )}
      </Loaded>
    </View>
  );
}
