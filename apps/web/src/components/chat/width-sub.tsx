import { CHAT_WIDTHS } from "@novogent/api/schemas/appearance";
import { useTranslation } from "@novogent/i18n";
import { cn } from "@novogent/ui/lib/utils";
import { Check } from "lucide-react";

import { MenuItem, MenuSub, MenuSubContent, MenuSubTrigger } from "@/components/shell/menu";
import { useShell } from "@/components/shell/shell-context";

/** How wide the chat's messages run, a submenu of the chat menu; every chat takes the choice. */
export function WidthSub() {
  const { t } = useTranslation();
  const { chatWidth } = useShell();
  return (
    <MenuSub>
      <MenuSubTrigger data-item="width">{t("chat.width.title")}</MenuSubTrigger>
      <MenuSubContent>
        {CHAT_WIDTHS.map((width) => (
          <MenuItem
            key={width}
            data-width={width}
            onClick={() => chatWidth.set(width)}
            icon={
              <Check
                aria-hidden
                className={cn(width === chatWidth.width ? "text-accent" : "invisible")}
                strokeWidth={2.25}
              />
            }
          >
            {t(`chat.width.${width}`)}
          </MenuItem>
        ))}
      </MenuSubContent>
    </MenuSub>
  );
}
