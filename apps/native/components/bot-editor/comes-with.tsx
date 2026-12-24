import type { RoleView } from "@novogent/api/schemas/plans";
import { describeWhen, readableName } from "@novogent/core";
import { type KeptParts, toggled, useRoutineWords } from "@novogent/core/queries";
import { joinList, useTranslation } from "@novogent/i18n";
import { ListGroup, Row, Tile } from "@novogent/ui-native/components/list";
import { Switch } from "@novogent/ui-native/components/switch";
import { AlarmClock, BookOpen, ClipboardList, KeyRound, LayoutTemplate } from "lucide-react-native";
import { View } from "react-native";

/**
 * What a ready-made Bot brings besides its look and instructions: its routines and first task, each
 * with a switch, since they run without anyone asking; then its know-how, the views it draws with
 * and the accounts it will ask for.
 */
export function ComesWith({
  role,
  kept,
  onKept,
}: {
  role: RoleView;
  kept: KeptParts;
  onKept: (kept: KeptParts) => void;
}) {
  const { t, i18n } = useTranslation();
  const { words } = useRoutineWords();
  const { routines, firstTask, skills, views, accounts } = role;
  return (
    <View className="gap-5">
      {routines.length > 0 ? (
        <ListGroup title={t("botEditor.comes.routines")} footer={t("botEditor.comes.routinesNote")}>
          {routines.map((routine) => {
            const schedule = describeWhen(routine.when, words);
            return (
              <Row
                key={routine.id}
                testID={`comes-routine-${routine.id}`}
                leading={<Tile icon={AlarmClock} />}
                title={routine.name}
                subtitle={routine.checked ? t("botEditor.comes.checked", { schedule }) : schedule}
                trailing={
                  <Switch
                    checked={!kept.off.has(routine.id)}
                    onCheckedChange={() => onKept({ ...kept, off: toggled(kept.off, routine.id) })}
                    label={routine.name}
                  />
                }
              />
            );
          })}
        </ListGroup>
      ) : null}

      {firstTask ? (
        <ListGroup title={t("botEditor.comes.firstTask")}>
          <Row
            testID="comes-first-task"
            leading={<Tile icon={ClipboardList} />}
            title={firstTask.title}
            subtitle={t("botEditor.comes.start")}
            trailing={
              <Switch
                checked={kept.firstTask}
                onCheckedChange={(on) => onKept({ ...kept, firstTask: on })}
                label={firstTask.title}
              />
            }
          />
        </ListGroup>
      ) : null}

      {skills.length + views.length > 0 ? (
        <ListGroup title={t("botEditor.comes.brings")}>
          {skills.length > 0 ? (
            <Row
              leading={<Tile icon={BookOpen} />}
              title={t("botEditor.comes.knowHow")}
              subtitle={joinList(
                skills.map(({ name }) => readableName(name)),
                i18n.language,
              )}
            />
          ) : null}
          {views.length > 0 ? (
            <Row
              leading={<Tile icon={LayoutTemplate} />}
              title={t("botEditor.comes.views")}
              subtitle={joinList(
                views.map(({ name }) => name),
                i18n.language,
              )}
            />
          ) : null}
        </ListGroup>
      ) : null}

      {accounts.length > 0 ? (
        <ListGroup title={t("botEditor.comes.needs")} footer={t("botEditor.comes.needsNote")}>
          {accounts.map((account) => (
            <Row
              key={account.id}
              leading={<Tile icon={KeyRound} />}
              title={account.name}
              subtitle={account.use}
            />
          ))}
        </ListGroup>
      ) : null}
    </View>
  );
}
