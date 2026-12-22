import type { RoleView } from "@novogent/api/schemas/plans";
import { describeWhen, readableName } from "@novogent/core";
import { joinList, useTranslation } from "@novogent/i18n";
import { Switch } from "@novogent/ui/components/switch";
import { AlarmClock, BookOpen, ClipboardList, KeyRound, LayoutTemplate } from "lucide-react";

import { useRoutineWords } from "@/components/routines/use-words";
import { ListGroup, Row, Tile } from "@/components/settings/list";

/** What of a ready-made Bot the person keeps: the routines turned off, and its first task. */
export interface KeptParts {
  off: ReadonlySet<string>;
  firstTask: boolean;
}

export const EVERY_PART: KeptParts = { off: new Set(), firstTask: true };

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
  const toggle = (id: string, on: boolean) => {
    const off = new Set(kept.off);
    if (on) off.delete(id);
    else off.add(id);
    onKept({ ...kept, off });
  };
  const { routines, firstTask, skills, views, accounts } = role;
  return (
    <div data-comes-with={role.id} className="space-y-5">
      {routines.length > 0 ? (
        <ListGroup title={t("botEditor.comes.routines")} footer={t("botEditor.comes.routinesNote")}>
          {routines.map((routine) => {
            const schedule = describeWhen(routine.when, words);
            return (
              <Row
                key={routine.id}
                id={`comes-routine-${routine.id}`}
                wrap
                icon={
                  <Tile>
                    <AlarmClock />
                  </Tile>
                }
                title={routine.name}
                subtitle={routine.checked ? t("botEditor.comes.checked", { schedule }) : schedule}
                trailing={
                  <Switch
                    checked={!kept.off.has(routine.id)}
                    onCheckedChange={(on) => toggle(routine.id, on)}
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
            id="comes-first-task"
            wrap
            icon={
              <Tile>
                <ClipboardList />
              </Tile>
            }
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
              wrap
              icon={
                <Tile>
                  <BookOpen />
                </Tile>
              }
              title={t("botEditor.comes.knowHow")}
              subtitle={joinList(
                skills.map(({ name }) => readableName(name)),
                i18n.language,
              )}
            />
          ) : null}
          {views.length > 0 ? (
            <Row
              wrap
              icon={
                <Tile>
                  <LayoutTemplate />
                </Tile>
              }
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
              wrap
              icon={
                <Tile>
                  <KeyRound />
                </Tile>
              }
              title={account.name}
              subtitle={account.use}
            />
          ))}
        </ListGroup>
      ) : null}
    </div>
  );
}
