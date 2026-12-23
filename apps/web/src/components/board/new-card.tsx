import type { Bot } from "@novogent/api/schemas/bots";
import type { CardPriority } from "@novogent/api/schemas/board";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui/components/button";
import { Field, Input, Textarea } from "@novogent/ui/components/field";
import { Select } from "@novogent/ui/components/select";
import { Switch } from "@novogent/ui/components/switch";
import { cn } from "@novogent/ui/lib/utils";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { Paperclip, X } from "lucide-react";
import { useId, useRef, useState, type FormEvent } from "react";
import { toast } from "sonner";

import { useBotOptions } from "@/components/bot-options";
import { Sheet } from "@/components/bot-page/sheet";
import { PickedFiles, usePickedFiles } from "@/components/files/picked-files";
import { useWide } from "@/components/shell/browser";
import { client, orpc } from "@/utils/orpc";

import { errorCode } from "./moves";
import {
  AddWait,
  instantOf,
  MomentFields,
  PriorityChoice,
  tomorrowMorning,
  useTakeFiles,
  waitableCards,
  type Moment,
  type Waitable,
} from "./plan-fields";

/**
 * A new task: what it is, what to do, its files, which Bot does it, how soon, after which tasks and
 * whether the Bot keeps going until it is done. A task for a Bot starts as soon as Hermes's
 * dispatcher hands it over; one with files waits until they are all there. The new task opens,
 * beside the board in the wide frame and as its own page on a phone.
 */
export function NewCardSheet({
  open,
  onOpenChange,
  bots,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  bots: Bot[];
}) {
  const { t } = useTranslation();
  const formId = useId();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const wide = useWide();
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [botId, setBotId] = useState<string>(bots[0]?.id ?? "");
  const botOptions = useBotOptions(bots);
  const [goalMode, setGoalMode] = useState(false);
  const [priority, setPriority] = useState<CardPriority>("normal");
  const [moment, setMoment] = useState<Moment | null>(null);
  const [waits, setWaits] = useState<Waitable[]>([]);
  const [missing, setMissing] = useState(false);
  const [late, setLate] = useState(false);
  const [dragging, setDragging] = useState(false);
  const picker = useRef<HTMLInputElement>(null);
  const picked = usePickedFiles();
  const takeFiles = useTakeFiles();
  const board = useQuery({ ...orpc.board.list.queryOptions(), meta: { ownErrorState: true } });
  const create = useMutation({
    mutationFn: async (until: number | undefined) => {
      const files = picked.files.map(({ file }) => file);
      const card = await client.board.create({
        title: title.trim(),
        body: body.trim(),
        botId: botId || null,
        goalMode,
        ...(priority === "normal" ? {} : { priority }),
        ...(until ? { until } : {}),
        ...(waits.length ? { waitsOn: waits.map(({ id }) => id) } : {}),
        ...(files.length ? { filesFollow: true } : {}),
      });
      const failed: string[] = [];
      for (const file of files)
        await client.board.attach({ id: card.id, file }).catch(() => failed.push(file.name));
      // A task put off comes back by itself; any other waited only for its files.
      if (files.length && !failed.length && !until)
        await client.board.move({ id: card.id, to: "ready" }).catch(() => undefined);
      return { card, failed };
    },
    onSuccess: ({ card, failed }) => {
      void queryClient.invalidateQueries({ queryKey: orpc.board.key() });
      for (const name of failed) toast.error(t("board.files.addedPart", { name }));
      if (!failed.length) toast.success(t("board.newCard.added"));
      onOpenChange(false);
      void (wide
        ? navigate({ to: "/board", search: (prev) => ({ ...prev, card: card.id }) })
        : navigate({ to: "/board/$cardId", params: { cardId: card.id } }));
    },
    onError: (error) =>
      toast.error(
        errorCode(error) === "LINK_ELSEWHERE"
          ? t("board.waits.elsewhere")
          : t("board.newCard.failed"),
      ),
  });

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (create.isPending) return;
    const until = moment ? instantOf(moment) : undefined;
    const past = until !== undefined && !(until > Date.now());
    setMissing(!title.trim());
    setLate(past);
    if (title.trim() && !past) create.mutate(until);
  };
  const add = (files: File[]) => {
    const taken = takeFiles(files, picked.files.length);
    if (taken.length && !create.isPending) picked.add(taken);
  };
  const except = new Set(waits.map(({ id }) => id));

  return (
    <Sheet
      open={open}
      onOpenChange={onOpenChange}
      title={t("board.newCard.title")}
      footer={
        <Button variant="primary" size="lg" type="submit" form={formId} busy={create.isPending}>
          {t("board.newCard.create")}
        </Button>
      }
    >
      <form
        id={formId}
        onSubmit={submit}
        className={cn("space-y-5 rounded-xl", dragging && "outline-2 outline-focus-ring")}
        noValidate
        onDragOver={(event) => {
          if (!event.dataTransfer.types.includes("Files")) return;
          event.preventDefault();
          setDragging(true);
        }}
        onDragLeave={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setDragging(false);
        }}
        onDrop={(event) => {
          if (!event.dataTransfer.types.includes("Files")) return;
          event.preventDefault();
          setDragging(false);
          add([...event.dataTransfer.files]);
        }}
      >
        <Field
          label={t("board.newCard.name")}
          error={missing && !title.trim() ? t("board.newCard.nameRequired") : null}
        >
          {({ id, describedBy, invalid }) => (
            <Input
              id={id}
              name="title"
              value={title}
              maxLength={200}
              autoComplete="off"
              placeholder={t("board.newCard.namePlaceholder")}
              aria-describedby={describedBy}
              aria-invalid={invalid || undefined}
              onChange={(event) => setTitle(event.target.value)}
            />
          )}
        </Field>
        <div>
          <Field label={t("board.newCard.details")} hint={t("board.newCard.detailsHint")}>
            {({ id, describedBy }) => (
              <Textarea
                id={id}
                name="body"
                value={body}
                maxLength={10_000}
                rows={4}
                aria-describedby={describedBy}
                onChange={(event) => setBody(event.target.value)}
              />
            )}
          </Field>
          <PickedFiles files={picked.files} onRemove={picked.remove} />
          <Button
            variant="quiet"
            data-action="add-files"
            disabled={create.isPending}
            onClick={() => picker.current?.click()}
            icon={<Paperclip aria-hidden strokeWidth={1.8} />}
            className="mt-1.5"
          >
            {t(dragging ? "board.files.drop" : "board.files.add")}
          </Button>
          <input
            ref={picker}
            id="new-card-files"
            type="file"
            multiple
            hidden
            onChange={(event) => {
              add([...(event.target.files ?? [])]);
              event.target.value = "";
            }}
          />
        </div>
        <Field label={t("board.newCard.bot")}>
          {({ id, describedBy }) => (
            <Select
              id={id}
              name="bot"
              value={botId}
              aria-describedby={describedBy}
              options={[...botOptions, { value: "", label: t("board.newCard.nobody") }]}
              onValueChange={setBotId}
            />
          )}
        </Field>
        <div className="space-y-1.5">
          <p aria-hidden className="text-subhead font-medium">
            {t("board.priority.label")}
          </p>
          <PriorityChoice value={priority} onChange={setPriority} />
        </div>
        <div className="space-y-1.5">
          <p className="text-subhead font-medium">{t("board.card.waitsOn")}</p>
          {waits.length > 0 ? (
            <ul className="rounded-xl bg-fill-1 p-1">
              {waits.map((card) => (
                <li key={card.id} className="flex min-h-11 items-center gap-2 ps-2.5">
                  <span className="min-w-0 flex-1 truncate text-footnote compact:text-subhead">
                    {card.title}
                  </span>
                  <button
                    type="button"
                    aria-label={t("board.waits.remove", { title: card.title })}
                    title={t("board.waits.remove", { title: card.title })}
                    onClick={() => setWaits((all) => all.filter(({ id }) => id !== card.id))}
                    className="grid size-11 flex-none place-items-center rounded-full text-ink-2 hover:text-ink focus-visible:outline-2 focus-visible:outline-focus-ring"
                  >
                    <X aria-hidden className="size-4" strokeWidth={1.8} />
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-footnote text-ink-2">{t("board.waits.none")}</p>
          )}
          <AddWait
            cards={waitableCards(board.data, except)}
            onAdd={(card) => setWaits((all) => [...all, card])}
            className="text-ink-2 hover:bg-fill-1 hover:text-ink"
          />
        </div>
        <div className="card px-4 py-2">
          <div className="flex items-center justify-between gap-4">
            <div className="min-w-0">
              <p className="text-subhead font-medium">{t("board.putOff.title")}</p>
              <p
                role={late ? "alert" : undefined}
                className={cn(
                  "mt-0.5 text-footnote text-pretty",
                  late ? "text-danger" : "text-ink-2",
                )}
              >
                {t(late ? "board.putOff.past" : "board.putOff.hint")}
              </p>
            </div>
            <Switch
              checked={moment !== null}
              onCheckedChange={(on) => {
                setLate(false);
                setMoment(on ? tomorrowMorning() : null);
              }}
              label={t("board.putOff.title")}
            />
          </div>
          {moment ? (
            <div className="pt-2.5 pb-1.5">
              <MomentFields
                value={moment}
                onChange={(next) => {
                  setLate(false);
                  setMoment(next);
                }}
              />
            </div>
          ) : null}
        </div>
        <div className="flex items-center justify-between gap-4 card px-4 py-2">
          <div className="min-w-0">
            <p className="text-subhead font-medium">{t("board.newCard.goal")}</p>
            <p className="mt-0.5 text-footnote text-pretty text-ink-2">
              {t("board.newCard.goalHint")}
            </p>
          </div>
          <Switch
            checked={goalMode}
            onCheckedChange={setGoalMode}
            label={t("board.newCard.goal")}
          />
        </div>
      </form>
    </Sheet>
  );
}
