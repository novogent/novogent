import type { Bot } from "@novogent/api/schemas/bots";
import type { CardFile, CardView } from "@novogent/api/schemas/board";
import { isImageType, wallClock, dayKey } from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { Button, IconButton } from "@novogent/ui/components/button";
import { cn } from "@novogent/ui/lib/utils";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Paperclip, X } from "lucide-react";
import { useId, useRef, useState } from "react";
import { toast } from "sonner";

import { Sheet } from "@/components/bot-page/sheet";
import { SentFileView } from "@/components/files/sent-file";
import { client, orpc } from "@/utils/orpc";

import { errorCode, useCardChange, useMoveCard } from "./moves";
import { useWhen } from "./parts";
import {
  AddWait,
  instantOf,
  MomentFields,
  PriorityChoice,
  tomorrowMorning,
  useTakeFiles,
  waitableCards,
  type Moment,
} from "./plan-fields";

/** Whether the task can still be planned: a finished or archived one starts no more. */
export const plannable = (card: CardView) =>
  !card.transferTo && card.status !== "done" && card.status !== "archived";

/** How soon a task is started and when, each changed in place. */
export function Plan({ card }: { card: CardView }) {
  const { t } = useTranslation();
  const when = useWhen();
  const change = useCardChange(card.id);
  const { move, pending } = useMoveCard();
  const [editing, setEditing] = useState(false);
  const edit = useMutation(
    orpc.board.edit.mutationOptions({ onSuccess: change.settle, onError: change.failed }),
  );
  const parked = card.status === "scheduled";
  // A task a Bot works on or that waits for a person has started; there is nothing left to put off.
  const starts = ["triage", "todo", "ready", "scheduled"].includes(card.status);
  const shown = edit.isPending ? (edit.variables.priority ?? card.priority) : card.priority;
  return (
    <div className="space-y-2.5">
      <PriorityChoice
        surface="ground"
        value={shown}
        onChange={(priority) => edit.mutate({ id: card.id, priority })}
      />
      {starts ? (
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

function PutOffSheet({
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

/** Changes which tasks this one waits for, with the way back in the toast. */
export function useWaits(card: CardView) {
  const { t } = useTranslation();
  const change = useCardChange(card.id);
  const failed = (error: unknown) => {
    const code = errorCode(error);
    if (code === "LINK_CYCLE") toast.error(t("board.waits.cycle"));
    else if (code === "LINK_RUNNING") toast.error(t("board.waits.running"));
    else if (code === "LINK_ELSEWHERE") toast.error(t("board.waits.elsewhere"));
    else change.failed(error);
  };
  const link = useMutation(
    orpc.board.link.mutationOptions({ onSuccess: change.settle, onError: failed }),
  );
  const unlink = useMutation(
    orpc.board.unlink.mutationOptions({ onSuccess: change.settle, onError: failed }),
  );
  const undo = (onClick: () => void) => ({ action: { label: t("board.card.undo"), onClick } });
  return {
    editable: plannable(card),
    pending: link.isPending || unlink.isPending,
    add: ({ id, title }: { id: string; title: string }) => {
      const input = { id: card.id, waitsOn: id };
      link.mutate(input, {
        onSuccess: () =>
          toast.success(
            t("board.waits.added", { title }),
            undo(() => unlink.mutate(input)),
          ),
      });
    },
    remove: ({ id, title }: { id: string; title: string }) => {
      const input = { id: card.id, waitsOn: id };
      unlink.mutate(input, {
        onSuccess: () =>
          toast.success(
            t("board.waits.removed", { title }),
            undo(() => link.mutate(input)),
          ),
      });
    },
  };
}

/** Adds one more task to wait for, from the ones the board holds that are not done. */
export function AddCardWait({ card }: { card: CardView }) {
  const waits = useWaits(card);
  const board = useQuery({ ...orpc.board.list.queryOptions(), meta: { ownErrorState: true } });
  if (!waits.editable || card.status === "running") return null;
  const except = new Set([card.id, ...card.links.map((link) => link.id)]);
  return (
    <AddWait
      cards={waitableCards(board.data, except)}
      onAdd={waits.add}
      disabled={waits.pending}
      className="mt-1 text-ink-2 hover:text-ink"
    />
  );
}

const readFile = async (id: string, file: CardFile, signal?: AbortSignal) => {
  const got = await client.board.file({ id, fileId: file.id }, { signal });
  return new Blob([await got.arrayBuffer()], { type: got.type });
};

/** The files of a task, a person's and a Bot's, opened in the app's own viewers, added and removed. */
export function CardFiles({ card, bots }: { card: CardView; bots: Bot[] }) {
  const { t } = useTranslation();
  const change = useCardChange(card.id);
  const takeFiles = useTakeFiles();
  const picker = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const attach = useMutation({
    mutationFn: async (files: File[]) => {
      // One at a time: Hermes takes one change of a task after another.
      for (const file of files)
        try {
          change.settle(await client.board.attach({ id: card.id, file }));
        } catch {
          toast.error(t("board.files.failed", { name: file.name }));
        }
    },
  });
  const remove = useMutation({
    mutationFn: async (file: CardFile) => {
      // Read first, because Hermes deletes it and only its bytes can bring it back.
      const kept = new File([await readFile(card.id, file)], file.name, { type: file.mime });
      change.settle(await client.board.detach({ id: card.id, fileId: file.id }));
      return kept;
    },
    onSuccess: (kept, file) =>
      toast.success(t("board.files.removed", { name: file.name }), {
        action: { label: t("board.card.undo"), onClick: () => attach.mutate([kept]) },
      }),
    onError: (_error, file) => toast.error(t("board.files.removeFailed", { name: file.name })),
  });
  const open = !card.transferTo && card.status !== "archived";
  const busy = attach.isPending || remove.isPending;
  const add = (files: File[]) => {
    const taken = takeFiles(files);
    if (taken.length && open && !busy) attach.mutate(taken);
  };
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
                      read: (signal) => readFile(card.id, file, signal),
                    }}
                  />
                  {open ? (
                    <IconButton
                      variant="raised"
                      size="sm"
                      data-action="remove-file"
                      disabled={busy}
                      label={t("files.sent.remove", { name: file.name })}
                      onClick={() => remove.mutate(file)}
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
            busy={attach.isPending}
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
