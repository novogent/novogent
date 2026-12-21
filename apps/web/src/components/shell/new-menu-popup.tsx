import { useTranslation } from "@novogent/i18n";
import { useNavigate } from "@tanstack/react-router";
import { FolderPlus, UserRoundPlus, UsersRound } from "lucide-react";

import { useSectionActions } from "@/components/roster/use-section-actions";

import type { DeferredPopupProps } from "@/components/deferred-popup";
import { Menu, MenuContent, MenuItem, MenuSeparator, MenuTrigger } from "./menu";
import { useShell } from "./shell-context";

/** The "+" menu itself, loaded on its first use (see `NewMenu`). */
export function NewMenuPopup({
  canGroup,
  trigger,
  open,
  onOpenChange,
}: DeferredPopupProps & { canGroup: boolean }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { roster } = useShell();
  const sections = useSectionActions();
  return (
    <Menu open={open} onOpenChange={onOpenChange}>
      <MenuTrigger {...trigger} />
      <MenuContent align="end">
        {roster.canMake ? (
          <MenuItem
            data-action="new-bot"
            icon={<UserRoundPlus aria-hidden />}
            onClick={() => void navigate({ to: "/bots/new" })}
          >
            {t("shell.newBot")}
          </MenuItem>
        ) : null}
        {canGroup ? (
          <MenuItem
            data-action="new-group"
            icon={<UsersRound aria-hidden />}
            onClick={() => void navigate({ to: "/groups/new" })}
          >
            {t("groups.newGroup")}
          </MenuItem>
        ) : null}
        {roster.canSort ? (
          <>
            <MenuSeparator />
            <MenuItem
              data-action="new-section"
              icon={<FolderPlus aria-hidden />}
              onClick={() => sections.startNew()}
            >
              {t("shell.newSection")}
            </MenuItem>
          </>
        ) : null}
      </MenuContent>
    </Menu>
  );
}
