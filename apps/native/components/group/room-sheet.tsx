import {
  type GroupAnswers,
  GROUP_NAME_MAX,
  GROUP_PURPOSE_MAX,
  type GroupSettings,
} from "@novogent/api/schemas/groups";
import type { Audience } from "@novogent/api/schemas/shared";
import { type LabelledMember, useGroupSetup } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui-native/components/button";
import { Field } from "@novogent/ui-native/components/field";
import { ListGroup, Row } from "@novogent/ui-native/components/list";
import { Select } from "@novogent/ui-native/components/select";
import { Sheet } from "@novogent/ui-native/components/sheet";
import { Trash2, Users } from "lucide-react-native";
import { useState } from "react";
import { View } from "react-native";

import { BotFace } from "@/components/bot-face";
import { ChoiceList } from "@/components/choice-list";
import { LearnedFacts } from "@/components/memory/learned-facts";
import { useMemoryService } from "@/components/memory/use-memory-service";
import { go } from "@/lib/go";
import { useSession } from "@/lib/session";

import { AudienceList } from "./audience";
import { DeleteGroupConfirm } from "./delete-confirm";
import { FaceRow } from "./faces";
import { MemberEditor } from "./member-editor";

const ANSWERS: readonly GroupAnswers[] = ["everyone", "lead", "auto"];

interface RoomProps {
  groupId: string;
  name: string;
  members: readonly LabelledMember[];
  audience: Audience | null;
  settings: GroupSettings | null;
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
 * The group's own page over its conversation: its name, its Bots and their chats, the people who
 * read it, who answers, what it is for, what it learned, and its end.
 */
export function RoomSheet({
  open,
  onOpenChange,
  ...room
}: RoomProps & { open: boolean; onOpenChange: (open: boolean) => void }) {
  const { t } = useTranslation();
  const close = () => onOpenChange(false);
  return (
    <Sheet open={open} onClose={close} title={t("groups.sheet.title")}>
      <SheetBody {...room} onClose={close} />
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
  onBots,
  onSetup,
  onDelete,
  onClose,
}: RoomProps & { onClose: () => void }) {
  const { t } = useTranslation();
  const { person } = useSession();
  const setup = useGroupSetup({ name, members, settings, onRename, onSetup });
  const memory = useMemoryService();
  const [changing, setChanging] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const hosts = audience === null || audience.host === person.id;

  return (
    <View className="gap-7 px-4">
      <View className="items-center pt-1">
        <FaceRow size={48} faces={members} />
      </View>

      <View className="gap-2">
        <Field
          testID="group-rename"
          label={t("groups.sheet.name")}
          value={setup.draftName}
          maxLength={GROUP_NAME_MAX}
          onChangeText={setup.setDraftName}
          onSubmitEditing={() => void setup.rename()}
          returnKeyType="done"
          autoComplete="off"
        />
        <View className="items-end">
          <Button
            testID="group-rename-save"
            disabled={!setup.nameChanged}
            busy={setup.renaming}
            onPress={() => void setup.rename()}
          >
            {t("groups.sheet.saveName")}
          </Button>
        </View>
      </View>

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
        <View className="items-start gap-3">
          <View className="self-stretch">
            <ListGroup title={t("groups.sheet.members")}>
              {members.map((member) => (
                <Row
                  key={member.id}
                  testID={`open-member-${member.id}`}
                  leading={<BotFace botId={member.id} hue={member.hue} size={28} />}
                  title={member.bot?.name ?? member.name}
                  subtitle={
                    [member.bot ? member.machine?.label : null, member.machine?.status]
                      .filter(Boolean)
                      .join(" · ") || undefined
                  }
                  opens
                  onPress={() => {
                    onClose();
                    go(`/bots/${member.id}`);
                  }}
                />
              ))}
            </ListGroup>
          </View>
          <Button testID="group-change-bots" icon={Users} onPress={() => setChanging(true)}>
            {t("groups.sheet.changeBots")}
          </Button>
        </View>
      )}

      {audience && audience.people.length > 0 ? (
        <AudienceList
          id={groupId}
          botIds={members.map((member) => member.id)}
          audience={audience}
          onChanged={onClose}
        />
      ) : null}

      <View className="gap-5">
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
          <Select
            testID="group-lead"
            label={t("groups.sheet.leadLabel")}
            value={setup.lead}
            options={members.map((member) => {
              const detail = member.machine?.status ?? member.bot?.description;
              return {
                value: member.id,
                label: member.name,
                art: <BotFace botId={member.id} hue={member.hue} size={24} still />,
                ...(detail ? { detail } : {}),
              };
            })}
            onChange={setup.setLead}
          />
        ) : null}
        <Field
          testID="group-purpose"
          label={t("groups.sheet.purpose")}
          hint={t("groups.sheet.purposeHint")}
          value={setup.purpose}
          multiline
          maxLength={GROUP_PURPOSE_MAX}
          onChangeText={setup.setPurpose}
          placeholder={t("groups.sheet.purposePlaceholder")}
        />
        <View className="items-end">
          <Button
            testID="group-setup-save"
            variant="primary"
            disabled={!setup.setupChanged}
            busy={setup.saving}
            onPress={() => void setup.save()}
          >
            {t("groups.sheet.save")}
          </Button>
        </View>
      </View>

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
          onDelete={onDelete}
          onCancel={() => setConfirming(false)}
        />
      ) : hosts ? (
        <Button
          testID="group-delete"
          variant="quietDanger"
          icon={Trash2}
          onPress={() => setConfirming(true)}
        >
          {t("groups.sheet.delete")}
        </Button>
      ) : null}
    </View>
  );
}
