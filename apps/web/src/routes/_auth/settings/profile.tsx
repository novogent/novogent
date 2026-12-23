import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui/components/button";
import { Field, Input } from "@novogent/ui/components/field";
import { Switch } from "@novogent/ui/components/switch";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { ListFilter, LogOut } from "lucide-react";
import { useState } from "react";

import { leaveSession } from "@/lib/sign-out";
import { PersonMark } from "@/components/person-mark";
import { unwrap } from "@/components/security/queries";
import { ButtonRow, ListGroup, Row, Tile } from "@/components/settings/list";
import { LanguageChoice, TextSizeChoice, ThemeChoice } from "@/components/settings/look";
import { TimeZoneChoice } from "@/components/settings/time-zone";
import { PictureChoice } from "@/components/settings/picture-choice";
import { SettingsPage } from "@/components/settings/settings-page";
import { useShell } from "@/components/shell/shell-context";
import { ListSkeleton } from "@/components/states";
import { SpeechLanguageChoice } from "@/components/voice/speech-language";
import { SpeechWordsRow } from "@/components/voice/speech-words";
import { authClient } from "@/lib/auth-client";
import { orpc } from "@/utils/orpc";

export const Route = createFileRoute("/_auth/settings/profile")({
  component: ProfileScreen,
});

/** The longest name the field takes; a name is a line in the workspace menu and in the organization chart. */
const NAME_MAX = 80;

/**
 * The signed-in person's account: their picture and name as everyone in the company sees them, how
 * Novogent looks to them, and signing out.
 */
function ProfileScreen() {
  const { t } = useTranslation();
  const { editMenu } = useShell();
  const session = authClient.useSession();
  const user = session.data?.user;
  return (
    <SettingsPage title={t("settings.account.title")} intro={t("settings.account.intro")}>
      {user ? (
        <>
          <ProfilePicture name={user.name || user.email} picture={user.image ?? null} />
          {/* Keyed, so the field starts from a name saved elsewhere. */}
          <ProfileName key={user.name} name={user.name} />
          <ListGroup>
            <Row title={t("settings.profile.email")} detail={user.email} />
          </ListGroup>
        </>
      ) : (
        <ListSkeleton label={t("common.loading")} rows={3} />
      )}
      <ListGroup title={t("settings.appearance.title")} footer={t("settings.appearance.note")}>
        <Row title={t("settings.appearance.theme")} trailing={<ThemeChoice />} folds />
        <Row title={t("settings.appearance.textSize")} trailing={<TextSizeChoice />} />
        <Row title={t("settings.language.title")} trailing={<LanguageChoice />} />
        <Row
          id="settings-time-zone"
          title={t("settings.timeZone.title")}
          subtitle={t("settings.timeZone.note")}
          wrap
          trailing={<TimeZoneChoice />}
        />
        <ButtonRow
          id="edit-menu"
          icon={
            <Tile>
              <ListFilter aria-hidden />
            </Tile>
          }
          title={t("menuEditor.title")}
          onClick={editMenu}
          chevron
        />
      </ListGroup>
      <ChatChoices />
      <ListGroup title={t("voice.title")} footer={t("voice.language.note")}>
        <Row title={t("voice.language.title")} trailing={<SpeechLanguageChoice />} />
        <SpeechWordsRow />
      </ListGroup>
      <SignOut />
    </SettingsPage>
  );
}

/** How a chat shows a Bot at work: its steps listed open, or folded to the latest one. */
function ChatChoices() {
  const { t } = useTranslation();
  const { stepsOpen, lookout } = useShell();
  return (
    <ListGroup title={t("settings.chat.title")}>
      <Row
        id="settings-steps-open"
        title={t("settings.chat.steps")}
        subtitle={t("settings.chat.stepsNote")}
        wrap
        trailing={
          <Switch
            checked={stepsOpen.open}
            label={t("settings.chat.steps")}
            onCheckedChange={stepsOpen.set}
          />
        }
      />
      <Row
        id="settings-lookout"
        title={t("settings.chat.lookout")}
        subtitle={t("settings.chat.lookoutNote")}
        wrap
        trailing={
          <Switch
            checked={lookout.on}
            label={t("settings.chat.lookout")}
            onCheckedChange={lookout.set}
          />
        }
      />
    </ListGroup>
  );
}

function SignOut() {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [state, setState] = useState<"idle" | "busy" | "failed">("idle");

  const signOut = async () => {
    setState("busy");
    // Signed out, this browser stops getting the person's notifications.
    const result = await leaveSession();
    if (!result || result.error) {
      setState("failed");
      return;
    }
    queryClient.clear();
    await navigate({ to: "/login", replace: true });
  };

  return (
    <ListGroup
      footer={
        state === "failed" ? (
          <span role="alert" className="text-danger">
            {t("settings.signOutFailed")}
          </span>
        ) : undefined
      }
    >
      <ButtonRow
        id="settings-sign-out"
        onClick={() => void signOut()}
        disabled={state === "busy"}
        icon={
          <Tile>
            <LogOut />
          </Tile>
        }
        title={state === "busy" ? t("settings.signingOut") : t("settings.signOut")}
      />
    </ListGroup>
  );
}

function ProfilePicture({ name, picture }: { name: string; picture: string | null }) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const session = authClient.useSession();
  const save = useMutation(
    orpc.settings.setPicture.mutationOptions({
      onSuccess: async () => {
        await session.refetch();
        await queryClient.invalidateQueries({ queryKey: orpc.organization.chart.key() });
      },
    }),
  );
  const shown = save.isPending ? save.variables.picture : picture;
  return (
    <PictureChoice
      label={t("settings.profile.picture")}
      action="profile-picture"
      fit="cover"
      chosen={shown !== null}
      saving={save.isPending}
      failed={save.isError ? t("settings.profile.pictureFailed") : null}
      note={t("settings.profile.pictureNote")}
      onPick={(next) => save.mutate({ picture: next })}
      mark={
        <PersonMark name={name} picture={shown} className="size-16 bg-fill-3 text-title text-ink" />
      }
    />
  );
}

function ProfileName({ name }: { name: string }) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const [draft, setDraft] = useState(name);
  const save = useMutation({
    mutationFn: (next: string) => unwrap(authClient.updateUser({ name: next })),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: orpc.organization.chart.key() }),
  });
  const next = draft.trim();
  const empty = draft.length > 0 && next === "";
  return (
    <form
      className="space-y-3 card p-4"
      onSubmit={(event) => {
        event.preventDefault();
        if (next && next !== name) save.mutate(next);
      }}
    >
      <Field
        label={t("settings.profile.name")}
        hint={t("settings.profile.nameHint")}
        error={
          empty
            ? t("settings.profile.nameEmpty")
            : save.isError
              ? t("settings.profile.nameFailed")
              : null
        }
      >
        {({ id, describedBy, invalid }) => (
          <Input
            id={id}
            name="name"
            autoComplete="name"
            maxLength={NAME_MAX}
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            aria-describedby={describedBy}
            aria-invalid={invalid || undefined}
          />
        )}
      </Field>
      <Button
        variant="primary"
        size="lg"
        type="submit"
        disabled={!next || next === name}
        busy={save.isPending}
      >
        {t("settings.profile.save")}
      </Button>
    </form>
  );
}
