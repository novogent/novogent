import { writtenOut } from "@novogent/api/schemas/written-out";
import type { TemplatePreview } from "@novogent/api/schemas/templates";
import { TEMPLATE_NAME_MAX } from "@novogent/core";
import { useReplacedWords, useTemplateInstall, useTemplateRead } from "@novogent/core/queries";
import { joinList, useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui/components/button";
import { Field, Input } from "@novogent/ui/components/field";
import { Switch } from "@novogent/ui/components/switch";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState } from "react";

import { BackButton } from "@/components/back-button";
import { PageBar } from "@/components/bot-page/page-bar";
import { MakerGate } from "@/components/bot-page/rights";
import { usePageScroll } from "@/components/bot-page/use-page-scroll";
import { HomeChoice, useHomeChoice } from "@/components/roster/home-choice";
import { ListGroup, Row } from "@/components/settings/list";
import { useShell } from "@/components/shell/shell-context";
import { EmptyState, Notice } from "@/components/states";
import { TextFiles } from "@/components/text-files";

export const Route = createFileRoute("/_auth/bots/from-link")({
  component: FromLinkRoute,
});

function FromLinkRoute() {
  const { t } = useTranslation();
  return (
    <MakerGate owner title={t("botEditor.fromLink.title")}>
      <FromLinkScreen />
    </MakerGate>
  );
}

/**
 * A Bot made from a template link: the person pastes the link, reads every part the template
 * carries (instructions, each file of each skill, each routine's prompt and schedule), keeps what
 * they want and names the Bot; Hermes's installer brings the parts in, the routines paused.
 */
function FromLinkScreen() {
  const { t } = useTranslation();
  const { title, scrolled, under } = usePageScroll<HTMLHeadingElement>();
  const [link, setLink] = useState("");
  const { read, busy, problem, found } = useTemplateRead();

  return (
    <div className="relative min-h-pane bg-bg">
      <PageBar
        title={t("botEditor.fromLink.title")}
        scrolled={scrolled}
        under={under}
        narrow
        leading={<BackButton fallback={{ to: "/bots/new", search: {} }} />}
      />
      <main className="relative mx-auto w-full max-w-140 px-5 pb-[max(env(safe-area-inset-bottom),24px)]">
        <h1 ref={title} className="pt-1 font-heading text-large text-balance">
          {t("botEditor.fromLink.title")}
        </h1>
        <p className="mt-1 mb-6 text-subhead text-pretty text-ink-2">
          {t("botEditor.fromLink.intro")}
        </p>

        <form
          onSubmit={(event) => {
            event.preventDefault();
            read(link);
          }}
        >
          <Field label={t("botEditor.fromLink.link")} error={problem}>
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
                  busy={busy}
                >
                  {busy ? t("botEditor.fromLink.reading") : t("botEditor.fromLink.read")}
                </Button>
              </div>
            )}
          </Field>
        </form>

        {found ? <Review key={found.link} {...found} /> : null}
      </main>
    </div>
  );
}

function Review({ link, template }: { link: string; template: TemplatePreview }) {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const { roster } = useShell();
  const [home, setHome] = useState("primary");
  const choice = useHomeChoice(home);
  const form = useTemplateInstall({
    link,
    template,
    roster,
    choice,
    open: (botId) => void navigate({ to: "/bots/$botId", params: { botId } }),
  });
  const { answers, busy } = form;
  const replaced = useReplacedWords()(template.replaced);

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
                checked={form.instructions}
                onCheckedChange={form.setInstructions}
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
          {template.starters.length > 0 ? (
            <li data-template-starters className="px-4 py-3 text-footnote hairline-t">
              <p className="font-medium">{t("botEditor.starters.title")}</p>
              <ul className="mt-1 flex flex-col gap-2">
                {template.starters.map(({ label, message }, index) => (
                  <li key={index} className="text-pretty break-words select-text">
                    <p>{writtenOut(label)}</p>
                    <p className="whitespace-pre-wrap text-ink-2">{writtenOut(message)}</p>
                  </li>
                ))}
              </ul>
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
                  checked={form.skills.has(skill.name)}
                  onCheckedChange={() => form.toggleSkill(skill.name)}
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
                checked={form.routines.has(routine.id)}
                onCheckedChange={() => form.toggleRoutine(routine.id)}
                label={t("botEditor.fromLink.keepRoutine", { name: routine.name })}
              />
            </li>
          ))}
        </ListGroup>
      ) : null}

      {replaced ? (
        <p data-template-replaced className="px-1 text-footnote text-pretty text-ink-2">
          {t("botEditor.share.review.byOwner", { what: replaced })}
        </p>
      ) : null}

      {template.leftOut.length > 0 ? (
        <p data-template-left-out className="px-1 text-footnote text-pretty text-ink-2">
          {t("botEditor.fromLink.leftOut", { items: joinList(template.leftOut, i18n.language) })}
        </p>
      ) : null}

      {form.empty ? (
        <EmptyState>{t("botEditor.fromLink.nothing")}</EmptyState>
      ) : (
        <form
          className="space-y-4"
          onSubmit={(event) => {
            event.preventDefault();
            form.install();
          }}
        >
          <HomeChoice id="template-home" choice={choice} onChange={setHome} disabled={busy} />
          <Field label={t("botEditor.fromLink.name")}>
            {({ id, describedBy }) => (
              <Input
                id={id}
                name="template-bot-name"
                value={form.name}
                maxLength={TEMPLATE_NAME_MAX}
                autoComplete="off"
                onChange={(event) => form.setName(event.target.value)}
                aria-describedby={describedBy}
              />
            )}
          </Field>
          {form.problem ? <Notice tone="danger">{form.problem}</Notice> : null}
          <Button
            type="submit"
            variant="primary"
            size="lg"
            data-template-install
            disabled={!form.ready}
            busy={busy}
          >
            <span className="truncate">{form.action}</span>
          </Button>
        </form>
      )}
    </div>
  );
}
