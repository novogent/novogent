import { readableAnswer, type KeptAnswer } from "@novogent/core";
import { useKeptAnswer, useSettledWaits } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button, IconButton } from "@novogent/ui/components/button";
import { X } from "lucide-react";

import { useCopy } from "@/components/chat/use-copy";
import { useShell } from "@/components/shell/shell-context";

/** The answers begun to something that no longer waits, above the list of what still does. */
export function SettledWaits() {
  return <KeptAnswers answers={useSettledWaits(useShell().roster)} />;
}

/**
 * What a person was writing when its question closed: the words stay with what they were about, to
 * copy, to send to the Bot's chat or to let go. They never move to another question.
 */
export function KeptAnswers({ answers }: { answers: readonly KeptAnswer[] }) {
  const { t } = useTranslation();
  if (answers.length === 0) return null;
  return (
    <ul aria-label={t("asks.settled.region")} className="flex flex-col gap-2">
      {answers.map((answer) => (
        <Kept key={answer.key} answer={answer} />
      ))}
    </ul>
  );
}

function Kept({ answer }: { answer: KeptAnswer }) {
  const { t } = useTranslation();
  const { roster } = useShell();
  const row = roster.rows.find(({ id }) => id === answer.botId);
  const name = row?.bot.name ?? "";
  const act = useKeptAnswer(answer, name);
  const { copied, copy } = useCopy();
  return (
    <li data-kept-answer={answer.key} className="card animate-rise p-4">
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1">
          <p role="status" className="text-subhead font-medium text-pretty compact:text-body">
            {t("asks.settled.title")}
          </p>
          <p className="mt-0.5 text-footnote break-words text-ink-2">{answer.title}</p>
        </div>
        <IconButton
          label={t("asks.settled.letGo")}
          data-action="let-go"
          onClick={act.letGo}
          className="-me-2 -mt-2"
        >
          <X aria-hidden strokeWidth={1.8} />
        </IconButton>
      </div>
      <p className="mt-2.5 max-h-48 overflow-y-auto rounded-xl bg-fill-1 px-3.5 py-2.5 text-subhead break-words whitespace-pre-wrap select-text">
        {readableAnswer(answer.text)}
      </p>
      <div className="mt-3 flex flex-wrap justify-end gap-2">
        <Button data-action="copy-answer" onClick={() => void copy(readableAnswer(answer.text))}>
          {copied ? t("asks.settled.copied") : t("asks.settled.copy")}
        </Button>
        {row?.can.message ? (
          <Button variant="primary" data-action="send-answer" busy={act.busy} onClick={act.send}>
            {t("asks.settled.send", { name })}
          </Button>
        ) : null}
      </div>
    </li>
  );
}
