import type { SharedFact } from "@novogent/api/schemas/memory-shares";
import {
  useChooseShare,
  useDayName,
  useSeeShares,
  useTeamOfShare,
  useUndoShare,
} from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui/components/button";
import { BookOpen, Scale } from "lucide-react";
import { useId, useRef, useState } from "react";

import { FactEditor } from "@/components/memory/learned-facts";
import { useFinePointer } from "@/components/memory/use-fine-pointer";
import { useRosterWords } from "@/components/roster/words";
import { Notice } from "@/components/states";
import { useBotNames } from "@/lib/use-bot-names";

/**
 * What people let their colleagues know since an owner last looked, as one list with an undo and a
 * change for each, and each sentence that contradicts a shared fact with the choice between them.
 */
export function SharedLessons({
  waiting,
  fresh,
}: {
  waiting: readonly SharedFact[];
  fresh: readonly SharedFact[];
}) {
  return (
    <>
      {waiting.map((share) => (
        <ContradictionCard key={share.id} share={share} />
      ))}
      {fresh.length > 0 ? <FreshShares shares={fresh} /> : null}
    </>
  );
}

/** Who said it, which memory it went to, when, whether its words changed since, and its last day. */
function useShareLine() {
  const { t } = useTranslation();
  const words = useRosterWords();
  const teamOf = useTeamOfShare(useBotNames());
  const dayName = useDayName();
  return ({ author, memory, at, changed, until }: SharedFact) => {
    const team = teamOf(memory);
    const place = team ? t("memory.company.team", { name: team }) : t("memory.company.title");
    return [
      author,
      place,
      words.time(at, Date.now()),
      ...(changed ? [t("memory.shares.recentChanged")] : []),
      ...(until ? [t("memory.learned.until", { day: dayName(until) })] : []),
    ].join(" · ");
  };
}

function FreshShares({ shares }: { shares: readonly SharedFact[] }) {
  const { t } = useTranslation();
  const title = useId();
  const { busy, see } = useSeeShares(shares);
  return (
    <Notice
      icon={<BookOpen />}
      id="for-you-shares"
      data-shares={shares.length}
      role="group"
      aria-labelledby={title}
    >
      <h2 id={title} className="font-medium">
        {t("memory.shares.title")}
      </h2>
      <p className="mt-0.5 text-pretty text-ink-2">{t("memory.shares.note")}</p>
      <ul className="mt-2 flex flex-col gap-3">
        {shares.map((share) => (
          <FreshShare key={share.id} share={share} />
        ))}
      </ul>
      <div className="mt-3">
        <Button size="sm" variant="primary" data-action="see-shares" busy={busy} onClick={see}>
          {t("memory.shares.seen")}
        </Button>
      </div>
    </Notice>
  );
}

function FreshShare({ share }: { share: SharedFact }) {
  const { t } = useTranslation();
  const finePointer = useFinePointer();
  const line = useShareLine();
  const { busy, undo } = useUndoShare(share);
  const [editing, setEditing] = useState(false);
  const changeRef = useRef<HTMLButtonElement>(null);
  const { fact, text, until } = share;
  if (editing && fact)
    return (
      <li className="card ring-2 ring-focus-ring ring-inset">
        <FactEditor
          memory={share.memory}
          fact={{
            id: fact,
            text,
            until,
            createdAt: new Date(share.at).toISOString(),
            about: null,
            guessed: false,
            asks: false,
          }}
          finePointer={finePointer}
          onDone={() => {
            setEditing(false);
            requestAnimationFrame(() => changeRef.current?.focus());
          }}
        />
      </li>
    );
  return (
    <li data-share-id={share.id}>
      <p className="text-pretty break-words">{text}</p>
      <p className="mt-0.5 text-footnote text-ink-2">{line(share)}</p>
      <div className="mt-1.5 flex flex-wrap gap-2">
        {undo ? (
          <Button size="sm" data-action="undo-share" busy={busy} onClick={() => void undo()}>
            {t("memory.undo")}
            <span className="sr-only"> {text}</span>
          </Button>
        ) : null}
        <Button
          ref={changeRef}
          size="sm"
          data-action="change-share"
          disabled={busy}
          onClick={() => setEditing(true)}
        >
          {t("memory.shares.change")}
          <span className="sr-only"> {text}</span>
        </Button>
      </div>
    </li>
  );
}

function ContradictionCard({ share }: { share: SharedFact }) {
  const { t } = useTranslation();
  const title = useId();
  const line = useShareLine();
  const { sending, choose } = useChooseShare(share);
  return (
    <Notice icon={<Scale />} data-contradiction={share.id} role="group" aria-labelledby={title}>
      <h2 id={title} className="font-medium">
        {t("memory.shares.contradiction")}
      </h2>
      <p className="mt-0.5 text-pretty text-ink-2">{t("memory.shares.holds")}</p>
      <dl className="mt-2 flex flex-col gap-2">
        <div>
          <dt className="text-footnote text-ink-2">{t("memory.shares.old")}</dt>
          <dd className="text-pretty break-words">
            {share.replaces ?? t("memory.shares.oldGone")}
          </dd>
        </div>
        <div>
          <dt className="text-footnote text-ink-2">{line(share)}</dt>
          <dd className="text-pretty break-words">{share.text}</dd>
        </div>
      </dl>
      <div className="mt-2.5 flex flex-wrap gap-2">
        {(["new", "old", "both"] as const).map((choice) => (
          <Button
            key={choice}
            size="sm"
            variant={choice === "new" ? "primary" : undefined}
            data-action={`choose-${choice}`}
            busy={sending === choice}
            disabled={sending !== null}
            onClick={() => choose(choice)}
          >
            {t(`memory.shares.choose.${choice}`)}
          </Button>
        ))}
      </div>
    </Notice>
  );
}
