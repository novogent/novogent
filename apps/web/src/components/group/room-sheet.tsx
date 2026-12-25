import type { Audience } from "@novogent/api/schemas/shared";
import {
  GROUP_NAME_MAX,
  GROUP_PURPOSE_MAX,
  type GroupAnswers,
  type GroupSettings,
  type GroupStatus,
} from "@novogent/api/schemas/groups";
import { useGroupSetup, type LabelledMember } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button, IconButton } from "@novogent/ui/components/button";
import { Field, Input, Textarea } from "@novogent/ui/components/field";
import { Select } from "@novogent/ui/components/select";
import { cn } from "@novogent/ui/lib/utils";
import { Link } from "@tanstack/react-router";
import {
  ChevronRight,
  NotebookText,
  Pin,
  PinOff,
  Trash2,
  Users,
  Volume2,
  VolumeX,
} from "lucide-react";
import { useState } from "react";

import { BotFace } from "@/components/bot-face";
import { useBotOption } from "@/components/bot-options";
import { Sheet } from "@/components/bot-page/sheet";
import { ChoiceList } from "@/components/choice-list";
import { GroupCost } from "@/components/company/work-cost";
import { LearnedFacts } from "@/components/memory/learned-facts";
import { useMemoryService } from "@/components/memory/use-memory-service";
import { MachineLabel, MachineStatus } from "@/components/roster/machines";
import { ButtonRow, ListGroup, Tile } from "@/components/settings/list";
import { useShell } from "@/components/shell/shell-context";
import { authClient } from "@/lib/auth-client";

import { AudienceList } from "./audience";
import { DeleteGroupConfirm } from "./delete-confirm";
import { FaceRow } from "./faces";
import { MemberEditor } from "./member-editor";

const ANSWERS: GroupAnswers[] = ["everyone", "lead", "auto"];

interface RoomProps {
  groupId: string;
  name: string;
  members: readonly LabelledMember[];
  /** Who reads it; null in a group only the reader ever read. */
  audience: Audience | null;
  settings: GroupSettings | null;
  /** The Bots a person holds back now. */
  holds: NonNullable<GroupStatus["holds"]>;
  /** Keeps a Bot from its turns until somebody names it, or lets it speak again. */
  onQuiet: (botId: string, quiet: boolean) => void;
  /** Opens the group's notes. */
  onNotes: () => void;
  onRename: (name: string) => Promise<void>;
  onBots: (botIds: string[]) => Promise<void>;
  onSetup: (input: {
    answers: GroupAnswers;
    lead: string | null;
    purpose: string;
  }) => Promise<void>;
  onDelete: () => Promise<void>;
}

/**
 * The group's own page, as a sheet: its name, its Bots (each opening its chat, and changed), who
 * answers a message that names nobody and what the group is for, and deleting it with one
 * confirmation, because it cannot be undone.
 */
export function RoomSheet({
  open,
  onOpenChange,
  groupId,
  name,
  members,
  audience,
  settings,
  holds,
  onQuiet,
  onNotes,
  onRename,
  onBots,
  onSetup,
  onDelete,
}: RoomProps & { open: boolean; onOpenChange: (open: boolean) => void }) {
  const { t } = useTranslation();
  return (
    <Sheet open={open} onOpenChange={onOpenChange} title={t("groups.sheet.title")}>
      <SheetBody
        groupId={groupId}
        name={name}
        members={members}
        audience={audience}
        settings={settings}
        holds={holds}
        onQuiet={onQuiet}
        onNotes={onNotes}
        onRename={onRename}
        onBots={onBots}
        onSetup={onSetup}
        onDelete={onDelete}
        onClose={() => onOpenChange(false)}
      />
    </Sheet>
  );
}

function SheetBody({
  groupId,
  name,
  members,
  audience,
  settings,
  holds,
  onQuiet,
  onNotes,
  onRename,
  onBots,
  onSetup,
  onDelete,
  onClose,
}: RoomProps & { onClose: () => void }) {
  const { t } = useTranslation();
  const { layout } = useShell();
  const pinned = layout.pinned.includes(groupId);
  const [changing, setChanging] = useState(false);
  const botOption = useBotOption();
  const setup = useGroupSetup({ name, members, settings, onRename, onSetup });
  const [confirming, setConfirming] = useState(false);
  const memory = useMemoryService();
  const me = authClient.useSession().data?.user.id;
  const hosts = audience === null || audience.host === me;

  return (
    <div className="flex flex-col gap-7">
      <div className="flex justify-center pt-1">
        <FaceRow size={48} faces={members.map((member) => ({ id: member.id, hue: member.hue }))} />
      </div>

      <ListGroup>
        <ButtonRow
          id="group-notes"
          icon={
            <Tile>
              <NotebookText aria-hidden />
            </Tile>
          }
          title={t("groups.view.notes")}
          subtitle={t("groups.page.hint")}
          wrap
          chevron
          onClick={onNotes}
        />
      </ListGroup>

      <form
        onSubmit={(event) => {
          event.preventDefault();
          void setup.rename();
        }}
      >
        <Field label={t("groups.sheet.name")}>
          {({ id }) => (
            <div className="flex gap-2">
              <Input
                id={id}
                value={setup.draftName}
                maxLength={GROUP_NAME_MAX}
                onChange={(event) => setup.setDraftName(event.target.value)}
                autoComplete="off"
              />
              <Button
                type="submit"
                disabled={!setup.nameChanged}
                busy={setup.renaming}
                className="h-12"
              >
                {t("groups.sheet.saveName")}
              </Button>
            </div>
          )}
        </Field>
      </form>

      {changing ? (
        <MemberEditor
          members={members}
          audience={audience}
          settings={settings}
          onBots={onBots}
          onSaved={onClose}
          onClose={() => setChanging(false)}
        />
      ) : (
        <div className="flex flex-col gap-3">
          <ListGroup title={t("groups.sheet.members")}>
            {members.map((member, index) => {
              const quiet = holds.find((each) => each.botId === member.id && each.hold === "quiet");
              return (
                <li key={member.id} className="flex items-center">
                  <Link
                    to="/bots/$botId"
                    params={{ botId: member.id }}
                    onClick={onClose}
                    aria-label={t("groups.sheet.openChat", { name: member.name })}
                    className="flex min-h-13 min-w-0 flex-1 items-center gap-3 ps-4 pe-2 hover:bg-fill-1"
                  >
                    <BotFace botId={member.id} hue={member.hue} size={28} />
                    <span
                      className={cn(
                        "flex min-w-0 flex-1 items-center self-stretch",
                        index < members.length - 1 && "hairline-b",
                      )}
                    >
                      <span className="min-w-0 flex-1 py-1.5">
                        <span className="block truncate text-body">
                          {member.bot?.name ?? member.name}
                        </span>
                        {member.bot ? <MachineLabel machine={member.machine} /> : null}
                        <MachineStatus machine={member.machine} />
                        {quiet ? (
                          <span data-quiet={member.id} className="block text-footnote text-ink-2">
                            {t("groups.turns.quietBy", { who: quiet.by })}
                          </span>
                        ) : null}
                      </span>
                      <ChevronRight aria-hidden className="size-4 shrink-0 text-ink-2" />
                    </span>
                  </Link>
                  {member.elsewhere ? null : (
                    <IconButton
                      data-quiet-toggle={member.id}
                      label={t(quiet ? "groups.turns.speakAgain" : "groups.turns.quiet", {
                        name: member.name,
                      })}
                      onClick={() => onQuiet(member.id, !quiet)}
                      className="me-2 size-11"
                    >
                      {quiet ? <VolumeX aria-hidden /> : <Volume2 aria-hidden />}
                    </IconButton>
                  )}
                </li>
              );
            })}
          </ListGroup>
          <div className="flex flex-wrap gap-2">
            <Button
              id="group-change-bots"
              icon={<Users aria-hidden />}
              onClick={() => setChanging(true)}
            >
              {t("groups.sheet.changeBots")}
            </Button>
            <Button
              id="group-pin"
              icon={pinned ? <PinOff aria-hidden /> : <Pin aria-hidden />}
              onClick={() => layout.setPinned(groupId, !pinned)}
            >
              {t(pinned ? "roster.menu.unpin" : "roster.menu.pin")}
            </Button>
          </div>
        </div>
      )}

      {audience && audience.people.length > 0 ? (
        <AudienceList
          id={groupId}
          botIds={members.map((member) => member.id)}
          audience={audience}
          onChanged={onClose}
        />
      ) : null}

      <form
        className="flex flex-col gap-5"
        onSubmit={(event) => {
          event.preventDefault();
          void setup.save();
        }}
      >
        <ChoiceList
          legend={t("groups.sheet.answers")}
          value={setup.answers}
          options={ANSWERS.map((choice) => ({
            value: choice,
            label: t(`groups.sheet.${choice}`),
            hint: t(`groups.sheet.${choice}Hint`),
          }))}
          onChange={setup.setAnswers}
        />
        {setup.answers === "lead" ? (
          <Field label={t("groups.sheet.leadLabel")}>
            {({ id }) => (
              <Select
                id={id}
                name="lead"
                value={setup.lead}
                options={members.map((member) => ({
                  ...(member.bot ? botOption(member.bot) : { value: member.id }),
                  label: member.name,
                  ...(member.machine?.status ? { detail: member.machine.status } : {}),
                }))}
                onValueChange={setup.setLead}
              />
            )}
          </Field>
        ) : null}
        <Field label={t("groups.sheet.purpose")} hint={t("groups.sheet.purposeHint")}>
          {({ id, describedBy }) => (
            <Textarea
              id={id}
              value={setup.purpose}
              rows={2}
              maxLength={GROUP_PURPOSE_MAX}
              onChange={(event) => setup.setPurpose(event.target.value)}
              placeholder={t("groups.sheet.purposePlaceholder")}
              aria-describedby={describedBy}
              className="min-h-20 resize-none"
            />
          )}
        </Field>
        <Button
          variant="primary"
          type="submit"
          disabled={!setup.setupChanged}
          busy={setup.saving}
          className="self-end"
        >
          {t("groups.sheet.save")}
        </Button>
      </form>

      <GroupCost id={groupId} name={name} />

      {memory.data?.on ? (
        <LearnedFacts
          memory={`group:${groupId}`}
          kind="group"
          name={name}
          heading={t("memory.group.title")}
        />
      ) : null}

      {confirming ? (
        <DeleteGroupConfirm
          confirmId="group-delete-confirm"
          returnTo="#group-delete"
          onDelete={onDelete}
          onCancel={() => setConfirming(false)}
        />
      ) : hosts ? (
        <Button
          variant="quietDanger"
          id="group-delete"
          onClick={() => setConfirming(true)}
          icon={<Trash2 aria-hidden />}
        >
          {t("groups.sheet.delete")}
        </Button>
      ) : null}
    </div>
  );
}
