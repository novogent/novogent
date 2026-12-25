import type { RosterRow } from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { useNavigate } from "@tanstack/react-router";
import {
  Check,
  FolderOutput,
  FolderPlus,
  House,
  MessageSquareDot,
  Pencil,
  Pin,
  PinOff,
  Plus,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";

import type { DeferredPopupProps } from "@/components/deferred-popup";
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
import { useShell } from "@/components/shell/shell-context";
import { useMarkUnread } from "@/components/shell/use-mark-unread";
import { useStartTopic } from "@/components/topics/use-topics";

import { useSectionActions } from "./use-section-actions";

/** A Bot row's menu itself, loaded on its first use (see `RowMenu`). */
export function RowMenuPopup({
  row,
  trigger,
  open,
  onOpenChange,
}: DeferredPopupProps & { row: RosterRow }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { roster, layout } = useShell();
  const pinned = layout.pinned.includes(row.id);
  const sections = useSectionActions();
  const startTopic = useStartTopic(row.id);
  const markUnread = useMarkUnread();
  const here = roster.sections.find((section) => section.id === row.sectionId);
  const toPage = () => void navigate({ to: "/bots/$botId/about", params: { botId: row.id } });
  const onHome = roster.primaryId === row.id;
  const toggleHome = () =>
    void roster
      .setPrimary(onHome ? null : row.id)
      .catch(() => toast.error(t("roster.home.failed")));

  return (
    <Menu open={open} onOpenChange={onOpenChange}>
      <MenuTrigger {...trigger} />
      <MenuContent align="end">
        <MenuItem
          data-action="pin"
          icon={pinned ? <PinOff aria-hidden /> : <Pin aria-hidden />}
          onClick={() => layout.setPinned(row.id, !pinned)}
        >
          {t(pinned ? "roster.menu.unpin" : "roster.menu.pin")}
        </MenuItem>
        <MenuItem
          data-action="mark-unread"
          icon={<MessageSquareDot aria-hidden />}
          onClick={() => markUnread(row.id)}
        >
          {t("roster.markUnread")}
        </MenuItem>
        {row.can.message ? (
          <>
            <MenuItem data-action="new-topic" icon={<Plus aria-hidden />} onClick={startTopic}>
              {t("topics.new")}
            </MenuItem>
            <MenuSeparator />
            <MenuItem data-action="home" icon={<House aria-hidden />} onClick={toggleHome}>
              {t(onHome ? "roster.menu.leaveHome" : "roster.menu.home")}
            </MenuItem>
          </>
        ) : null}
        {row.can.manage ? (
          <MenuItem data-action="edit" icon={<Pencil aria-hidden />} onClick={toPage}>
            {t("roster.menu.edit")}
          </MenuItem>
        ) : null}
        {roster.canSort ? (
          roster.sections.length > 0 ? (
            <MenuSub>
              <MenuSubTrigger data-action="move">{t("roster.menu.move")}</MenuSubTrigger>
              <MenuSubContent>
                {roster.sections.map((section) => (
                  <MenuItem
                    key={section.id}
                    data-action={`file:${section.id}`}
                    icon={section.id === row.sectionId ? <Check aria-hidden /> : undefined}
                    onClick={() => void sections.file([row.id], section.id)}
                  >
                    {section.name}
                  </MenuItem>
                ))}
                <MenuSeparator />
                <MenuItem
                  data-action="new-section"
                  icon={<Plus aria-hidden />}
                  onClick={() => sections.startNew([row.id])}
                >
                  {t("roster.menu.newSection")}
                </MenuItem>
                {here ? (
                  <MenuItem
                    data-action="take-out"
                    icon={<FolderOutput aria-hidden />}
                    onClick={() => void sections.file([row.id], null)}
                  >
                    {t("roster.menu.takeOut", { name: here.name })}
                  </MenuItem>
                ) : null}
              </MenuSubContent>
            </MenuSub>
          ) : (
            <MenuItem
              data-action="new-section"
              icon={<FolderPlus aria-hidden />}
              onClick={() => sections.startNew([row.id])}
            >
              {t("roster.menu.newSection")}
            </MenuItem>
          )
        ) : null}
        {row.bot.profileName === "default" || !roster.owner ? null : (
          <>
            <MenuSeparator />
            <MenuItem data-action="delete" danger icon={<Trash2 aria-hidden />} onClick={toPage}>
              {t("roster.menu.delete")}
            </MenuItem>
          </>
        )}
      </MenuContent>
    </Menu>
  );
}
