import type { BoardCard } from "@novogent/api/schemas/board";
import { useSendBack } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui/components/button";
import { Field, Input } from "@novogent/ui/components/field";
import { RotateCcw, Send, TriangleAlert } from "lucide-react";
import { useId, useState } from "react";

import { Sheet } from "@/components/bot-page/sheet";
import { Notice } from "@/components/states";

/**
 * Sends finished work back: what is wrong with it, and before anything moves the later tasks that
 * start over with it, or that they could not be read.
 */
export function SendBackSheet({
  card,
  onOpenChange,
}: {
  card: Pick<BoardCard, "id" | "title">;
  onOpenChange: (open: boolean) => void;
}) {
  const { t } = useTranslation();
  const formId = useId();
  const [reason, setReason] = useState("");
  const { line, unread, sent, reading, pending, send } = useSendBack(card, () =>
    onOpenChange(false),
  );
  const ready = reason.trim() !== "" && !reading;
  return (
    <Sheet
      open
      onOpenChange={onOpenChange}
      title={t("board.sendBack.title", { title: card.title })}
      footer={
        <Button
          variant="primary"
          size="lg"
          type="submit"
          form={formId}
          data-action="confirm-send-back"
          disabled={!ready}
          busy={pending}
        >
          {t("board.sendBack.action")}
        </Button>
      }
    >
      <form
        id={formId}
        className="space-y-4"
        onSubmit={(event) => {
          event.preventDefault();
          if (ready && !pending) send(reason.trim());
        }}
      >
        <Field label={t("board.sendBack.reason")} hint={t("board.sendBack.reasonHint")}>
          {({ id, describedBy }) => (
            <Input
              id={id}
              name="reason"
              value={reason}
              maxLength={2000}
              autoComplete="off"
              aria-describedby={describedBy}
              onChange={(event) => setReason(event.target.value)}
            />
          )}
        </Field>
        <div
          id="send-back-later"
          aria-live="polite"
          data-state={reading ? "reading" : "read"}
          className="space-y-2"
        >
          {line ? (
            <Notice
              tone={unread ? "warning" : "info"}
              icon={unread ? <TriangleAlert strokeWidth={2} /> : <RotateCcw strokeWidth={2} />}
            >
              {line}
            </Notice>
          ) : null}
          {sent ? <Notice icon={<Send strokeWidth={2} />}>{sent}</Notice> : null}
        </div>
      </form>
    </Sheet>
  );
}
