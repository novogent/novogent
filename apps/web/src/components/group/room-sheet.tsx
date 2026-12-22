import type { Audience } from "@novogent/api/schemas/shared";
import {
  GROUP_NAME_MAX,
  GROUP_PURPOSE_MAX,
  type GroupAnswers,
  type GroupSettings,
} from "@novogent/api/schemas/groups";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui/components/button";
import { Field, Input, Textarea } from "@novogent/ui/components/field";
import { Select } from "@novogent/ui/components/select";
import { cn } from "@novogent/ui/lib/utils";
import { Link } from "@tanstack/react-router";
import { ChevronRight, Trash2 } from "lucide-react";
import { useId, useState } from "react";
import { toast } from "sonner";

import { BotFace } from "@/components/bot-face";
import { useBotOption } from "@/components/bot-options";
import { Sheet } from "@/components/bot-page/sheet";
import { ChoiceList } from "@/components/choice-list";
import { LearnedFacts } from "@/components/memory/learned-facts";
import { useMemoryService } from "@/components/memory/use-memory-service";
import { MachineLabel, MachineStatus, type MachineText } from "@/components/roster/machines";
import { ListGroup } from "@/components/settings/list";
import { authClient } from "@/lib/auth-client";

import { AudienceList } from "./audience";
import { FaceRow } from "./faces";
import type { MemberView } from "./members";

const ANSWERS: GroupAnswers[] = ["everyone", "lead", "auto"];

interface RoomProps {
  groupId: string;
  name: string;
  members: readonly (MemberView & { machine: MachineText | undefined })[];
  /** Who reads it; null in a group only the reader ever read. */
  audience: Audience | null;
  settings: GroupSettings | null;
  onRename: (name: string) => Promise<void>;
  onSetup: (input: {
    answers: GroupAnswers;
    lead: string | null;
    purpose: string;
  }) => Promise<void>;
  onDelete: () => Promise<void>;
}

/**
 * The group's own page, as a sheet: its name, its members (each opening that Bot's chat), who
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
  onRename,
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
        onRename={onRename}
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
  onRename,
  onSetup,
  onDelete,
  onClose,
}: RoomProps & { onClose: () => void }) {
  const { t } = useTranslation();
  const deleteId = useId();
  const [draftName, setDraftName] = useState(name);
  const [renaming, setRenaming] = useState(false);
  const [answers, setAnswers] = useState<GroupAnswers>(settings?.answers ?? "everyone");
  const [lead, setLead] = useState<string>(settings?.lead ?? members[0]?.id ?? "");
  const botOption = useBotOption();
  const [purpose, setPurpose] = useState(settings?.purpose ?? "");
  const [saving, setSaving] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const memory = useMemoryService();
  const me = authClient.useSession().data?.user.id;
  const hosts = audience === null || audience.host === me;

  const nameChanged = draftName.trim() !== name && draftName.trim().length > 0;
  const setupChanged =
    answers !== (settings?.answers ?? "everyone") ||
    (answers === "lead" && lead !== (settings?.lead ?? "")) ||
    purpose.trim() !== (settings?.purpose ?? "");

  const rename = async () => {
    if (!nameChanged || renaming) return;
    setRenaming(true);
    try {
      await onRename(draftName.trim());
    } catch {
      toast.error(t("groups.sheet.renameFailed"));
    } finally {
      setRenaming(false);
    }
  };

  const save = async () => {
    if (!setupChanged || saving) return;
    setSaving(true);
    try {
      await onSetup({ answers, lead: answers === "lead" ? lead : null, purpose: purpose.trim() });
      toast(t("groups.sheet.saved"));
    } catch {
      toast.error(t("groups.sheet.saveFailed"));
    } finally {
      setSaving(false);
    }
  };

  const remove = async () => {
    setDeleting(true);
    try {
      await onDelete();
    } catch {
      setDeleting(false);
      toast.error(t("groups.sheet.deleteFailed"));
    }
  };

  return (
    <div className="flex flex-col gap-7">
      <div className="flex justify-center pt-1">
        <FaceRow size={48} faces={members.map((member) => ({ id: member.id, hue: member.hue }))} />
      </div>

      <form
        onSubmit={(event) => {
          event.preventDefault();
          void rename();
        }}
      >
        <Field label={t("groups.sheet.name")}>
          {({ id }) => (
            <div className="flex gap-2">
              <Input
                id={id}
                value={draftName}
                maxLength={GROUP_NAME_MAX}
                onChange={(event) => setDraftName(event.target.value)}
                autoComplete="off"
              />
              <Button type="submit" disabled={!nameChanged} busy={renaming} className="h-12">
                {t("groups.sheet.saveName")}
              </Button>
            </div>
          )}
        </Field>
      </form>

      <ListGroup title={t("groups.sheet.members")} footer={t("groups.sheet.membersFooter")}>
        {members.map((member, index) => (
          <li key={member.id}>
            <Link
              to="/bots/$botId"
              params={{ botId: member.id }}
              onClick={onClose}
              aria-label={t("groups.sheet.openChat", { name: member.name })}
              className="flex min-h-13 items-center gap-3 px-4 hover:bg-fill-1"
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
                </span>
                <ChevronRight aria-hidden className="size-4 shrink-0 text-ink-2" />
              </span>
            </Link>
          </li>
        ))}
      </ListGroup>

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
          void save();
        }}
      >
        <ChoiceList
          legend={t("groups.sheet.answers")}
          value={answers}
          options={ANSWERS.map((choice) => ({
            value: choice,
            label: t(`groups.sheet.${choice}`),
            hint: t(`groups.sheet.${choice}Hint`),
          }))}
          onChange={setAnswers}
        />
        {answers === "lead" ? (
          <Field label={t("groups.sheet.leadLabel")}>
            {({ id }) => (
              <Select
                id={id}
                name="lead"
                value={lead}
                options={members.map((member) => ({
                  ...(member.bot ? botOption(member.bot) : { value: member.id }),
                  label: member.name,
                  ...(member.machine?.status ? { detail: member.machine.status } : {}),
                }))}
                onValueChange={setLead}
              />
            )}
          </Field>
        ) : null}
        <Field label={t("groups.sheet.purpose")} hint={t("groups.sheet.purposeHint")}>
          {({ id, describedBy }) => (
            <Textarea
              id={id}
              value={purpose}
              rows={2}
              maxLength={GROUP_PURPOSE_MAX}
              onChange={(event) => setPurpose(event.target.value)}
              placeholder={t("groups.sheet.purposePlaceholder")}
              aria-describedby={describedBy}
              className="min-h-20 resize-none"
            />
          )}
        </Field>
        <Button
          variant="primary"
          type="submit"
          disabled={!setupChanged}
          busy={saving}
          className="self-end"
        >
          {t("groups.sheet.save")}
        </Button>
      </form>

      {memory.data?.on ? (
        <LearnedFacts
          memory={`group:${groupId}`}
          kind="group"
          name={name}
          heading={t("memory.group.title")}
        />
      ) : null}

      {confirming ? (
        <section
          role="alertdialog"
          aria-labelledby={`${deleteId}-title`}
          aria-describedby={`${deleteId}-body`}
          className="rounded-xl bg-danger-soft p-4"
        >
          <h3 id={`${deleteId}-title`} className="text-subhead font-semibold">
            {t("groups.sheet.deleteTitle")}
          </h3>
          <p id={`${deleteId}-body`} className="mt-1 text-subhead text-ink-2">
            {t("groups.sheet.deleteBody")}
          </p>
          <div className="mt-4 flex flex-col-reverse gap-2 min-[640px]:flex-row min-[640px]:justify-end">
            <Button onClick={() => setConfirming(false)} disabled={deleting}>
              {t("groups.sheet.cancel")}
            </Button>
            <Button
              variant="danger"
              id="group-delete-confirm"
              onClick={() => void remove()}
              busy={deleting}
            >
              {t("groups.sheet.deleteConfirm")}
            </Button>
          </div>
        </section>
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
