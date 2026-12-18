import type { Bot } from "@novogent/api/schemas/bots";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui/components/button";
import { Field, Input, Textarea } from "@novogent/ui/components/field";
import { Select } from "@novogent/ui/components/select";
import { Switch } from "@novogent/ui/components/switch";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { useId, useState, type FormEvent } from "react";
import { toast } from "sonner";

import { useBotOptions } from "@/components/bot-options";
import { Sheet } from "@/components/bot-page/sheet";
import { useWide } from "@/components/shell/browser";
import { orpc } from "@/utils/orpc";

/**
 * A new task: what it is, what to do, which Bot does it and whether the Bot keeps going until it is
 * done. A task for a Bot starts as soon as Hermes's dispatcher hands it over; the new task opens,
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
  const [missing, setMissing] = useState(false);
  const create = useMutation(
    orpc.board.create.mutationOptions({
      onSuccess: (card) => {
        void queryClient.invalidateQueries({ queryKey: orpc.board.key() });
        toast.success(t("board.newCard.added"));
        onOpenChange(false);
        void (wide
          ? navigate({ to: "/board", search: (prev) => ({ ...prev, card: card.id }) })
          : navigate({ to: "/board/$cardId", params: { cardId: card.id } }));
      },
      onError: () => toast.error(t("board.newCard.failed")),
    }),
  );

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!title.trim()) {
      setMissing(true);
      return;
    }
    create.mutate({ title: title.trim(), body: body.trim(), botId: botId || null, goalMode });
  };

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
      <form id={formId} onSubmit={submit} className="space-y-5" noValidate>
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
