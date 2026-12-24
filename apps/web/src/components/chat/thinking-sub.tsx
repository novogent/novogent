import { THINKING_LEVELS, type Thinking } from "@novogent/api/schemas/models";
import { useChatThinking } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { cn } from "@novogent/ui/lib/utils";
import { Check, Sparkles } from "lucide-react";

import {
  MenuItem,
  MenuSeparator,
  MenuSub,
  MenuSubContent,
  MenuSubTrigger,
} from "@/components/shell/menu";

/**
 * How hard the Bot thinks, a submenu of the chat menu that names the current level, with the way
 * to its model below the levels.
 */
export function ThinkingSub({
  botId,
  name,
  thinking,
  onChangeModel,
}: {
  botId: string;
  name: string;
  /** The open chat's thinking level, as the chat's info reports it. */
  thinking: Thinking | undefined;
  onChangeModel: () => void;
}) {
  const { t } = useTranslation();
  const { level, choose } = useChatThinking(botId, name, thinking);
  return (
    <MenuSub>
      <MenuSubTrigger data-tool="thinking">
        {t("chat.tools.thinking")}
        <span className="text-ink-3"> · {t(`models.levels.${level}`)}</span>
      </MenuSubTrigger>
      <MenuSubContent className="min-w-56">
        {THINKING_LEVELS.map((each) => (
          <MenuItem
            key={each}
            data-thinking={each}
            onClick={() => choose(each)}
            icon={
              <Check
                aria-hidden
                className={cn(each === level ? "text-accent" : "invisible")}
                strokeWidth={2.25}
              />
            }
          >
            <span className="flex flex-col">
              <span>{t(`models.levels.${each}`)}</span>
              <span className="text-caption text-ink-2">{t(`models.hints.${each}`, { name })}</span>
            </span>
          </MenuItem>
        ))}
        <MenuSeparator />
        <MenuItem
          data-action="change-model"
          icon={<Sparkles aria-hidden />}
          onClick={onChangeModel}
        >
          {t("chat.tools.changeModel")}
        </MenuItem>
      </MenuSubContent>
    </MenuSub>
  );
}
