import type { Learning, LearningSettings, PendingWrite } from "@novogent/api/schemas/memory";
import { dateFormat } from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui/components/button";
import { Switch } from "@novogent/ui/components/switch";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { isDefinedError } from "@orpc/client";
import { Brain } from "lucide-react";
import { toast } from "sonner";

import { ListGroup, Row } from "@/components/settings/list";
import { changeCached } from "@novogent/core/queries";
import { orpc, parting } from "@/utils/orpc";

// Background writes appear on their own after a turn, so the list looks again now and then.
const REFRESH_MS = 15_000;

function useLearning(botId: string) {
  const options = orpc.memory.learning.queryOptions({ input: { botId } });
  return {
    options,
    query: useQuery({ ...options, meta: { ownErrorState: true }, refetchInterval: REFRESH_MS }),
  };
}

function WriteCard({ botId, name, write }: { botId: string; name: string; write: PendingWrite }) {
  const { t, i18n } = useTranslation();
  const queryClient = useQueryClient();
  const answer = useMutation(
    orpc.memory.answerWrite.mutationOptions({
      onSuccess: (_result, input) => {
        if (input.apply) toast.success(t("memory.learning.saved", { name }));
        void queryClient.invalidateQueries({ queryKey: orpc.memory.key() });
      },
      onError: (error) => {
        const code = isDefinedError(error) ? error.code : null;
        toast.error(
          code === "WRITE_REFUSED"
            ? t("memory.learning.refused")
            : code === "BOT_BUSY"
              ? t("memory.learning.busy", { name })
              : t("memory.learning.answerFailed"),
        );
        void queryClient.invalidateQueries({ queryKey: orpc.memory.learning.key() });
      },
    }),
  );
  const when = dateFormat(i18n.language, {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(write.at);
  const reply = (apply: boolean) => answer.mutate({ botId, kind: write.kind, id: write.id, apply });
  const busy = answer.isPending;
  return (
    <li data-pending-write={write.id} className="px-4 py-3 not-first:separator-t">
      <p className="text-footnote text-ink-2">
        {write.kind === "memory" ? t("memory.learning.kindMemory") : t("memory.learning.kindSkill")}
        {" · "}
        {write.background ? t("memory.learning.fromReview") : t("memory.learning.fromChat")}
        {" · "}
        <time dateTime={new Date(write.at).toISOString()}>{when}</time>
      </p>
      {write.summary ? (
        <p className="mt-1 text-subhead font-medium text-pretty break-words">{write.summary}</p>
      ) : null}
      {write.text ? (
        <p className="mt-1 line-clamp-6 text-subhead whitespace-pre-wrap break-words text-ink-2 select-text">
          {write.text}
        </p>
      ) : null}
      <div className="mt-3 flex flex-wrap gap-2">
        <Button
          variant="primary"
          data-answer="save"
          disabled={busy}
          busy={busy && answer.variables?.apply === true}
          onClick={() => reply(true)}
        >
          {t("memory.learning.save")}
        </Button>
        <Button data-answer="skip" disabled={busy} onClick={() => reply(false)}>
          {t("memory.learning.skip")}
        </Button>
      </div>
    </li>
  );
}

/** The memory and skill writes waiting for a person, at the top of the page; nothing while none waits. */
export function PendingWrites({ botId, name }: { botId: string; name: string }) {
  const { t } = useTranslation();
  const { query } = useLearning(botId);
  const pending = query.data?.pending ?? [];
  if (pending.length === 0) return null;
  return (
    <ListGroup title={t("memory.learning.waiting", { count: pending.length, name })}>
      {pending.map((write) => (
        <WriteCard key={`${write.kind}-${write.id}`} botId={botId} name={name} write={write} />
      ))}
    </ListGroup>
  );
}

const SWITCHES = [
  { key: "review", label: "memory.learning.review", hint: "memory.learning.reviewHint" },
  { key: "askMemory", label: "memory.learning.askMemory", hint: "memory.learning.askMemoryHint" },
  { key: "askSkills", label: "memory.learning.askSkills", hint: "memory.learning.askSkillsHint" },
] as const satisfies readonly { key: keyof LearningSettings; label: string; hint: string }[];

/** How the Bot learns on its own: Hermes's review after a turn and the two approval gates. */
export function LearningControls({ botId, name }: { botId: string; name: string }) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const { options, query } = useLearning(botId);
  const change = useMutation(
    orpc.memory.setLearning.mutationOptions({
      mutationFn: (input) => parting.memory.setLearning(input),
      onMutate: async ({ change: next }) => ({
        before: await changeCached<Learning>(queryClient, options.queryKey, (data) => ({
          ...data,
          settings: { ...data.settings, ...next },
        })),
      }),
      onError: (_error, _input, context) => {
        if (context?.before) queryClient.setQueryData(options.queryKey, context.before);
        toast.error(t("memory.learning.changeFailed"));
      },
    }),
  );
  if (!query.data) return null;
  const { settings, keptApart } = query.data;
  return (
    <ListGroup
      title={
        <span className="inline-flex items-center gap-1.5">
          <Brain aria-hidden className="size-3.5" />
          {t("memory.learning.title")}
        </span>
      }
    >
      {keptApart ? (
        <Row
          wrap
          title={t("memory.learning.keptApart")}
          subtitle={<span data-kept-apart>{t("memory.learning.keptApartHint", { name })}</span>}
        />
      ) : null}
      {SWITCHES.filter(({ key }) => !keptApart || key === "askSkills").map(
        ({ key, label, hint }) => (
          <Row
            key={key}
            wrap
            title={t(label, { name })}
            subtitle={<span id={`learning-${key}-hint`}>{t(hint, { name })}</span>}
            trailing={
              <Switch
                checked={settings[key]}
                label={t(label, { name })}
                describedBy={`learning-${key}-hint`}
                busy={change.isPending && change.variables?.change[key] !== undefined}
                onCheckedChange={(on) => change.mutate({ botId, change: { [key]: on } })}
              />
            }
          />
        ),
      )}
    </ListGroup>
  );
}
