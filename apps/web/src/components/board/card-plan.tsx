import type { Bot } from "@novogent/api/schemas/bots";
import type { CardView } from "@novogent/api/schemas/board";
import { isImageType, wallClock, dayKey } from "@novogent/core";
import {
  instantOf,
  startable,
  tomorrowMorning,
  useCardFiles,
  useCardHandling,
  useCardPriority,
  useMoveCard,
  useNewWait,
  useWhen,
  type Moment,
} from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button, IconButton } from "@novogent/ui/components/button";
import { cn } from "@novogent/ui/lib/utils";
import { Paperclip, X } from "lucide-react";
import { useId, useRef, useState } from "react";

import { Sheet } from "@/components/bot-page/sheet";
import { SentFileView } from "@/components/files/sent-file";

import { AddWait, HandlingChoice, MomentFields, PriorityChoice } from "./plan-fields";

/** How soon a task is started and when, each changed in place. */
export function Plan({ card }: { card: CardView }) {
  const { t } = useTranslation();
  const when = useWhen();
  const { priority, set } = useCardPriority(card);
  const { move, pending } = useMoveCard();
  const [editing, setEditing] = useState(false);
  const parked = card.status === "scheduled";
  return (
    <div className="space-y-2.5">
      <PriorityChoice surface="ground" value={priority} onChange={set} />
      {startable(card) ? (
        <div className="flex flex-wrap items-center gap-2 rounded-xl bg-elevated py-2 ps-3.5 pe-2">
          <div className="min-w-0 flex-1">
            <p className="text-caption text-ink-3 compact:text-footnote">
              {t("board.putOff.label")}
            </p>
            <p data-until={card.until ?? ""} className="text-footnote compact:text-subhead">
              {card.until
                ? t("board.putOff.until", { time: when.ahead(card.until) })
                : t(parked ? "board.putOff.waitsForMove" : "board.putOff.none")}
            </p>
          </div>
          {parked ? (
            <Button
              variant="quiet"
              size="sm"
              data-action="start-now"
              disabled={pending}
              onClick={() => move(card, "ready")}
            >
              {t("board.putOff.startNow")}
            </Button>
          ) : null}
          <Button
            variant="secondary"
            size="sm"
            data-action="put-off"
            disabled={pending}
            onClick={() => setEditing(true)}
          >
            {t(card.until ? "board.putOff.change" : "board.putOff.set")}
          </Button>
        </div>
      ) : null}
      {editing ? (
        <PutOffSheet
          until={card.until}
          onOpenChange={setEditing}
          onPick={(until) => {
            setEditing(false);
            move(card, "scheduled", { until });
          }}
        />
      ) : null}
    </div>
  );
}

/** What its Bot was told to do before it asks, changed in place until a run has read it. */
export function Handling({ card }: { card: CardView }) {
  const { t } = useTranslation();
  const { handling, set } = useCardHandling(card);
  if (card.status === "running")
    return (
      <p
        data-handling={card.handling}
        className="rounded-xl bg-elevated px-3.5 py-3 text-subhead text-pretty compact:text-body"
      >
        {t(`board.handling.note.${card.handling}`)}
      </p>
    );
  return <HandlingChoice surface="ground" value={handling} onChange={set} />;
}

/** Asks until when a task waits. */
export function PutOffSheet({
  until,
  onOpenChange,
  onPick,
}: {
  until: number | null;
  onOpenChange: (open: boolean) => void;
  onPick: (until: number) => void;
}) {
  const { t } = useTranslation();
  const formId = useId();
  const [value, setValue] = useState<Moment>(() => {
    if (!until || until <= Date.now()) return tomorrowMorning();
    const { h, mi } = wallClock(until);
    return { day: dayKey(until), minutes: h * 60 + mi };
  });
  const [late, setLate] = useState(false);
  return (
    <Sheet
      open
      onOpenChange={onOpenChange}
      title={t("board.putOff.title")}
      footer={
        <Button variant="primary" size="lg" type="submit" form={formId} data-action="save-put-off">
          {t("board.putOff.save")}
        </Button>
      }
    >
      <form
        id={formId}
        onSubmit={(event) => {
          event.preventDefault();
          const at = instantOf(value);
          if (at > Date.now()) onPick(at);
          else setLate(true);
        }}
      >
        <MomentFields
          value={value}
          onChange={(next) => {
            setLate(false);
            setValue(next);
          }}
        />
        <p
          role={late ? "alert" : undefined}
          className={cn("mt-2.5 ps-1 text-footnote", late ? "text-danger" : "text-ink-2")}
        >
          {t(late ? "board.putOff.past" : "board.putOff.hint")}
        </p>
      </form>
    </Sheet>
  );
}

/** Adds one more task to wait for, from the ones the board holds that are not done. */
export function AddCardWait({ card }: { card: CardView }) {
  const wait = useNewWait(card);
  if (!wait) return null;
  return (
    <AddWait
      cards={wait.cards}
      onAdd={wait.add}
      disabled={wait.pending}
      className="mt-1 text-ink-2 hover:text-ink"
    />
  );
}

/** The bytes of an answer without the file it came as, which a download would name itself after. */
const bytesOf = async (got: Pick<Blob, "arrayBuffer" | "type">) =>
  new Blob([await got.arrayBuffer()], { type: got.type });

/** The files of a task, a person's and a Bot's, opened in the app's own viewers, added and removed. */
export function CardFiles({ card, bots }: { card: CardView; bots: Bot[] }) {
  const { t } = useTranslation();
  const { open, busy, adding, read, remove, add } = useCardFiles(card);
  const picker = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const carries = (event: React.DragEvent) => open && event.dataTransfer.types.includes("Files");
  return (
    <div
      className={cn("rounded-xl", dragging && "outline-2 outline-offset-4 outline-focus-ring")}
      onDragOver={(event) => {
        if (!carries(event)) return;
        event.preventDefault();
        setDragging(true);
      }}
      onDragLeave={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setDragging(false);
      }}
      onDrop={(event) => {
        if (!carries(event)) return;
        event.preventDefault();
        setDragging(false);
        add([...event.dataTransfer.files]);
      }}
    >
      {card.files.length > 0 ? (
        <ul className="flex flex-wrap gap-x-3 gap-y-2.5">
          {card.files.map((file) => {
            const bot = bots.find((each) => each.id === file.botId);
            const by = bot?.name ?? file.by;
            return (
              <li key={file.id} data-card-file={file.name} className="min-w-0">
                <div className="relative w-fit max-w-full">
                  <SentFileView
                    file={{
                      name: file.name,
                      size: file.size,
                      picture: isImageType(file.mime),
                      key: ["card-file", card.id, file.id],
                      read: async (signal) => bytesOf(await read(file, signal)),
                    }}
                  />
                  {open ? (
                    <IconButton
                      variant="raised"
                      size="sm"
                      data-action="remove-file"
                      disabled={busy}
                      label={t("files.sent.remove", { name: file.name })}
                      onClick={() => remove(file)}
                      className="absolute -end-2 -top-2 size-7 shadow-float after:absolute after:-inset-2 [&_svg]:size-3.5"
                    >
                      <X aria-hidden strokeWidth={2} />
                    </IconButton>
                  ) : null}
                </div>
                {by ? (
                  <p className="mt-1 max-w-52 truncate text-caption text-ink-3 compact:text-footnote">
                    {t("board.files.by", { name: by })}
                  </p>
                ) : null}
              </li>
            );
          })}
        </ul>
      ) : dragging ? null : (
        <p className="text-footnote text-ink-2 compact:text-subhead">{t("board.files.none")}</p>
      )}
      {dragging ? (
        <p className="mt-2 text-footnote text-ink-2 compact:text-subhead">
          {t("board.files.drop")}
        </p>
      ) : null}
      {open ? (
        <>
          <Button
            variant="quiet"
            data-action="add-files"
            busy={adding}
            onClick={() => picker.current?.click()}
            icon={<Paperclip aria-hidden strokeWidth={1.8} />}
            className="mt-1 text-ink-2 hover:text-ink"
          >
            {t("board.files.add")}
          </Button>
          <input
            ref={picker}
            id="card-file-picker"
            type="file"
            multiple
            hidden
            onChange={(event) => {
              add([...(event.target.files ?? [])]);
              event.target.value = "";
            }}
          />
        </>
      ) : null}
    </div>
  );
}
