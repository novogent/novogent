import type { CardStatus } from "@novogent/api/schemas/board";
import { type CardMove, cardMoves } from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui-native/components/button";
import { Field } from "@novogent/ui-native/components/field";
import type { MenuAction } from "@novogent/ui-native/components/select";
import { Sheet } from "@novogent/ui-native/components/sheet";
import { Archive, ArrowRight } from "lucide-react-native";
import { useState } from "react";
import { View } from "react-native";

/**
 * The moves Hermes takes from where a card stands, as a menu's actions, then Archive unless the
 * caller has its own. Waiting on a person asks for the reason first, so the caller decides what a
 * pick does.
 */
export function useMoveActions(): (
  status: CardStatus,
  onPick: (to: CardMove) => void,
  archive?: boolean,
) => MenuAction[] {
  const { t } = useTranslation();
  return (status, onPick, archive = true) => [
    ...cardMoves(status).map((to) => ({
      label: t(`board.columns.${to}`),
      icon: ArrowRight,
      onPress: () => onPick(to),
    })),
    ...(archive && status !== "archived"
      ? [{ label: t("board.card.archive"), icon: Archive, onPress: () => onPick("archived") }]
      : []),
  ];
}

/** Asks what a card waits for before it is marked as waiting on a person. */
export function BlockSheet({
  open,
  title,
  onClose,
  onBlock,
}: {
  open: boolean;
  title: string;
  onClose: () => void;
  onBlock: (reason: string) => void;
}) {
  const { t } = useTranslation();
  const [reason, setReason] = useState("");
  const send = () => onBlock(reason.trim());
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={title}
      footer={
        <Button testID="block-card" variant="primary" size="lg" onPress={send}>
          {t("board.card.block")}
        </Button>
      }
    >
      <View className="px-5">
        <Field
          testID="block-reason"
          label={t("board.card.blockReason")}
          hint={t("board.card.blockReasonHint")}
          value={reason}
          onChangeText={setReason}
          onSubmitEditing={send}
          maxLength={2000}
          returnKeyType="done"
          autoFocus
        />
      </View>
    </Sheet>
  );
}
