import type { MemberView } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import type { BotFaceState } from "@novogent/tokens";
import { IconButton } from "@novogent/ui/components/button";
import { Ellipsis, PictureInPicture2 } from "lucide-react";
import type { ReactNode } from "react";

import { BackButton } from "@/components/back-button";
import { openChatWindow } from "@/lib/desktop";

import { FaceRow } from "./faces";

/**
 * The group's bar: back on phones, the members' faces (whoever has the floor steps forward), the
 * group's name, and a live line in the colour of whoever it is about. The name opens the group's sheet.
 */
export function RoomHeader({
  groupId,
  name,
  members,
  faces,
  speaking,
  line,
  showBack,
  scrolled,
  views,
  onOpenSheet,
}: {
  groupId: string;
  name: string;
  members: readonly MemberView[];
  faces: Record<string, BotFaceState>;
  speaking: string | null;
  line: { text: string; about: MemberView | null };
  showBack: boolean;
  scrolled: boolean;
  /** The group's sides (messages, notes), where the bar has room for them. */
  views: ReactNode;
  onOpenSheet: () => void;
}) {
  const { t } = useTranslation();
  return (
    <header
      data-scrolled={scrolled || undefined}
      className="island-top:title-bar relative z-10 shrink-0 scroll-edge"
    >
      <div className="mx-auto flex h-14 max-w-184 min-[900px]:h-(--ng-bar-h) min-[900px]:max-w-none items-center gap-1 px-2 sm:px-4">
        {showBack ? <BackButton fallback={{ to: "/" }} /> : null}
        <button
          type="button"
          id="group-title"
          onClick={onOpenSheet}
          className="pressable flex min-h-11 min-w-0 flex-1 items-center gap-2.5 rounded-xl pe-2 text-start min-[900px]:flex-initial island-top:min-h-0"
        >
          <FaceRow
            size={34}
            speaking={speaking}
            faces={members.map((member) => ({
              id: member.id,
              hue: member.hue,
              state: faces[member.id] ?? "idle",
            }))}
          />
          <span className="min-w-0">
            <span className="block truncate text-subhead font-semibold">{name}</span>
            <span
              aria-live="polite"
              className={`block truncate text-caption ${line.about ? "font-medium text-accent" : "text-ink-2"}`}
            >
              {line.text}
            </span>
          </span>
        </button>
        {/* Wide, the room between the name and the menu moves the desktop app's window. */}
        <span aria-hidden className="hidden min-w-6 flex-1 min-[900px]:block" />
        {views}
        {openChatWindow ? (
          <IconButton
            data-item="own-window"
            onClick={() => openChatWindow?.(`/groups/${groupId}`)}
            label={t("chat.menu.ownWindow")}
            className="island-top:size-(--ng-bar-control)"
          >
            <PictureInPicture2 aria-hidden />
          </IconButton>
        ) : null}
        <IconButton
          id="group-menu"
          onClick={onOpenSheet}
          label={t("groups.sheet.open")}
          className="island-top:size-(--ng-bar-control)"
        >
          <Ellipsis aria-hidden />
        </IconButton>
      </div>
    </header>
  );
}
