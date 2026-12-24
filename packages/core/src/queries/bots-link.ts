import type { TemplatePreview } from "@novogent/api/schemas/templates";
import { useTranslation } from "@novogent/i18n";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useMemo, useState } from "react";

import { freeHue, profileNameFor, templateBotName, templateProblem } from "../index.ts";
import type { RosterState } from "../react/use-roster.ts";
import { useApi } from "./api.ts";
import { type HomeChoiceState, usePlacement } from "./bots-home.ts";
import { toggled } from "./group-people.ts";

const ROLE_MAX = 80;

/** Reads the template at a link, every part of it, before anything is added. */
export function useTemplateRead() {
  const { t } = useTranslation();
  const { client } = useApi();
  const read = useMutation({
    mutationFn: (address: string) => client.templates.read({ link: address }),
  });
  return {
    read: (address: string) => {
      if (address.trim()) read.mutate(address.trim());
    },
    busy: read.isPending,
    problem: read.isError ? t(templateProblem(read.error)) : null,
    found: read.data && read.variables ? { link: read.variables, template: read.data } : null,
  };
}

/**
 * A Bot made from a template somebody read: what they keep of it, its name here, and the install,
 * which brings the routines in paused.
 */
export function useTemplateInstall({
  link,
  template,
  roster,
  choice,
  open,
}: {
  link: string;
  template: TemplatePreview;
  roster: RosterState;
  choice: HomeChoiceState;
  open: (botId: string) => void;
}) {
  const { t } = useTranslation();
  const { client, orpc, tell } = useApi();
  const queryClient = useQueryClient();
  const pending = usePlacement();
  const [name, setName] = useState(() => templateBotName(template.name));
  const [instructions, setInstructions] = useState(template.instructions !== null);
  const [skills, setSkills] = useState<ReadonlySet<string>>(
    () => new Set(template.skills.map((skill) => skill.name)),
  );
  const [routines, setRoutines] = useState<ReadonlySet<string>>(
    () => new Set(template.routines.map((routine) => routine.id)),
  );
  const hue = useMemo(() => freeHue(roster.rows.map(({ bot }) => bot)), [roster.rows]);
  const { home } = choice;
  const install = useMutation({
    mutationFn: () =>
      client.templates.install({
        home,
        link,
        digest: template.digest,
        ...pending.take(JSON.stringify([home, name.trim(), instructions]), {
          profileName: profileNameFor(name.trim(), choice.takenProfiles),
          name: name.trim(),
          hue,
        }),
        role: template.description.slice(0, ROLE_MAX),
        instructions,
        skills: [...skills],
        routines: [...routines],
      }),
    onError: (error) => {
      pending.failed(error);
      void queryClient.invalidateQueries({ queryKey: orpc.bots.list.key() });
    },
    onSuccess: async (saved) => {
      pending.clear();
      tell(
        saved.partsInstalled
          ? {
              tone: "success",
              text: t("botEditor.fromLink.added", { name: saved.bot.name }),
            }
          : {
              tone: "error",
              text: t("botEditor.fromLink.partsFailed", { name: saved.bot.name }),
            },
      );
      await queryClient.invalidateQueries();
      open(saved.bot.id);
    },
  });
  const empty =
    template.instructions === null && template.skills.length + template.routines.length === 0;
  const ready = name.trim() !== "" && choice.available && !empty;
  const { tone, length, rules } = template.answerStyle;
  return {
    name,
    setName,
    instructions,
    setInstructions,
    skills,
    toggleSkill: (skill: string) => setSkills((was) => toggled(was, skill)),
    routines,
    toggleRoutine: (id: string) => setRoutines((was) => toggled(was, id)),
    /** How its Bot answers, a line each. */
    answers: [
      tone && `${t("botEditor.tone")}: ${t(`botEditor.tones.${tone}`)}`,
      length && `${t("botEditor.length")}: ${t(`botEditor.lengths.${length}`)}`,
      rules,
    ].filter(Boolean),
    /** The template has nothing to bring in. */
    empty,
    ready,
    busy: install.isPending,
    problem: install.isError ? t(templateProblem(install.error)) : null,
    /** What the button that adds it says. */
    action: install.isPending
      ? t("botEditor.fromLink.adding")
      : name.trim()
        ? t("botEditor.fromLink.add", { name: name.trim() })
        : t("botEditor.fromLink.addBot"),
    install: () => {
      if (ready && !install.isPending) install.mutate();
    },
  };
}
