import type { CardStatus } from "@novogent/api/schemas/board";
import { cardMoves, type CardMove } from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui/components/button";
import { Field, Input } from "@novogent/ui/components/field";
import { Archive, ArrowRight } from "lucide-react";
import { useId, useState } from "react";

import { Sheet } from "@/components/bot-page/sheet";
import { MenuItem, MenuSeparator } from "@/components/shell/menu";

/**
 * The moves Hermes takes from where a card stands, as menu items, then Archive unless the caller
 * has its own. Waiting on a person asks for the reason first, so the caller decides what a pick does.
 */
export function MoveItems({
  status,
  onPick,
  archive = true,
}: {
  status: CardStatus;
  onPick: (to: CardMove) => void;
  archive?: boolean;
}) {
  const { t } = useTranslation();
  return (
    <>
      {cardMoves(status).map((to) => (
        <MenuItem
          key={to}
          data-move={to}
          icon={<ArrowRight aria-hidden />}
          onClick={() => onPick(to)}
        >
          {t(`board.columns.${to}`)}
        </MenuItem>
      ))}
      {archive && status !== "archived" ? (
        <>
          <MenuSeparator />
          <MenuItem
            data-move="archived"
            icon={<Archive aria-hidden />}
            onClick={() => onPick("archived")}
          >
            {t("board.card.archive")}
          </MenuItem>
        </>
      ) : null}
    </>
  );
}

/** Asks what a card waits for before it is marked as waiting on a person. */
export function BlockSheet({
  title,
  onOpenChange,
  onBlock,
}: {
  title: string;
  onOpenChange: (open: boolean) => void;
  onBlock: (reason: string) => void;
}) {
  const { t } = useTranslation();
  const formId = useId();
  const [reason, setReason] = useState("");
  return (
    <Sheet
      open
      onOpenChange={onOpenChange}
      title={title}
      footer={
        <Button variant="primary" size="lg" type="submit" form={formId}>
          {t("board.card.block")}
        </Button>
      }
    >
      <form
        id={formId}
        onSubmit={(event) => {
          event.preventDefault();
          onBlock(reason.trim());
        }}
      >
        <Field label={t("board.card.blockReason")} hint={t("board.card.blockReasonHint")}>
          {({ id, describedBy }) => (
            <Input
              id={id}
              value={reason}
              maxLength={2000}
              aria-describedby={describedBy}
              onChange={(event) => setReason(event.target.value)}
            />
          )}
        </Field>
      </form>
    </Sheet>
  );
}
