import { useJoinNames, type MemberView } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button, buttonVariants } from "@novogent/ui/components/button";
import { Skeleton, SkeletonGroup } from "@novogent/ui/components/skeleton";
import { Link } from "@tanstack/react-router";
import { Hand } from "lucide-react";

import { BotFace } from "@/components/bot-face";
import { EmptyState } from "@/components/states";

import { FaceRow } from "./faces";

/** A group with nothing said yet: its members together, and a first message to send. */
export function RoomEmpty({
  members,
  onIntroduce,
}: {
  members: readonly MemberView[];
  onIntroduce: (text: string) => void;
}) {
  const { t } = useTranslation();
  const joinNames = useJoinNames();
  return (
    <div className="flex flex-col items-center gap-3 pt-16 text-center">
      <FaceRow
        className="animate-pop"
        size={56}
        faces={members.map((member) => ({ id: member.id, hue: member.hue }))}
      />
      <p className="animate-rise mt-2 text-footnote text-ink-2 [animation-delay:80ms]">
        {t("groups.empty.here", { names: joinNames(members.map((member) => member.name)) })}
      </p>
      <p className="animate-rise text-title [animation-delay:120ms]">{t("groups.empty.title")}</p>
      <p className="animate-rise max-w-96 text-subhead text-ink-2 [animation-delay:180ms]">
        {t("groups.empty.body")}
      </p>
      <button
        type="button"
        id="group-introduce"
        onClick={() => onIntroduce(t("groups.empty.introduceText"))}
        className="pressable animate-rise mt-4 inline-flex min-h-11 items-center gap-2 rounded-full bg-fill-1 px-4 text-subhead hover:bg-fill-2 [animation-delay:220ms]"
      >
        <Hand aria-hidden className="size-4 text-accent" />
        {t("groups.empty.introduce")}
      </button>
    </div>
  );
}

/** Placeholders while the conversation is read. */
export function RoomSkeleton() {
  const { t } = useTranslation();
  return (
    <SkeletonGroup label={t("groups.loading")} className="flex flex-col gap-6 pt-6">
      {[0, 1, 2].map((index) => (
        <div key={index} className="flex flex-col gap-3">
          <Skeleton className="h-10 w-2/5 self-end rounded-xl rounded-ee-sm" />
          <Skeleton className="h-4 w-1/4 bg-accent-soft" />
          <Skeleton className="h-4 w-4/5" />
        </div>
      ))}
    </SkeletonGroup>
  );
}

/** The group is gone (deleted, or never there): say so and lead back to the Bots. */
export function RoomGone({ groupId }: { groupId: string }) {
  const { t } = useTranslation();
  return (
    <div id="group-gone" className="flex min-h-pane flex-col justify-center px-5">
      <h1 className="sr-only">{t("groups.gone.title")}</h1>
      <EmptyState
        quiet
        art={<BotFace botId={groupId} size={64} state="offline" />}
        title={t("groups.gone.title")}
        action={
          <Link to="/" className={buttonVariants()}>
            {t("groups.gone.action")}
          </Link>
        }
      >
        {t("groups.gone.body")}
      </EmptyState>
    </div>
  );
}

/** The conversation cannot be read right now; the person can try again. Offline it says only that. */
export function RoomCantOpen({ online, onRetry }: { online: boolean; onRetry: () => void }) {
  const { t } = useTranslation();
  return (
    <div role="alert" className="pt-10">
      <EmptyState
        quiet
        title={t(online ? "groups.cantOpen.title" : "roster.state.offlineTitle")}
        action={<Button onClick={onRetry}>{t("chat.tryAgain")}</Button>}
      >
        {t(online ? "groups.cantOpen.body" : "roster.state.offlineText")}
      </EmptyState>
    </div>
  );
}
