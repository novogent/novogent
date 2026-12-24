import type { LocalModel } from "@novogent/api/schemas/local-models";
import { useModelUsers } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui/components/button";

import { Sheet } from "@/components/bot-page/sheet";
import { useShell } from "@/components/shell/shell-context";

import { useFormat } from "./format";
import { useModelHome } from "./model-home";

/** The one question before a downloaded model is deleted; it names the Bots set to it. */
export function LocalModelRemove({
  model,
  open,
  busy,
  onClose,
  onRemove,
}: {
  model: LocalModel;
  open: boolean;
  busy: boolean;
  onClose: () => void;
  onRemove: () => void;
}) {
  const { t } = useTranslation();
  const format = useFormat();
  const { home } = useModelHome();
  const { roster } = useShell();
  const users = useModelUsers(
    model,
    home,
    roster.rows.map(({ bot }) => bot),
  );
  return (
    <Sheet
      open={open}
      onOpenChange={(next) => !next && !busy && onClose()}
      title={t("localModels.removeTitle", { name: model.name })}
      footer={
        <div className="flex flex-col-reverse gap-2 min-[640px]:flex-row min-[640px]:justify-end">
          <Button disabled={busy} onClick={onClose}>
            {t("localModels.cancel")}
          </Button>
          <Button
            variant="danger"
            data-action="confirm-remove-model"
            busy={busy}
            onClick={onRemove}
          >
            {t("localModels.removeConfirm")}
          </Button>
        </div>
      }
    >
      <div className="space-y-3 text-subhead text-pretty">
        {users.length > 0 ? (
          <p data-model-users>{t("localModels.removeUsed", { bots: users })}</p>
        ) : null}
        <p className="text-ink-2">
          {t("localModels.removeBody", { size: format.bytes(model.sizeBytes) })}
        </p>
      </div>
    </Sheet>
  );
}
