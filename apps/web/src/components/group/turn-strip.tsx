import type { GroupHold } from "@novogent/api/schemas/groups";
import type { MemberTurn } from "@novogent/core";
import type { MemberView } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { cn } from "@novogent/ui/lib/utils";
import { ChevronDown, CornerDownRight, SkipForward, Square, Undo2, VolumeX } from "lucide-react";

import { BotFace } from "@/components/bot-face";
import { Menu, MenuContent, MenuItem, MenuTrigger } from "@/components/shell/menu";

/**
 * The Bots of the running round over the message box, the working ones first, each with what a
 * person can do about its turn alone while the others go on.
 */
export function TurnStrip({
  turns,
  members,
  onHold,
  onRelease,
  onTell,
}: {
  turns: readonly MemberTurn[];
  members: readonly MemberView[];
  onHold: (botId: string, hold: GroupHold) => void;
  onRelease: (botId: string, hold: "skip" | "quiet") => void;
  /** Turns the message box to this Bot's running turn. */
  onTell: (botId: string) => void;
}) {
  const { t } = useTranslation();
  const shown = turns.flatMap((turn) => {
    const member = members.find((each) => each.id === turn.botId);
    return member ? [{ ...turn, member }] : [];
  });
  if (shown.length === 0) return null;
  return (
    <ul
      aria-label={t("groups.turns.legend")}
      data-group-turns
      className="-mx-1 flex gap-1.5 overflow-x-auto px-1 py-0.5"
    >
      {shown.map(({ botId, state, member }) => {
        const { name } = member;
        const words = t(`groups.turns.state.${state}`);
        const working = state === "working";
        return (
          <li key={botId} className="flex-none">
            <Menu>
              <MenuTrigger
                data-turn={botId}
                data-turn-state={state}
                aria-label={t("groups.turns.menu", { name, state: words })}
                className="pressable flex min-h-8 items-center gap-2 rounded-full bg-elevated ps-1.5 pe-2.5 text-caption hover:bg-fill-1 pointer-coarse:min-h-11"
              >
                <BotFace
                  botId={botId}
                  hue={member.hue}
                  size={20}
                  state={working ? "working" : "idle"}
                />
                <span className="font-medium text-ink">{name}</span>
                <span className={cn(working ? "text-shimmer" : "text-ink-2")}>{words}</span>
                <ChevronDown aria-hidden className="size-3.5 text-ink-2" />
              </MenuTrigger>
              <MenuContent side="top" align="start" sideOffset={8} className="min-w-60">
                {member.elsewhere ? (
                  <p className="max-w-64 px-3 py-2 text-footnote text-ink-2">
                    {t("groups.turns.elsewhere", { name })}
                  </p>
                ) : (
                  <>
                    {working ? (
                      <>
                        <MenuItem id="group-turn-tell" onClick={() => onTell(botId)}>
                          <CornerDownRight aria-hidden />
                          {t("groups.turns.tell", { name })}
                        </MenuItem>
                        <MenuItem id="group-turn-stop" onClick={() => onHold(botId, "stop")}>
                          <Square aria-hidden />
                          {t("groups.turns.stop", { name })}
                        </MenuItem>
                      </>
                    ) : null}
                    {state === "waiting" ? (
                      <MenuItem id="group-turn-skip" onClick={() => onHold(botId, "skip")}>
                        <SkipForward aria-hidden />
                        {t("groups.turns.skip", { name })}
                      </MenuItem>
                    ) : null}
                    {state === "skipping" ? (
                      <MenuItem id="group-turn-back" onClick={() => onRelease(botId, "skip")}>
                        <Undo2 aria-hidden />
                        {t("groups.turns.unskip", { name })}
                      </MenuItem>
                    ) : null}
                    <MenuItem id="group-turn-quiet" onClick={() => onHold(botId, "quiet")}>
                      <VolumeX aria-hidden />
                      {t("groups.turns.quiet", { name })}
                    </MenuItem>
                  </>
                )}
              </MenuContent>
            </Menu>
          </li>
        );
      })}
    </ul>
  );
}
