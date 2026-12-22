import type { AccessState } from "@novogent/api/schemas/bot-access";
import {
  BOT_RIGHTS,
  CHAT_REACH,
  type BotRights,
  type ChatReach,
} from "@novogent/api/schemas/company";
import type { OrgMember } from "@novogent/api/schemas/organization";
import { joinList, useTranslation } from "@novogent/i18n";
import { SearchField } from "@novogent/ui/components/search-field";
import { Segmented } from "@novogent/ui/components/segmented";
import { Switch } from "@novogent/ui/components/switch";
import { cn } from "@novogent/ui/lib/utils";
import { ORPCError } from "@orpc/client";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ChevronDown } from "lucide-react";
import { useId, useState, type ReactNode } from "react";
import { toast } from "sonner";

import { Sheet } from "@/components/bot-page/sheet";
import { linked } from "@/components/company/bot-links";
import { MemberMark, type ChartView } from "@/components/company/organization";
import { Section } from "@/components/page";
import { ButtonRow, ListGroup, Row } from "@/components/settings/list";
import { ListSkeleton, LoadError, Notice } from "@/components/states";
import { client, orpc } from "@/utils/orpc";

export const NO_ACCESS: BotRights = { message: false, share: false, assign: false, manage: false };

/** From this many choices on, a list in the sheet has a search. */
const SEARCH_FROM = 9;

/** Who works with which Bot and which Bots write to each other; only an owner may read it. */
export function useAccessState(owner: boolean) {
  return useQuery({
    ...orpc.botAccess.state.queryOptions(),
    enabled: owner,
    meta: { ownErrorState: true },
  });
}

const rightsOf = (state: AccessState, userId: string, botId: string): BotRights =>
  state.grants.find((grant) => grant.userId === userId && grant.botId === botId)?.rights ??
  NO_ACCESS;

/** The rights in words, "No access" for none; an owner manages every Bot without being given it. */
function useRightsLine() {
  const { t } = useTranslation();
  return (rights: BotRights, owner: boolean) =>
    BOT_RIGHTS.filter((right) => rights[right] || (owner && right === "manage"))
      .map((right) => t(`company.access.rights.${right}`))
      .join(" · ") || t("company.access.none");
}

function useAccessWrite<Input>(write: (input: Input) => Promise<AccessState>) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const key = orpc.botAccess.state.queryKey();
  return useMutation({
    mutationFn: write,
    onSuccess: (state) => {
      queryClient.setQueryData(key, state);
      void queryClient.invalidateQueries({ queryKey: orpc.company.audit.key() });
    },
    onError: (error) => {
      const conflict = error instanceof ORPCError && error.code === "CONFLICT";
      toast.error(t(conflict ? "company.access.changedMeanwhile" : "company.access.saveFailed"));
      void queryClient.invalidateQueries({ queryKey: key });
    },
  });
}

/** What a person may do with a Bot, folded to a line in words, each right with its switch. */
export function RightsCard({
  id,
  title,
  mark,
  rights,
  owner = false,
  busy = false,
  switchLabel,
  onChange,
}: {
  /** The other end of the pair, for a spec to find. */
  id: string;
  title: string;
  mark: ReactNode;
  rights: BotRights;
  /** An owner manages every Bot, so that switch is on and fixed. */
  owner?: boolean;
  busy?: boolean;
  switchLabel: (right: (typeof BOT_RIGHTS)[number]) => string;
  onChange: (rights: BotRights) => void;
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
        {BOT_RIGHTS.map((right) => {
          const always = right === "manage" && owner;
          return (
            <li key={right} className="flex min-h-12 items-center gap-3 py-1">
              <span className="min-w-0 flex-1">
                <span className="block text-subhead">{t(`company.access.rights.${right}`)}</span>
                <span className="block text-footnote text-pretty text-ink-2">
                  {t(always ? "company.access.ownerManages" : `company.access.hints.${right}`)}
                </span>
              </span>
              <Switch
                checked={rights[right] || always}
                disabled={always}
                busy={busy}
                label={switchLabel(right)}
                onCheckedChange={(on) => onChange({ ...rights, [right]: on })}
              />
            </li>
          );
        })}
      </ul>
    </li>
  );
}

/** One person and one Bot of the company: each switch saves at once. */
function PairCard({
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
  const rights = rightsOf(state, person.ref, bot.ref);
  const save = useAccessWrite((next: BotRights) =>
    client.botAccess.set({ userId: person.ref, botId: bot.ref, rights: next, expected: rights }),
  );
  const names = { person: person.name, bot: bot.name };
  return (
    <RightsCard
      id={title.key}
      title={title.name}
      mark={mark}
      rights={save.isPending ? save.variables : rights}
      owner={person.superadmin}
      busy={save.isPending}
      switchLabel={(right) => t(`company.access.switch.${right}`, names)}
      onChange={(next) => save.mutate(next)}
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
  const allowed = linked(state, from.ref, to.ref);
  const save = useAccessWrite((next: boolean) =>
    client.botAccess.setLink({ from: from.ref, to: to.ref, allowed: next, expected: allowed }),
  );
  return (
    <Row
      icon={mark}
      title={title.name}
      trailing={
        <Switch
          checked={save.isPending ? save.variables : allowed}
          busy={save.isPending}
          label={t("company.access.switch.link", { from: from.name, to: to.name })}
          onCheckedChange={(on) => save.mutate(on)}
        />
      }
    />
  );
}

const FULL_REACH: ChatReach = { computer: true, accounts: true, files: true };

/** What the Bot may use when people talk with it. A command reaches the other two, so the computer
 * needs both on. */
function ReachCard({ state, bot }: { state: AccessState; bot: OrgMember }) {
  const { t } = useTranslation();
  const reach = state.limits.find(({ botId }) => botId === bot.ref)?.reach ?? FULL_REACH;
  const save = useAccessWrite((next: ChatReach) =>
    client.botAccess.setReach({ botId: bot.ref, reach: next, expected: reach }),
  );
  const shown = save.isPending ? save.variables : reach;
  const held = !(shown.accounts && shown.files);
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
              part === "computer" && held
                ? "company.access.reach.computerHeld"
                : `company.access.reach.hints.${part}`,
            )}
            wrap
            trailing={
              <Switch
                checked={shown[part] && !(part === "computer" && held)}
                disabled={part === "computer" && held}
                busy={save.isPending}
                label={t(`company.access.reach.switch.${part}`, { name: bot.name })}
                onCheckedChange={(on) => save.mutate({ ...reach, [part]: on })}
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
  const { members } = view.chart;
  const words = query.trim().toLocaleLowerCase();
  const others = members.filter((each) => each.key !== member.key);
  const found = others.filter((each) => each.name.toLocaleLowerCase().includes(words));
  const bots = found.filter((each) => each.kind === "bot");
  const people = found.filter((each) => each.kind === "person");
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
        {others.length >= SEARCH_FROM ? (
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
  const { t, i18n } = useTranslation();
  const access = useAccessState(true);
  const [kind, setKind] = useState<OrgMember["kind"]>("person");
  const { members } = view.chart;
  const named = (refs: string[], of: OrgMember["kind"]) =>
    members.filter((each) => each.kind === of && refs.includes(each.ref)).map(({ name }) => name);
  const line = (state: AccessState, member: OrgMember) => {
    if (member.kind === "person")
      return (
        joinList(
          named(
            state.grants.filter(({ userId }) => userId === member.ref).map(({ botId }) => botId),
            "bot",
          ),
          i18n.language,
        ) || t("company.access.noBotYet")
      );
    const people = named(
      state.grants.filter(({ botId }) => botId === member.ref).map(({ userId }) => userId),
      "person",
    );
    const to = named(
      state.links.filter(({ from }) => from === member.ref).map((link) => link.to),
      "bot",
    );
    return [
      people.length > 0 ? joinList(people, i18n.language) : t("company.access.nobodyYet"),
      ...(to.length > 0
        ? [t("company.access.writesToList", { names: joinList(to, i18n.language) })]
        : []),
    ].join(" · ");
  };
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
