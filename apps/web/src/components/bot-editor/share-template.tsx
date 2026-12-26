import type { TemplateSources } from "@novogent/api/schemas/templates";
import { useOpenShares, useTemplateShare, useTemplateSources } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui/components/button";
import { Input } from "@novogent/ui/components/field";
import { Switch } from "@novogent/ui/components/switch";
import { Copy } from "lucide-react";
import { useId } from "react";
import { toast } from "sonner";

import { Sheet } from "@/components/bot-page/sheet";
import { useCopy } from "@/components/chat/use-copy";
import { ListGroup, Row } from "@/components/settings/list";
import { ListSkeleton, LoadError } from "@/components/states";
import { SERVER_URL } from "@/lib/server-url";

import { ShareReview } from "./share-review";

type Bot = { id: string; name: string; hue: number };

/**
 * Shares a Bot as a template by link: the person picks its instructions, know-how and routines
 * (everything at first), creates the link and copies it; the open links list below with a way to
 * stop each one.
 */
export function ShareTemplateSheet({
  open,
  onOpenChange,
  bot,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  bot: Bot;
}) {
  const { t } = useTranslation();
  return (
    <Sheet
      open={open}
      onOpenChange={onOpenChange}
      title={t("botEditor.share.title", { name: bot.name })}
      description={t("botEditor.share.intro", { name: bot.name })}
    >
      <ShareBody bot={bot} />
    </Sheet>
  );
}

function ShareBody({ bot }: { bot: Bot }) {
  const { t } = useTranslation();
  const sources = useTemplateSources(bot.id);
  if (sources.isPending) return <ListSkeleton rows={3} />;
  if (sources.isError) {
    return (
      <LoadError
        message={t("botEditor.share.loadError", { name: bot.name })}
        onRetry={() => void sources.refetch()}
      />
    );
  }
  return <SharePicker bot={bot} sources={sources.data} />;
}

function SharePicker({ bot, sources }: { bot: Bot; sources: TemplateSources }) {
  const { t } = useTranslation();
  const hintId = useId();
  const form = useTemplateShare({ botId: bot.id, sources, origin: SERVER_URL, reviews: true });
  const { instructions, skills, routines, picked, link, busy, finds } = form;
  if (finds)
    return (
      <div data-share-template>
        <ShareReview
          name={bot.name}
          finds={finds}
          onChange={form.changeFind}
          onShare={form.shareReviewed}
          onBack={form.leaveReview}
          busy={busy}
        />
      </div>
    );

  return (
    <div data-share-template className="flex flex-col gap-6">
      <ListGroup>
        <Row
          wrap
          title={t("botEditor.share.instructions")}
          subtitle={
            sources.instructions
              ? t("botEditor.share.instructionsHint", { name: bot.name })
              : t("botEditor.share.noInstructions", { name: bot.name })
          }
          trailing={
            <Switch
              checked={instructions}
              disabled={!sources.instructions}
              onCheckedChange={form.setInstructions}
              label={t("botEditor.share.instructions")}
            />
          }
        />
      </ListGroup>

      <ListGroup title={t("botEditor.share.skills")}>
        {sources.skills.length === 0 ? (
          <Row title={t("botEditor.share.noSkills", { name: bot.name })} wrap />
        ) : (
          sources.skills.map((skill) => (
            <Row
              key={skill.name}
              title={skill.name}
              subtitle={skill.description || undefined}
              trailing={
                <Switch
                  checked={skills.has(skill.name)}
                  onCheckedChange={() => form.toggleSkill(skill.name)}
                  label={skill.name}
                />
              }
            />
          ))
        )}
      </ListGroup>

      <ListGroup title={t("botEditor.share.routines")} footer={t("botEditor.share.routinesHint")}>
        {sources.routines.length === 0 ? (
          <Row title={t("botEditor.share.noRoutines", { name: bot.name })} wrap />
        ) : (
          sources.routines.map((routine) => (
            <Row
              key={routine.id}
              title={routine.name}
              subtitle={routine.schedule ?? undefined}
              trailing={
                <Switch
                  checked={routines.has(routine.id)}
                  onCheckedChange={() => form.toggleRoutine(routine.id)}
                  label={routine.name}
                />
              }
            />
          ))
        )}
      </ListGroup>

      {link ? (
        <CreatedLink link={link} />
      ) : (
        <div className="grid gap-2">
          <Button
            variant="primary"
            size="lg"
            data-share-create
            disabled={!picked}
            busy={busy}
            aria-describedby={picked ? undefined : hintId}
            onClick={form.share}
          >
            {busy ? t("botEditor.share.creating") : t("botEditor.share.create")}
          </Button>
          {picked ? null : (
            <p id={hintId} className="px-1 text-center text-footnote text-ink-2">
              {t("botEditor.share.pickOne")}
            </p>
          )}
        </div>
      )}

      <OpenShares botId={bot.id} />
    </div>
  );
}

function CreatedLink({ link }: { link: string }) {
  const { t } = useTranslation();
  const id = useId();
  const { copy: put } = useCopy(t("botEditor.share.copyFailed"));
  const copy = async () => {
    if (await put(link)) toast.success(t("botEditor.share.copied"));
  };
  return (
    <div className="space-y-2">
      <label htmlFor={id} className="block px-1 text-footnote font-medium text-ink-2">
        {t("botEditor.share.link")}
      </label>
      <div className="flex items-center gap-2">
        <Input
          id={id}
          name="template-link"
          readOnly
          value={link}
          onFocus={(event) => event.currentTarget.select()}
          className="flex-1 font-mono"
        />
        <Button variant="primary" onClick={() => void copy()} icon={<Copy aria-hidden />}>
          {t("botEditor.share.copy")}
        </Button>
      </div>
      <p className="px-1 text-footnote text-pretty text-ink-2">{t("botEditor.share.linkHint")}</p>
    </div>
  );
}

function OpenShares({ botId }: { botId: string }) {
  const { t } = useTranslation();
  const { shares, stopping, stop } = useOpenShares(botId);
  if (shares.length === 0) return null;
  return (
    <ListGroup title={t("botEditor.share.shared")}>
      {shares.map(({ id, parts, by }) => (
        <Row
          key={id}
          id={`template-share-${id}`}
          title={parts}
          subtitle={by}
          trailing={
            <Button size="sm" data-action="stop-share" disabled={stopping} onClick={() => stop(id)}>
              {t("botEditor.share.stop")}
              <span className="sr-only"> {parts}</span>
            </Button>
          }
        />
      ))}
    </ListGroup>
  );
}
