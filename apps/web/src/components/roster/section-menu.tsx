import type { RosterBlock } from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { ArrowDown, ArrowUp, PencilLine, Trash2 } from "lucide-react";

import type { DeferredPopupProps } from "@/components/deferred-popup";
import { Menu, MenuContent, MenuItem, MenuSeparator, MenuTrigger } from "@/components/shell/menu";
import { useShell } from "@/components/shell/shell-context";

import { useSectionActions } from "./use-section-actions";

/** A block header's menu itself, loaded on its first use (see `SectionHead`). */
export function SectionMenuPopup({
  block,
  up,
  down,
  editable,
  trigger,
  open,
  onOpenChange,
}: DeferredPopupProps & {
  block: RosterBlock;
  up: number | null;
  down: number | null;
  /** A section this Hermes lets rename and delete. */
  editable: boolean;
}) {
  const { t } = useTranslation();
  const { layout } = useShell();
  const actions = useSectionActions();
  const { section } = block;
  return (
    <Menu open={open} onOpenChange={onOpenChange}>
      <MenuTrigger {...trigger} />
      <MenuContent align="end">
        {section && editable ? (
          <MenuItem
            data-action="rename"
            icon={<PencilLine aria-hidden />}
            onClick={() => actions.startRename(section)}
          >
            {t("sections.rename")}
          </MenuItem>
        ) : null}
        {up !== null ? (
          <MenuItem
            data-action="move-up"
            icon={<ArrowUp aria-hidden />}
            onClick={() => layout.move(block.id, up)}
          >
            {t("sections.moveUp")}
          </MenuItem>
        ) : null}
        {down !== null ? (
          <MenuItem
            data-action="move-down"
            icon={<ArrowDown aria-hidden />}
            onClick={() => layout.move(block.id, down)}
          >
            {t("sections.moveDown")}
          </MenuItem>
        ) : null}
        {section && editable ? (
          <>
            <MenuSeparator />
            <MenuItem
              data-action="delete-section"
              danger
              icon={<Trash2 aria-hidden />}
              onClick={() => void actions.remove(section)}
            >
              {t("sections.delete")}
            </MenuItem>
          </>
        ) : null}
      </MenuContent>
    </Menu>
  );
}
