import type { TemplateShare, TemplateSources } from "@novogent/api/schemas/templates";
import { dateFormat } from "@novogent/core";
import { joinList, useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui/components/button";
import { Input } from "@novogent/ui/components/field";
import { Switch } from "@novogent/ui/components/switch";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Copy } from "lucide-react";
import { useId, useMemo, useState } from "react";
import { toast } from "sonner";

import { Sheet } from "@/components/bot-page/sheet";
import { ListGroup, Row } from "@/components/settings/list";
import { ListSkeleton, LoadError } from "@/components/states";
import { SERVER_URL } from "@/lib/server-url";
import { client, orpc } from "@/utils/orpc";

type Bot = { id: string; name: string; hue: number };

/** The address another Novogent reads a shared template at. */
export const templateLink = (token: string) => `${SERVER_URL}/api/templates/${token}`;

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
  const sources = useQuery({
    ...orpc.templates.sources.queryOptions({ input: { botId: bot.id } }),
    meta: { ownErrorState: true },
  });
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
  const queryClient = useQueryClient();
  const hintId = useId();
  const [instructions, setInstructions] = useState(sources.instructions);
  const [skills, setSkills] = useState(() => new Set(sources.skills.map((skill) => skill.name)));
  const [routines, setRoutines] = useState(
    () => new Set(sources.routines.map((routine) => routine.id)),
  );
  const [link, setLink] = useState<string | null>(null);
  const picked = instructions || skills.size + routines.size > 0;

  const share = useMutation({
    mutationFn: () =>
      client.templates.share({
        botId: bot.id,
        instructions,
        skills: [...skills],
        routines: [...routines],
      }),
    onSuccess: ({ token }) => {
      setLink(templateLink(token));
      void queryClient.invalidateQueries({ queryKey: orpc.templates.shares.key() });
    },
    onError: () => toast.error(t("botEditor.share.failed")),
  });

  const toggle = (set: Set<string>, value: string, on: boolean) => {
    const next = new Set(set);
    if (on) next.add(value);
    else next.delete(value);
    return next;
  };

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
              onCheckedChange={setInstructions}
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
                  onCheckedChange={(on) => setSkills((was) => toggle(was, skill.name, on))}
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
                  onCheckedChange={(on) => setRoutines((was) => toggle(was, routine.id, on))}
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
            busy={share.isPending}
            aria-describedby={picked ? undefined : hintId}
            onClick={() => share.mutate()}
          >
            {share.isPending ? t("botEditor.share.creating") : t("botEditor.share.create")}
          </Button>
          {picked ? null : (
            <p id={hintId} className="px-4 text-center text-footnote text-ink-2">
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
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(link);
      toast.success(t("botEditor.share.copied"));
    } catch {
      toast.error(t("botEditor.share.copyFailed"));
    }
  };
  return (
    <div className="space-y-2">
      <label htmlFor={id} className="block px-4 text-footnote font-semibold text-ink-2">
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
      <p className="px-4 text-footnote text-pretty text-ink-2">{t("botEditor.share.linkHint")}</p>
    </div>
  );
}

function OpenShares({ botId }: { botId: string }) {
  const { t, i18n } = useTranslation();
  const queryClient = useQueryClient();
  const shares = useQuery({
    ...orpc.templates.shares.queryOptions({ input: { botId } }),
    meta: { ownErrorState: true },
  });
  const day = useMemo(() => dateFormat(i18n.language, { dateStyle: "medium" }), [i18n.language]);
  const stop = useMutation({
    mutationFn: (id: string) => client.templates.stop({ id }),
    onSuccess: () => {
      toast(t("botEditor.share.stopped"));
      void queryClient.invalidateQueries({ queryKey: orpc.templates.shares.key() });
    },
    onError: () => toast.error(t("botEditor.share.stopFailed")),
  });
  const parts = (share: TemplateShare) =>
    joinList(
      [
        share.instructions ? t("botEditor.share.partInstructions") : null,
        share.skills.length > 0
          ? t("botEditor.share.partSkills", { count: share.skills.length })
          : null,
        share.routines.length > 0
          ? t("botEditor.share.partRoutines", { count: share.routines.length })
          : null,
      ].filter((each) => each !== null),
      i18n.language,
    );

  if (!shares.data?.length) return null;
  return (
    <ListGroup title={t("botEditor.share.shared")}>
      {shares.data.map((share) => {
        const when = day.format(share.createdAt);
        return (
          <Row
            key={share.id}
            id={`template-share-${share.id}`}
            title={parts(share)}
            subtitle={
              share.sharedBy
                ? t("botEditor.share.sharedBy", { name: share.sharedBy, when })
                : t("botEditor.share.sharedWhen", { when })
            }
            trailing={
              <Button
                size="sm"
                data-action="stop-share"
                disabled={stop.isPending}
                onClick={() => stop.mutate(share.id)}
              >
                {t("botEditor.share.stop")}
                <span className="sr-only"> {parts(share)}</span>
              </Button>
            }
          />
        );
      })}
    </ListGroup>
  );
}
