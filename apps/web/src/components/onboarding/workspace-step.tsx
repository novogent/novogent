import {
  createWorkspaceSchema,
  type Workspace,
  type WorkspaceStep,
} from "@novogent/api/schemas/workspaces";
import { useTranslation } from "@novogent/i18n";
import { DEFAULT_BOT_HUE } from "@novogent/tokens";
import { Button } from "@novogent/ui/components/button";
import { Field, Input } from "@novogent/ui/components/field";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useRef, useState, type CSSProperties } from "react";

import { BotFace } from "@/components/bot-face";
import { stepRows, useMaking } from "@/components/making";
import { Notice } from "@/components/states";
import { StepList } from "@/components/step-list";
import { openWorkspace } from "@/lib/desktop";
import { client, orpc } from "@/utils/orpc";

import { Bloom, StepFrame } from "./step";

const rise = (ms: number) => ({ "--delay": `${ms}ms` }) as CSSProperties;

/**
 * Names a new workspace on this server, shows what setting it up takes as the server reports each
 * step, then opens it, where its own welcome starts. A failure keeps the name for another try.
 */
export function WorkspaceStep({ onBack }: { onBack: () => void }) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const input = useRef<HTMLInputElement>(null);
  const [name, setName] = useState("");
  const [invalidName, setInvalidName] = useState(false);
  const [failed, setFailed] = useState(false);
  const { making, make } = useMaking<string, WorkspaceStep, Workspace>();
  const open = useMutation({
    retry: false,
    networkMode: "always",
    // The address can carry a setup code. Keep it out of the mutation cache.
    mutationFn: async (id: string) => {
      const { url } = await client.workspaces.open({ id });
      await openWorkspace(url);
    },
  });

  const create = async () => {
    const parsed = createWorkspaceSchema.safeParse({ name });
    if (!parsed.success) {
      setInvalidName(true);
      input.current?.focus();
      return;
    }
    setFailed(false);
    try {
      const saved = await make(parsed.data.name, (signal) =>
        client.workspaces.create(parsed.data, { signal }),
      );
      if (saved) open.mutate(saved.id);
    } catch {
      setFailed(true);
    } finally {
      void queryClient.invalidateQueries({ queryKey: orpc.workspaces.list.key() });
    }
  };

  if (making) {
    const title = t(making.made ? "botEditor.making.ready" : "botEditor.making.title", {
      name: making.subject,
    });
    const label = (step: WorkspaceStep) => t(`settings.workspaces.steps.${step}`);
    return (
      <StepFrame
        key="making"
        title={title}
        body={t(making.made ? "settings.workspaces.hint" : "settings.workspaces.making")}
      >
        <div
          data-making={making.made ? "made" : (making.step ?? "starting")}
          className="flex flex-1 flex-col items-center gap-8"
        >
          <div className="relative grid size-32 place-items-center">
            {making.made ? <Bloom /> : null}
            <BotFace
              botId="default"
              hue={DEFAULT_BOT_HUE}
              size={96}
              state={making.made ? "done" : "working"}
            />
          </div>
          {making.steps.length ? (
            <div className="ng-onboarding-rise w-full card px-4 py-1" style={rise(100)}>
              <StepList steps={stepRows(making, label)} />
            </div>
          ) : null}
          <p role="status" className="sr-only">
            {making.made
              ? title
              : making.step
                ? t("botEditor.making.now", { step: label(making.step) })
                : null}
          </p>
          {open.isError ? (
            <div className="mt-auto w-full space-y-3">
              <Notice tone="danger">{t("settings.workspaces.openFailed")}</Notice>
              <Button
                variant="primary"
                size="lg"
                name="open"
                onClick={() => open.variables && open.mutate(open.variables)}
              >
                {t("settings.workspaces.open")}
              </Button>
              <Button variant="quiet" size="lg" name="back" onClick={onBack}>
                {t("common.back")}
              </Button>
            </div>
          ) : null}
        </div>
      </StepFrame>
    );
  }

  return (
    <StepFrame
      key="name"
      title={t("settings.workspaces.create")}
      body={t("settings.workspaces.hint")}
    >
      <form
        className="flex flex-1 flex-col"
        onSubmit={(event) => {
          event.preventDefault();
          void create();
        }}
      >
        <div className="ng-onboarding-rise space-y-3" style={rise(100)}>
          <Field
            id="workspace-name"
            label={t("settings.workspaces.name")}
            error={invalidName ? t("settings.workspaces.invalid") : null}
          >
            {({ id, describedBy, invalid }) => (
              <Input
                id={id}
                ref={input}
                name="workspace-name"
                autoComplete="off"
                autoCapitalize="words"
                value={name}
                aria-describedby={describedBy}
                aria-invalid={invalid || undefined}
                onChange={(event) => {
                  setName(event.target.value);
                  setInvalidName(false);
                }}
              />
            )}
          </Field>
          {failed ? <Notice tone="danger">{t("settings.workspaces.createFailed")}</Notice> : null}
        </div>
        <div
          className="ng-onboarding-rise mt-auto flex flex-col gap-2 pt-8 md:pt-10"
          style={rise(150)}
        >
          <Button id="create-workspace" type="submit" variant="primary" size="lg">
            {t("settings.workspaces.create")}
          </Button>
          <Button variant="quiet" size="lg" name="back" onClick={onBack}>
            {t("common.back")}
          </Button>
        </div>
      </form>
    </StepFrame>
  );
}
