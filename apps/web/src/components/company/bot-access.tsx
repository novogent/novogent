import type { AccessState } from "@novogent/api/schemas/bot-access";
import { BOT_RIGHTS, CHAT_REACH, type BotRights } from "@novogent/api/schemas/company";
import type { OrgMember } from "@novogent/api/schemas/organization";
import {
  accessOthers,
  useAccessLine,
  useAccessState,
  useLinkAccess,
  usePairAccess,
  useReachAccess,
  useReaderAccess,
  useRightsLine,
} from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { SearchField } from "@novogent/ui/components/search-field";
import { Segmented } from "@novogent/ui/components/segmented";
import { Switch } from "@novogent/ui/components/switch";
import { cn } from "@novogent/ui/lib/utils";
import { ChevronDown } from "lucide-react";
import { useId, useState, type ReactNode } from "react";

import { Sheet } from "@/components/bot-page/sheet";
import { MemberMark, type ChartView } from "@/components/company/organization";
import { Section } from "@/components/page";
import { ButtonRow, ListGroup, Row } from "@/components/settings/list";
import { ListSkeleton, LoadError, Notice } from "@/components/states";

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
  reading,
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
  /** Reading what others write to the Bot in messaging apps, where it is set. */
  reading?: { allowed: boolean; busy: boolean; label: string; change: (on: boolean) => void };
}) {
  const { t } = useTranslation();
  const line = useRightsLine();
  const panel = useId();
  const [open, setOpen] = useState(false);
  return (
    <li data-access-pair={id} className="not-first:separator-t">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={panel}
        onClick={() => setOpen(!open)}
        className="flex min-h-14 w-full items-center gap-3 px-3.5 py-2 text-start transition-colors hover:bg-fill-2 focus-visible:-outline-offset-2"
      >
        {mark}
        <span className="min-w-0 flex-1">
          <span className="block truncate text-body">{title}</span>
          <span data-rights className="block text-footnote text-pretty text-ink-2">
            {line(rights, owner)}
            {reading?.allowed && !owner ? ` · ${t("company.access.reading.title")}` : null}
          </span>
        </span>
        <ChevronDown
          aria-hidden
          className={cn(
            "size-4.5 shrink-0 text-ink-3 transition-transform duration-200 motion-reduce:transition-none",
            open && "rotate-180",
          )}
        />
      </button>
      <ul id={panel} hidden={!open} className="pb-2 ps-12.5 pe-3.5">
        {BOT_RIGHTS.filter((right) => offered?.[right] !== false).map((right) => {
          return (
            <li key={right} className="flex min-h-12 items-center gap-3 py-1">
              <span className="min-w-0 flex-1">
                <span className="block text-subhead">{t(`company.access.rights.${right}`)}</span>
                <span className="block text-footnote text-pretty text-ink-2">
                  {t(owner ? "company.access.ownerManages" : `company.access.hints.${right}`)}
                </span>
              </span>
              <Switch
                checked={owner || rights[right]}
                disabled={owner}
                busy={busy}
                label={switchLabel(right)}
                onCheckedChange={(on) => onChange({ ...rights, [right]: on })}
              />
            </li>
          );
        })}
        {reading ? (
          <li data-reading className="flex min-h-12 items-center gap-3 py-1">
            <span className="min-w-0 flex-1">
              <span className="block text-subhead">{t("company.access.reading.title")}</span>
              <span className="block text-footnote text-pretty text-ink-2">
                {t(owner ? "company.access.ownerManages" : "company.access.reading.hint")}
              </span>
            </span>
            <Switch
              checked={reading.allowed}
              disabled={owner}
              busy={reading.busy}
              label={reading.label}
              onCheckedChange={reading.change}
            />
          </li>
        ) : null}
      </ul>
    </li>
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
  const { offered, ...reading } = useReaderAccess(state, person, bot);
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
      reading={
        offered ? { ...reading, label: t("company.access.reading.switch", names) } : undefined
      }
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
      icon={mark}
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

/** What the Bot may use when people talk with it. A command reaches the other two, so the computer
 * needs both on. */
function ReachCard({ state, bot }: { state: AccessState; bot: OrgMember }) {
  const { t } = useTranslation();
  const { busy, held, on, change } = useReachAccess(state, bot);
  return (
    <div data-reach>
      <ListGroup
        title={t("company.access.reach.title")}
        footer={t("company.access.reach.footer", { name: bot.name })}
      >
        {CHAT_REACH.map((part) => (
          <Row
            key={part}
            title={t(`company.access.reach.${part}`)}
            subtitle={t(
              held(part)
                ? "company.access.reach.computerHeld"
                : `company.access.reach.hints.${part}`,
            )}
            wrap
            trailing={
              <Switch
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
    </div>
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
    <ul className="card overflow-hidden">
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
    </ul>
  );
  const direction = (state: AccessState, way: "to" | "from") => (
    <div data-links={way}>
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
    </div>
  );
  return (
    <Sheet
      open={open}
      onOpenChange={onOpenChange}
      width="wide"
      title={t("company.access.sheetTitle", { name: member.name })}
      description={t(
        member.kind === "person" ? "company.access.sheetPerson" : "company.access.sheetBot",
        { name: member.name },
      )}
    >
      <div data-access-sheet={member.key} className="space-y-5 pt-1">
        <p className="text-footnote text-pretty text-ink-2">{t("company.access.keepsApart")}</p>
        {searchable ? (
          <SearchField label={t("company.access.search")} value={query} onChange={setQuery} />
        ) : null}
        {access.isPending ? (
          <ListSkeleton label={t("common.loading")} rows={3} />
        ) : access.isError ? (
          <LoadError
            message={t("company.access.loadError")}
            retry={t("common.retry")}
            onRetry={() => void access.refetch()}
          />
        ) : member.kind === "person" ? (
          bots.length > 0 ? (
            pairs(bots, access.data)
          ) : (
            <Notice>{t("company.access.noBots")}</Notice>
          )
        ) : (
          <>
            {pairs(people, access.data)}
            <ReachCard state={access.data} bot={member} />
            {bots.length > 0 ? (
              <>
                {direction(access.data, "to")}
                {direction(access.data, "from")}
              </>
            ) : null}
          </>
        )}
      </div>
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
    <Section title={t("company.access.title")} id="organization-access">
      <p className="px-1 text-footnote text-pretty text-ink-2 compact:text-subhead">
        {t("company.access.intro")}
      </p>
      <Segmented
        legend={t("company.access.by")}
        value={kind}
        onChange={setKind}
        look="view"
        className="w-fit"
        options={[
          { value: "person", label: t("company.access.people"), name: t("company.access.people") },
          { value: "bot", label: t("company.access.bots"), name: t("company.access.bots") },
        ]}
      />
      {access.isPending ? (
        <ListSkeleton label={t("common.loading")} rows={3} />
      ) : access.isError ? (
        <LoadError
          message={t("company.access.loadError")}
          retry={t("common.retry")}
          onRetry={() => void access.refetch()}
        />
      ) : (
        <ListGroup>
          {members
            .filter((member) => member.kind === kind)
            .map((member) => (
              <ButtonRow
                key={member.key}
                id={`access-${member.key}`}
                icon={<MemberMark member={member} bot={view.bots.get(member.ref)} />}
                title={member.name}
                subtitle={line(access.data, member)}
                wrap
                chevron
                onClick={() => onOpen(member)}
              />
            ))}
        </ListGroup>
      )}
    </Section>
  );
}
