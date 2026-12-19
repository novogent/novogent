import { botButtonName } from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui/components/button";

/**
 * The new Bot screen's one action, named after the Bot. Once pressed, the screen gives way to the
 * steps of making it (`MakingBot`).
 */
export function CreateButton({
  form,
  name,
  disabled,
}: {
  form: string;
  name: string;
  disabled: boolean;
}) {
  const { t } = useTranslation();
  const short = botButtonName(name);
  return (
    <Button type="submit" form={form} variant="primary" size="lg" disabled={disabled}>
      {short ? t("botEditor.create", { name: short }) : t("botEditor.createBot")}
    </Button>
  );
}
