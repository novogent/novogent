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
import { Page } from "@novogent/ui-native/components/page";
import { Select } from "@novogent/ui-native/components/select";
import { EmptyState, ListSkeleton, LoadError, Notice } from "@novogent/ui-native/components/states";
import { Text } from "@novogent/ui-native/components/text";
import { Copy, Share2, TriangleAlert } from "lucide-react-native";
import { Share, View } from "react-native";

import { BotFace } from "@/components/bot-face";
import { useCopy } from "@/components/chat/use-copy";
import { NO_ACCESS, RightsCard } from "@/components/company/bot-access";
import { useShell } from "@/components/shell/shell-context";
import { back } from "@/lib/go";
import { useSession } from "@/lib/session";

/** Asking somebody into the workspace with a link, and the links made before. */
export default function InvitationsScreen() {
  const { t } = useTranslation();
  const { list, forbidden, created, failure, creating, create, revoking, revoke } =
    useInvitations();
  return (
    <Page title={t("invitations.title")} intro={t("invitations.intro")} onBack={() => back("/")}>
      {forbidden ? (
        <EmptyState title={t("invitations.forbidden")} />
      ) : (
        <>
          <CreateForm
            // A new link starts the next invitation from nothing.
            key={created?.token}
            creating={creating}
            onCreate={create}
          />
          {created ? (
            <CreatedLink key={created.token} token={created.token} expiresAt={created.expiresAt} />
          ) : null}
          {failure ? (
            <Notice tone="danger" icon={TriangleAlert}>
              {t(failure)}
            </Notice>
          ) : null}
          {list.isPending ? (
            <ListSkeleton rows={2} />
          ) : list.isError ? (
            <LoadError message={t("invitations.loadError")} onRetry={() => void list.refetch()} />
          ) : list.data.length === 0 ? (
            <EmptyState title={t("invitations.empty")} />
          ) : (
            <ListGroup title={t("invitations.listTitle")}>
              {list.data.map((invitation) => (
                <InvitationRow
                  key={invitation.id}
                  invitation={invitation}
                  revoking={revoking(invitation.id)}
                  onRevoke={() => revoke(invitation.id)}
                />
              ))}
            </ListGroup>
          )}
        </>
      )}
    </Page>
  );
}

function CreateForm({
  creating,
  onCreate,
}: {
  creating: boolean;
  onCreate: (input: InvitationInput) => void;
}) {
  const { t } = useTranslation();
  const { roster } = useShell();
  const form = useInvitationForm(roster.rows);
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
      {roster.rows.length > 0 ? (
        <ListGroup title={t("invitations.bots")} footer={t("invitations.botsHint")}>
          {roster.rows.map(({ id, bot }) => (
            <RightsCard
              key={id}
              id={`bot:${id}`}
              title={bot.name}
              mark={<BotFace botId={id} hue={hueForBot(bot)} size={28} />}
              rights={form.given[id] ?? NO_ACCESS}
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
