import { hostOf } from "@novogent/core/server-address";
import { useMemberTitle } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { ListGroup, Row, Tile } from "@novogent/ui-native/components/list";
import { Sheet } from "@novogent/ui-native/components/sheet";
import { Building2, LogOut, Plus, Settings, ShieldCheck } from "lucide-react-native";
import { View } from "react-native";

import { PersonMark } from "@/components/marks";
import { LanguageChoice, ThemeChoice } from "@/components/settings/look";
import { PlanLimitsPanel } from "@/components/settings/plan-limits";
import { go, type Path } from "@/lib/go";
import { useSession } from "@/lib/session";
import { chooseWorkspace, closeWorkspace, useWorkspaces } from "@/lib/workspaces";

/**
 * The workspaces of this phone, what is left of the connected plans, then the person in the open one: their profile, theme, language and
 * security, and signing out. Each workspace has a sign-in of its own.
 */
export function AccountSheet({
  open,
  onClose,
  onLeave,
}: {
  open: boolean;
  onClose: () => void;
  /** Runs before a page opens, so the menu closes with the sheet. */
  onLeave: () => void;
}) {
  const { t } = useTranslation();
  const { workspace, person, picture, signOut } = useSession();
  const { all } = useWorkspaces();
  const title = useMemberTitle(person.id);
  const to = (path: Path) => {
    onLeave();
    go(path);
  };
  return (
    <Sheet open={open} onClose={onClose} title={t("shell.rail.account")}>
      <View className="gap-4 px-4 pb-2">
        <ListGroup title={t("shell.companies.title")}>
          {all.map((each) => (
            <Row
              key={each.id}
              testID={`workspace-${hostOf(each.origin)}`}
              leading={<Tile icon={Building2} />}
              title={hostOf(each.origin)}
              chosen={each.id === workspace.id}
              onPress={() => {
                onLeave();
                chooseWorkspace(each.id);
              }}
            />
          ))}
          <Row
            testID="another"
            leading={<Tile icon={Plus} />}
            title={t("shell.companies.add")}
            onPress={() => {
              onLeave();
              closeWorkspace();
            }}
          />
        </ListGroup>
        <PlanLimitsPanel
          close={(then) => {
            onLeave();
            then();
          }}
        />
        <ListGroup>
          <Row
            testID="account-profile"
            leading={<PersonMark name={person.name || person.email} picture={picture} size={40} />}
            title={person.name || person.email}
            subtitle={[title, person.name ? person.email : null].filter(Boolean).join(" · ")}
            opens
            onPress={() => to("/settings/profile")}
          />
          <Row title={t("settings.appearance.theme")} trailing={<ThemeChoice />} />
          <LanguageChoice />
        </ListGroup>
        <ListGroup>
          <Row
            leading={<Tile icon={Settings} />}
            title={t("settings.title")}
            opens
            onPress={() => to("/settings")}
          />
          <Row
            leading={<Tile icon={ShieldCheck} />}
            title={t("settings.sections.security")}
            opens
            onPress={() => to("/settings/security")}
          />
          <Row
            testID="sign-out"
            leading={<Tile icon={LogOut} />}
            title={t("settings.signOut")}
            danger
            onPress={() => {
              onLeave();
              void signOut();
            }}
          />
        </ListGroup>
      </View>
    </Sheet>
  );
}
