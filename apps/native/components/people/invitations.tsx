import type { Invitation } from "@novogent/api/schemas/access";
import {
  type InvitationInput,
  invitationLink,
  useInvitationForm,
  useInvitations,
  useInvitationTime,
  useInvitationWords,
} from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { hueForBot } from "@novogent/tokens";
import { Button } from "@novogent/ui-native/components/button";
import { Field } from "@novogent/ui-native/components/field";
import { Card, ListGroup, Row } from "@novogent/ui-native/components/list";
import { Select } from "@novogent/ui-native/components/select";
import { Sheet } from "@novogent/ui-native/components/sheet";
import { ListSkeleton, LoadError, Notice } from "@novogent/ui-native/components/states";
import { Text } from "@novogent/ui-native/components/text";
import { Copy, Share2, TriangleAlert } from "lucide-react-native";
import { Share, View } from "react-native";

import { BotFace } from "@/components/bot-face";
import { useCopy } from "@/components/chat/use-copy";
import { NO_ACCESS, RightsCard } from "@/components/company/bot-access";
import { useShell } from "@/components/shell/shell-context";
import { useSession } from "@/lib/session";

/** The links made so far: every one for an owner, their own for anyone else who may invite. */
export function InvitationList() {
  const { t } = useTranslation();
  const { list, failure, revoking, revoke } = useInvitations();
  if (list.isPending) return <ListSkeleton rows={2} />;
  if (list.isError)
    return <LoadError message={t("invitations.loadError")} onRetry={() => void list.refetch()} />;
  return (
    <View className="gap-3">
      {failure ? (
        <Notice tone="danger" icon={TriangleAlert}>
          {t(failure)}
        </Notice>
      ) : null}
      <ListGroup title={t("invitations.listTitle")}>
        {list.data.length === 0 ? (
          <Row title={t("invitations.empty")} />
        ) : (
          list.data.map((invitation) => (
            <InvitationRow
              key={invitation.id}
              invitation={invitation}
              revoking={revoking(invitation.id)}
              onRevoke={() => revoke(invitation.id)}
            />
          ))
        )}
      </ListGroup>
    </View>
  );
}

function InvitationRow({
  invitation,
  revoking,
  onRevoke,
}: {
  invitation: Invitation;
  revoking: boolean;
  onRevoke: () => void;
}) {
  const { t } = useTranslation();
  const words = useInvitationWords(useShell().roster.rows)(invitation);
  return (
    <Row
      title={words.title}
      subtitle={[words.status, words.gives, words.created].filter(Boolean).join("\n")}
      trailing={
        invitation.status === "pending" ? (
          <Button
            variant="quietDanger"
            size="sm"
            busy={revoking}
            accessibilityLabel={`${t("invitations.revoke")} ${words.title}`}
            onPress={onRevoke}
          >
            {t("invitations.revoke")}
          </Button>
        ) : undefined
      }
    />
  );
}

/** Making a link: whom it is for and the Bots it opens, then the link itself in its place. */
export function InviteSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { t } = useTranslation();
  return (
    <Sheet open={open} onClose={onClose} title={t("invitations.open")}>
      <View className="gap-4 px-4 pb-2">
        <Text size="subhead" tone="ink-2" className="px-1">
          {t("invitations.intro")}
        </Text>
        <Invite />
      </View>
    </Sheet>
  );
}

function Invite() {
  const { t } = useTranslation();
  const { created, failure, creating, create } = useInvitations();
  if (created) return <CreatedLink token={created.token} expiresAt={created.expiresAt} />;
  return (
    <>
      <InviteForm creating={creating} onCreate={create} />
      {failure ? (
        <Notice tone="danger" icon={TriangleAlert}>
          {t(failure)}
        </Notice>
      ) : null}
    </>
  );
}

function InviteForm({
  creating,
  onCreate,
}: {
  creating: boolean;
  onCreate: (input: InvitationInput) => void;
}) {
  const { t } = useTranslation();
  const form = useInvitationForm(useShell().roster.rows);
  return (
    <View className="gap-4">
      <Card>
        <View className="p-3">
          <Field
            testID="invitation-label"
            label={t("invitations.label")}
            hint={t("invitations.labelHint")}
            value={form.label}
            maxLength={80}
            autoComplete="off"
            onChangeText={form.setLabel}
          />
        </View>
      </Card>
      {form.rows.length > 0 ? (
        <ListGroup title={t("invitations.bots")} footer={t("invitations.botsHint")}>
          {form.rows.map(({ id, bot, can }) => (
            <RightsCard
              key={id}
              id={`bot:${id}`}
              title={bot.name}
              mark={<BotFace botId={id} hue={hueForBot(bot)} size={28} />}
              rights={form.given[id] ?? NO_ACCESS}
              offered={can}
              switchLabel={(right) =>
                t(`company.access.switch.${right}`, { person: form.person, bot: bot.name })
              }
              onChange={(rights) => form.give(id, rights)}
            />
          ))}
        </ListGroup>
      ) : null}
      {form.first ? (
        <Card>
          <View className="p-3">
            <Select
              testID="invitation-first"
              label={t("invitations.first")}
              value={form.first.value}
              options={form.first.options}
              onChange={form.first.set}
            />
          </View>
        </Card>
      ) : null}
      <Button
        testID="invitation-create"
        variant="primary"
        size="lg"
        busy={creating}
        onPress={() => onCreate(form.input())}
      >
        {creating ? t("invitations.creating") : t("invitations.create")}
      </Button>
    </View>
  );
}

/** The new link, shown once: the server keeps only its hash and cannot show it again. */
function CreatedLink({ token, expiresAt }: { token: string; expiresAt: Date }) {
  const { t } = useTranslation();
  const { workspace } = useSession();
  const formatTime = useInvitationTime();
  const { copied, copy } = useCopy();
  const link = invitationLink(workspace.origin, token);
  return (
    <Card>
      <View className="gap-3 p-4">
        <View className="gap-1" accessibilityLiveRegion="polite">
          <Text strong accessibilityRole="header">
            {t("invitations.readyTitle")}
          </Text>
          <Text size="subhead" tone="ink-2">
            {t("invitations.readyNote")}
          </Text>
        </View>
        <Text
          testID="invitation-link"
          size="footnote"
          selectable
          accessibilityLabel={`${t("invitations.link")}, ${link}`}
          className="rounded-md bg-fill-1 px-3 py-2.5"
        >
          {link}
        </Text>
        <Text size="footnote" tone="ink-2">
          {t("invitations.expires", { time: formatTime(expiresAt) })}
        </Text>
        <Button
          testID="invitation-send"
          variant="primary"
          size="lg"
          icon={Share2}
          onPress={() => void Share.share({ message: link })}
        >
          {t("phone.settings.sendLink")}
        </Button>
        <Button testID="invitation-copy" size="lg" icon={Copy} onPress={() => void copy(link)}>
          {copied ? t("invitations.copied") : t("invitations.copy")}
        </Button>
      </View>
    </Card>
  );
}
