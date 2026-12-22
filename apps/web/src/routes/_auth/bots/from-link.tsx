import { writtenOut } from "@novogent/api/schemas/written-out";
import type { TemplatePreview } from "@novogent/api/schemas/templates";
import { profileNameFor, botNameFromFile } from "@novogent/core";
import { joinList, useTranslation } from "@novogent/i18n";
import { BOT_HUES, DEFAULT_BOT_HUE } from "@novogent/tokens";
import { Button } from "@novogent/ui/components/button";
import { Field, Input } from "@novogent/ui/components/field";
import { Switch } from "@novogent/ui/components/switch";
import { ORPCError } from "@orpc/client";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { toast } from "sonner";

import { BackButton } from "@/components/back-button";
import { PageBar } from "@/components/bot-page/page-bar";
import { usePageScroll } from "@/components/bot-page/use-page-scroll";
import { HomeChoice, useHomeChoice, usePlacement } from "@/components/roster/home-choice";
import { ListGroup, Row } from "@/components/settings/list";
import { useShell } from "@/components/shell/shell-context";
import { EmptyState, Notice } from "@/components/states";
import { TextFiles } from "@/components/text-files";
import { client, orpc } from "@/utils/orpc";

export const Route = createFileRoute("/_auth/bots/from-link")({
  component: FromLinkScreen,
});

const PROBLEMS = {
  NOT_A_TEMPLATE: "botEditor.fromLink.notTemplate",
  TEMPLATE_TOO_BIG: "botEditor.fromLink.tooBig",
  TEMPLATE_UNREACHABLE: "botEditor.fromLink.unreachable",
  TEMPLATE_GONE: "botEditor.fromLink.gone",
  TEMPLATE_CHANGED: "botEditor.fromLink.changed",
  CONFLICT: "botEditor.fromLink.taken",
} as const;

/** The words for a refused read or install; anything unexpected reads as a plain failure. */
function problemOf(error: unknown) {
  const code = error instanceof ORPCError ? error.code : null;
  return code && Object.hasOwn(PROBLEMS, code)
    ? PROBLEMS[code as keyof typeof PROBLEMS]
    : "botEditor.fromLink.failed";
}

/** A template's name as a Bot's: "research-bot" reads "Research bot". */
const nameOf = (raw: string) => {
  const words = botNameFromFile(raw).replace(/[-_]+/g, " ").trim();
  return (words.charAt(0).toUpperCase() + words.slice(1)).slice(0, 40);
};

/**
 * A Bot made from a template link: the person pastes the link, reads every part the template
 * carries (instructions, each file of each skill, each routine's prompt and schedule), keeps what
 * they want and names the Bot; Hermes's installer brings the parts in, the routines paused.
 */
function FromLinkScreen() {
  const { t } = useTranslation();
  const { title, scrolled, under } = usePageScroll<HTMLHeadingElement>();
  const [link, setLink] = useState("");
  const read = useMutation({
    mutationFn: (address: string) => client.templates.read({ link: address }),
  });

  return (
    <div className="relative min-h-pane bg-bg">
      <PageBar
        title={t("botEditor.fromLink.title")}
        scrolled={scrolled}
        under={under}
        leading={<BackButton fallback={{ to: "/bots/new", search: {} }} />}
      />
      <main className="relative mx-auto w-full max-w-140 px-5 pb-[max(env(safe-area-inset-bottom),24px)]">
        <h1 ref={title} className="pt-1 text-large text-balance">
          {t("botEditor.fromLink.title")}
        </h1>
        <p className="mt-1 mb-6 text-subhead text-pretty text-ink-2">
          {t("botEditor.fromLink.intro")}
        </p>

        <form
          onSubmit={(event) => {
            event.preventDefault();
            if (link.trim()) read.mutate(link.trim());
          }}
        >
          <Field
            label={t("botEditor.fromLink.link")}
            error={read.isError ? t(problemOf(read.error)) : null}
          >
            {({ id, describedBy, invalid }) => (
              <div className="flex items-center gap-2">
                <Input
                  id={id}
                  name="template-link"
                  type="url"
                  inputMode="url"
                  autoComplete="off"
                  spellCheck={false}
                  value={link}
                  onChange={(event) => setLink(event.target.value)}
                  aria-describedby={describedBy}
                  aria-invalid={invalid || undefined}
                  placeholder={t("botEditor.fromLink.placeholder")}
                />
                <Button
                  type="submit"
                  variant="primary"
                  data-template-read
                  disabled={!link.trim()}
                  busy={read.isPending}
                >
                  {read.isPending ? t("botEditor.fromLink.reading") : t("botEditor.fromLink.read")}
                </Button>
              </div>
            )}
          </Field>
        </form>

        {read.data && read.variables ? (
          <Review key={read.variables} link={read.variables} template={read.data} />
        ) : null}
      </main>
    </div>
  );
}

function Review({ link, template }: { link: string; template: TemplatePreview }) {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { roster } = useShell();
  const [home, setHome] = useState("primary");
  const choice = useHomeChoice(home);
  const pending = usePlacement();
  const [name, setName] = useState(() => nameOf(template.name));
  const [instructions, setInstructions] = useState(template.instructions !== null);
  const [skills, setSkills] = useState(() => new Set(template.skills.map((skill) => skill.name)));
  const [routines, setRoutines] = useState(
    () => new Set(template.routines.map((routine) => routine.id)),
  );
  const hue = useMemo(() => {
    const worn = new Set(roster.rows.map(({ bot }) => bot.hue));
    return BOT_HUES.find((each) => !worn.has(each)) ?? DEFAULT_BOT_HUE;
  }, [roster.rows]);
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
        role: template.description.slice(0, 80),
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
      if (saved.partsInstalled)
        toast.success(t("botEditor.fromLink.added", { name: saved.bot.name }));
      else toast.error(t("botEditor.fromLink.partsFailed", { name: saved.bot.name }));
      await queryClient.invalidateQueries();
      void navigate({ to: "/bots/$botId", params: { botId: saved.bot.id } });
    },
  });
  const toggle = (set: Set<string>, value: string, on: boolean) => {
    const next = new Set(set);
    if (on) next.add(value);
    else next.delete(value);
    return next;
  };
  const empty =
    template.instructions === null && template.skills.length + template.routines.length === 0;
  const ready = name.trim() !== "" && choice.available && !empty;
  const { tone, length, rules } = template.answerStyle;
  const answers = [
    tone && `${t("botEditor.tone")}: ${t(`botEditor.tones.${tone}`)}`,
    length && `${t("botEditor.length")}: ${t(`botEditor.lengths.${length}`)}`,
    rules,
  ].filter(Boolean);

  return (
    <div data-template-review={template.source} className="mt-2 flex flex-col gap-6">
      <div className="card px-4 py-3">
        <p className="text-subhead font-semibold break-words">{template.name}</p>
        {template.description ? (
          <p className="mt-0.5 text-footnote text-pretty text-ink-2">{template.description}</p>
        ) : null}
        <p className="mt-1 text-caption text-ink-2">
          {template.source === "novogent"
            ? t("botEditor.fromLink.sourceNovogent")
            : t("botEditor.fromLink.sourceHermes")}
        </p>
      </div>

      {template.instructions !== null ? (
        <ListGroup title={t("botEditor.fromLink.instructions")}>
          <Row
            title={t("botEditor.fromLink.keepInstructions")}
            trailing={
              <Switch
                checked={instructions}
                onCheckedChange={setInstructions}
                label={t("botEditor.fromLink.keepInstructions")}
              />
            }
          />
          <li className="px-4 pb-3 hairline-t">
            <p
              data-template-instructions
              className="max-h-64 overflow-y-auto pt-3 text-footnote whitespace-pre-wrap text-pretty break-words select-text"
            >
              {writtenOut(template.instructions)}
            </p>
          </li>
          {answers.length > 0 ? (
            <li data-template-answers className="px-4 py-3 text-footnote hairline-t">
              <p className="font-medium">{t("botEditor.fromLink.answers")}</p>
              <p className="whitespace-pre-wrap text-pretty break-words text-ink-2 select-text">
                {writtenOut(answers.join("\n"))}
              </p>
            </li>
          ) : null}
        </ListGroup>
      ) : null}

      {template.skills.length > 0 ? (
        <ListGroup title={t("botEditor.fromLink.skills")}>
          {template.skills.map((skill) => (
            <li key={skill.name} data-template-skill={skill.name} className="not-first:separator-t">
              <div className="flex items-start gap-3 px-4 py-3">
                <div className="min-w-0 flex-1">
                  <p className="text-subhead font-medium break-words">{skill.name}</p>
                  {skill.description ? (
                    <p className="text-footnote text-pretty text-ink-2">
                      {writtenOut(skill.description)}
                    </p>
                  ) : null}
                </div>
                <Switch
                  checked={skills.has(skill.name)}
                  onCheckedChange={(on) => setSkills((was) => toggle(was, skill.name, on))}
                  label={t("botEditor.fromLink.keep", { name: skill.name })}
                />
              </div>
              <div className="px-4 pb-2">
                <TextFiles files={skill.files} />
              </div>
            </li>
          ))}
        </ListGroup>
      ) : null}

      {template.routines.length > 0 ? (
        <ListGroup
          title={t("botEditor.fromLink.routines")}
          footer={t("botEditor.fromLink.routinesNote")}
        >
          {template.routines.map((routine) => (
            <li
              key={routine.id}
              data-template-routine={routine.id}
              className="flex items-start gap-3 px-4 py-3 not-first:separator-t"
            >
              <div className="min-w-0 flex-1">
                <p className="text-subhead font-medium break-words">{routine.name}</p>
                {routine.schedule ? (
                  <p className="font-mono text-caption text-ink-2 select-text">
                    {routine.timezone
                      ? `${routine.schedule} · ${routine.timezone}`
                      : routine.schedule}
                  </p>
                ) : null}
                {routine.times !== null ? (
                  <p className="text-caption text-ink-2">
                    {t("botEditor.fromLink.routineTimes", { count: routine.times })}
                  </p>
                ) : null}
                {routine.skills.length > 0 ? (
                  <p className="text-caption break-words text-ink-2">
                    {t("botEditor.fromLink.routineSkills", {
                      skills: joinList(routine.skills, i18n.language),
                    })}
                  </p>
                ) : null}
                {routine.prompt ? (
                  <p className="mt-1 text-footnote whitespace-pre-wrap text-pretty break-words text-ink-2 select-text">
                    {writtenOut(routine.prompt)}
                  </p>
                ) : null}
              </div>
              <Switch
                checked={routines.has(routine.id)}
                onCheckedChange={(on) => setRoutines((was) => toggle(was, routine.id, on))}
                label={t("botEditor.fromLink.keepRoutine", { name: routine.name })}
              />
            </li>
          ))}
        </ListGroup>
      ) : null}

      {template.leftOut.length > 0 ? (
        <p data-template-left-out className="px-4 text-footnote text-pretty text-ink-2">
          {t("botEditor.fromLink.leftOut", { items: joinList(template.leftOut, i18n.language) })}
        </p>
      ) : null}

      {empty ? (
        <EmptyState>{t("botEditor.fromLink.nothing")}</EmptyState>
      ) : (
        <form
          className="space-y-4"
          onSubmit={(event) => {
            event.preventDefault();
            if (ready && !install.isPending) install.mutate();
          }}
        >
          <HomeChoice
            id="template-home"
            choice={choice}
            onChange={setHome}
            disabled={install.isPending}
          />
          <Field label={t("botEditor.fromLink.name")}>
            {({ id, describedBy }) => (
              <Input
                id={id}
                name="template-bot-name"
                value={name}
                maxLength={40}
                autoComplete="off"
                onChange={(event) => setName(event.target.value)}
                aria-describedby={describedBy}
              />
            )}
          </Field>
          {install.isError ? <Notice tone="danger">{t(problemOf(install.error))}</Notice> : null}
          <Button
            type="submit"
            variant="primary"
            size="lg"
            data-template-install
            disabled={!ready}
            busy={install.isPending}
          >
            <span className="truncate">
              {install.isPending
                ? t("botEditor.fromLink.adding")
                : name.trim()
                  ? t("botEditor.fromLink.add", { name: name.trim() })
                  : t("botEditor.fromLink.addBot")}
            </span>
          </Button>
        </form>
      )}
    </div>
  );
}
