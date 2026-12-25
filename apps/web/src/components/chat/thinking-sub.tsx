import { THINKING_LEVELS, type Thinking } from "@novogent/api/schemas/models";
import { prettyModel } from "@novogent/core";
import { useChatThinking } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { cn } from "@novogent/ui/lib/utils";
import { Check, Sparkles } from "lucide-react";

import {
  Menu,
  MenuContent,
  MenuItem,
  MenuSeparator,
  MenuSub,
  MenuSubContent,
  MenuSubTrigger,
  MenuTrigger,
} from "@/components/shell/menu";

import { COMPOSER_CHIP, ROOM } from "./composer-parts";

interface ThinkingProps {
  botId: string;
  name: string;
  /** The open chat's thinking level, as the chat's info reports it. */
  thinking: Thinking | undefined;
  onChangeModel: () => void;
}

/** The levels with the current one marked, and the way to the Bot's model below them. */
function ThinkingItems({
  name,
  level,
  onChoose,
  onChangeModel,
}: {
  name: string;
  level: Thinking;
  onChoose: (level: Thinking) => void;
  onChangeModel: () => void;
}) {
  const { t } = useTranslation();
  return (
    <>
      {THINKING_LEVELS.map((each) => (
        <MenuItem
          key={each}
          data-thinking={each}
          aria-current={each === level || undefined}
          onClick={() => onChoose(each)}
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
      <MenuItem data-action="change-model" icon={<Sparkles aria-hidden />} onClick={onChangeModel}>
        {t("chat.tools.changeModel")}
      </MenuItem>
    </>
  );
}

/**
 * The wide composer's chip with the model that answers here and how hard it thinks; it opens the
 * levels and the way to another model. `model` is null until the chat's info names it.
 */
export function ModelChip({
  botId,
  name,
  thinking,
  model,
  onChangeModel,
}: ThinkingProps & { model: string | null }) {
  const { t } = useTranslation();
  const { level, choose } = useChatThinking(botId, name, thinking);
  const shown = model ? prettyModel(model) : null;
  return (
    <Menu>
      <MenuTrigger
        data-chip="model"
        title={shown ?? undefined}
        className={cn(COMPOSER_CHIP, "min-w-10 shrink")}
      >
        <Sparkles aria-hidden className="shrink-0 text-ink-2" />
        <span className="sr-only">{t("chat.composer.model")}: </span>
        <span className={cn("flex min-w-0 gap-1", ROOM.modelWords)}>
          {shown ? <span className="truncate">{shown}</span> : null}
          <span className="shrink-0 text-ink-2">
            {shown ? "· " : null}
            {t(`models.levels.${level}`)}
          </span>
        </span>
      </MenuTrigger>
      <MenuContent side="top" align="start" className="min-w-56">
        <ThinkingItems name={name} level={level} onChoose={choose} onChangeModel={onChangeModel} />
      </MenuContent>
    </Menu>
  );
}

/**
 * How hard the Bot thinks, a submenu that names the current level, with the way to its model below
 * the levels: in the chat's menu, and in the composer's "+" where the model chip has no room.
 */
export function ThinkingSub({ botId, name, thinking, onChangeModel }: ThinkingProps) {
  const { t } = useTranslation();
  const { level, choose } = useChatThinking(botId, name, thinking);
  return (
    <MenuSub>
      <MenuSubTrigger data-tool="thinking">
        {t("chat.tools.thinking")}
        <span className="text-ink-3"> · {t(`models.levels.${level}`)}</span>
      </MenuSubTrigger>
      <MenuSubContent className="min-w-56">
        <ThinkingItems name={name} level={level} onChoose={choose} onChangeModel={onChangeModel} />
      </MenuSubContent>
    </MenuSub>
  );
}
