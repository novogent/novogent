import { keyHint, SHORTCUT_KEYS } from "@novogent/core";
import { PERSON_NAME_MAX, useProfileName, useProfilePicture } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui/components/button";
import { Field, Input } from "@novogent/ui/components/field";
import { Switch } from "@novogent/ui/components/switch";
import { useQueryClient } from "@tanstack/react-query";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { LogOut } from "lucide-react";
import { useState } from "react";

import { leaveSession } from "@/lib/sign-out";
import { applePlatform } from "@/components/palette/state";
import { PersonMark } from "@/components/person-mark";
import { unwrap } from "@/components/security/queries";
import { ButtonRow, LinkRow, ListGroup, Row, Tile } from "@/components/settings/list";
import {
  ChatWidthTrack,
  LanguageChoice,
  TextSizeChoice,
  ThemeChoice,
} from "@/components/settings/look";
import { TimeZoneChoice } from "@/components/settings/time-zone";
import { PictureChoice } from "@/components/settings/picture-choice";
import { SettingsPage } from "@/components/settings/settings-page";
import { useShell } from "@/components/shell/shell-context";
import { ListSkeleton } from "@/components/states";
import { SpeechLanguageChoice } from "@/components/voice/speech-language";
import { SpeechWordsRow } from "@/components/voice/speech-words";
import { authClient } from "@/lib/auth-client";
import { sessionQuery } from "@/lib/session";

export const Route = createFileRoute("/_auth/settings/profile")({
  component: ProfileScreen,
});

/**
 * The signed-in person's account: their picture and name as everyone in the company sees them, how
 * Novogent looks to them, and signing out.
 */
function ProfileScreen() {
  const { t } = useTranslation();
  const { editMenu, wide, columns } = useShell();
  const session = authClient.useSession();
  const known = useQueryClient().getQueryData(sessionQuery.queryKey);
  // The page's own check already knows the person while the live session is still being asked.
  const user = (session.data ?? known)?.user;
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
        {wide ? (
          <Row
            id="settings-chat-width"
            title={t("chat.width.title")}
            folds
            trailing={<ChatWidthTrack />}
          />
        ) : null}
        <Row title={t("settings.language.title")} trailing={<LanguageChoice />} />
        <Row
          id="settings-time-zone"
          title={t("settings.timeZone.title")}
          subtitle={t("settings.timeZone.note")}
          wrap
          trailing={<TimeZoneChoice />}
        />
        {wide ? (
          <Row
            id="settings-columns"
            title={t("shell.columns.hide")}
            subtitle={t("settings.appearance.columnsNote", {
              keys: keyHint(SHORTCUT_KEYS.hideColumns, applePlatform),
            })}
            wrap
            trailing={
              <Switch
                checked={columns.hidden}
                label={t("shell.columns.hide")}
                onCheckedChange={columns.set}
              />
            }
          />
        ) : null}
        <ButtonRow id="edit-menu" title={t("menuEditor.title")} onClick={editMenu} chevron />
      </ListGroup>
      <ChatChoices />
      <ListGroup title={t("voice.title")} footer={t("voice.language.note")}>
        <Row
          id="settings-speech-language"
          title={t("voice.language.title")}
          trailing={<SpeechLanguageChoice />}
        />
        <SpeechWordsRow />
      </ListGroup>
      <ListGroup>
        <LinkRow
          id="settings-writing"
          to="/settings/writing"
          title={t("readyJobs.style.title")}
          subtitle={t("readyJobs.style.row")}
          wrap
        />
        <LinkRow
          id="settings-mail"
          to="/settings/mail"
          title={t("mail.my.title")}
          subtitle={t("mail.my.row")}
          wrap
        />
      </ListGroup>
      <SignOut />
    </SettingsPage>
  );
}

/** How a chat shows a Bot's work: its steps while it works, and the lookout's side notes. */
function ChatChoices() {
  const { t } = useTranslation();
  const { stepsOpen, lookout, suggestNext } = useShell();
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
      <Row
        id="settings-suggest-next"
        title={t("settings.chat.suggest")}
        subtitle={t("settings.chat.suggestNote")}
        wrap
        trailing={
          <Switch
            checked={suggestNext.on}
            label={t("settings.chat.suggest")}
            onCheckedChange={suggestNext.set}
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
  const session = authClient.useSession();
  const { shown, saving, failed, pick } = useProfilePicture(picture, () => session.refetch());
  return (
    <PictureChoice
      label={t("settings.profile.picture")}
      action="profile-picture"
      fit="cover"
      chosen={shown !== null}
      saving={saving}
      failed={failed}
      note={t("settings.profile.pictureNote")}
      onPick={pick}
      mark={
        <PersonMark name={name} picture={shown} className="size-16 bg-fill-3 text-title text-ink" />
      }
    />
  );
}

function ProfileName({ name }: { name: string }) {
  const { t } = useTranslation();
  const form = useProfileName(name, (next) => unwrap(authClient.updateUser({ name: next })));
  return (
    <form
      className="space-y-3 card p-4"
      onSubmit={(event) => {
        event.preventDefault();
        form.submit();
      }}
    >
      <Field
        label={t("settings.profile.name")}
        hint={t("settings.profile.nameHint")}
        error={form.error}
      >
        {({ id, describedBy, invalid }) => (
          <Input
            id={id}
            name="name"
            autoComplete="name"
            maxLength={PERSON_NAME_MAX}
            value={form.draft}
            onChange={(event) => form.setDraft(event.target.value)}
            aria-describedby={describedBy}
            aria-invalid={invalid || undefined}
          />
        )}
      </Field>
      <Button variant="primary" size="form" type="submit" disabled={!form.ready} busy={form.busy}>
        {t("settings.profile.save")}
      </Button>
    </form>
  );
}
