import type { PendingWrite } from "@novogent/api/schemas/memory";
import { useLearning, useLearningSwitches, usePendingWrite } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui/components/button";
import { Switch } from "@novogent/ui/components/switch";
import { Brain } from "lucide-react";

import { ListGroup, Row } from "@/components/settings/list";
import { parting } from "@/utils/orpc";

function WriteCard({ botId, name, write }: { botId: string; name: string; write: PendingWrite }) {
  const { t } = useTranslation();
  const { source, when, busy, saving, reply } = usePendingWrite(botId, name, write);
  return (
    <li data-pending-write={write.id} className="px-4 py-3 not-first:separator-t">
      <p className="text-footnote text-ink-2">
        {source}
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
          busy={saving}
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
  const pending = useLearning(botId).data?.pending ?? [];
  if (pending.length === 0) return null;
  return (
    <ListGroup title={t("memory.learning.waiting", { count: pending.length, name })}>
      {pending.map((write) => (
        <WriteCard key={`${write.kind}-${write.id}`} botId={botId} name={name} write={write} />
      ))}
    </ListGroup>
  );
}

/** How the Bot learns on its own: Hermes's review after a turn and the two approval gates. */
export function LearningControls({ botId, name }: { botId: string; name: string }) {
  const { t } = useTranslation();
  const learning = useLearningSwitches(botId, name, parting.memory.setLearning);
  if (!learning) return null;
  return (
    <ListGroup
      title={
        <span className="inline-flex items-center gap-1.5">
          <Brain aria-hidden className="size-3.5" />
          {t("memory.learning.title")}
        </span>
      }
    >
      {learning.keptApart ? (
        <Row
          wrap
          title={t("memory.learning.keptApart")}
          subtitle={<span data-kept-apart>{t("memory.learning.keptApartHint", { name })}</span>}
        />
      ) : null}
      {learning.switches.map(({ key, label, hint, on, busy, turn }) => (
        <Row
          key={key}
          wrap
          title={label}
          subtitle={<span id={`learning-${key}-hint`}>{hint}</span>}
          trailing={
            <Switch
              checked={on}
              label={label}
              describedBy={`learning-${key}-hint`}
              busy={busy}
              onCheckedChange={turn}
            />
          }
        />
      ))}
    </ListGroup>
  );
}
