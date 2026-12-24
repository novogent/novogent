import { useTranslation } from "@novogent/i18n";
import { Popover, PopoverContent, PopoverTrigger } from "@novogent/ui/components/popover";
import { cn } from "@novogent/ui/lib/utils";
import { useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate } from "@tanstack/react-router";
import { ChevronRight, LogOut, Settings, ShieldCheck } from "lucide-react";
import type { ReactNode } from "react";
import { toast } from "sonner";

import { Sheet } from "@/components/bot-page/sheet";
import { useMemberTitle } from "@novogent/core/queries";
import type { DeferredPopupProps } from "@/components/deferred-popup";
import { PersonMark } from "@/components/person-mark";
import {
  ChatWidthTrack,
  LanguageChoice,
  TextSizeSlider,
  ThemeChoice,
} from "@/components/settings/look";
import { PlanLimitsPanel } from "@/components/settings/plan-limits";
import { useTheme } from "@/components/theme-provider";
import { authClient } from "@/lib/auth-client";
import type { DesktopCompany } from "@/lib/desktop";
import { leaveSession } from "@/lib/sign-out";

import { useShell } from "./shell-context";
import { WorkspaceList } from "./workspace-list";

/**
 * The workspace button's panel, in the frame's black: the desktop app's workspaces, what is
 * left of the connected plans, then the person on a card in the page's own theme. It hangs under the button, which stays in view. On the
 * phone it is a sheet, which can use the full width even when the drawer covers part of it.
 */
export function AccountPopup({
  drawer,
  companies,
  head,
  trigger,
  open,
  onOpenChange,
}: DeferredPopupProps & {
  drawer: boolean;
  companies: DesktopCompany[] | null;
  /** The workspace's picture and name, where the button does not show them beside the panel. */
  head: ReactNode;
}) {
  const { t } = useTranslation();
  const close = () => onOpenChange(false);
  const panel = (
    <div data-account-card="" className="flex min-h-0 flex-col">
      {head && !drawer ? <div className="flex-none px-2 pt-1 pb-2.5">{head}</div> : null}
      {companies ? <WorkspaceList companies={companies} close={close} /> : null}
      <PlanLimitsPanel close={close} />
      <Person close={close} />
    </div>
  );
  if (drawer)
    return (
      <>
        <button
          type="button"
          aria-haspopup="dialog"
          aria-expanded={open}
          {...trigger}
          onClick={() => onOpenChange(true)}
        />
        <Sheet
          open={open}
          onOpenChange={onOpenChange}
          surface="frame"
          title={head ?? t("shell.rail.account")}
        >
          {panel}
        </Sheet>
      </>
    );
  return (
    <Popover open={open} onOpenChange={onOpenChange}>
      <PopoverTrigger {...trigger} />
      <PopoverContent
        side="bottom"
        align="start"
        // A short window scrolls the panel; it never moves over the button or beside the rail.
        collisionAvoidance={{ side: "none", align: "shift", fallbackAxisSide: "none" }}
        // The rail's own inset is narrower than a popup's usual 16 px from the window's edge.
        collisionPadding={8}
        aria-label={t("shell.rail.account")}
        className="scheme-dark flex w-85 flex-col overscroll-contain rounded-3xl bg-frame p-1.5 ring-1 ring-ink/16"
      >
        {panel}
      </PopoverContent>
    </Popover>
  );
}

const setting =
  "flex min-h-14 items-center justify-between gap-3 ps-2 pe-1 text-body text-ink compact:min-h-11";
const control = "w-47 flex-none compact:w-42";
/** The icon stands over its words, which wrap: beside it, many languages' words do not fit a third. */
const action =
  "pressable flex min-h-14 min-w-0 flex-col items-center justify-center gap-1 rounded-xl px-1 py-1.5 text-center text-footnote font-medium text-ink hover:bg-fill-1 compact:min-h-12 [&_svg]:size-4.25 [&_svg]:flex-none";

/** Personal choices follow the account. Switching workspaces also switches the signed-in session. */
function Person({ close }: { close: () => void }) {
  const { t } = useTranslation();
  const { resolvedTheme } = useTheme();
  const { wide } = useShell();
  const user = authClient.useSession().data?.user;
  const title = useMemberTitle(user?.id);
  const name = user?.name || user?.email || t("settings.profile.title");
  const line = [title, user?.name ? user.email : null].filter(Boolean).join(" · ");
  return (
    <div
      className={cn(
        resolvedTheme === "light" ? "scheme-light" : "scheme-dark",
        "flex-none rounded-2xl bg-elevated p-1.5 text-ink",
      )}
    >
      <Link
        to="/settings/profile"
        data-account="profile"
        onClick={close}
        className="pressable flex min-h-16 items-center gap-3 rounded-xl ps-2 pe-2.5 text-start hover:bg-fill-1 compact:min-h-14"
      >
        <PersonMark
          name={name}
          picture={user?.image ?? null}
          className="size-10 bg-fill-2 text-subhead text-ink"
        />
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="truncate text-title font-medium">{name}</span>{" "}
          {line ? <span className="truncate text-footnote text-ink-2">{line}</span> : null}
          <span className="sr-only">{t("settings.profile.title")}</span>
        </span>
        <ChevronRight className="size-4 flex-none text-ink-2" aria-hidden />
      </Link>
      <section
        aria-label={t("settings.appearance.title")}
        className="my-1 border-y border-line py-1"
      >
        <div className={setting}>
          <span aria-hidden>{t("settings.appearance.theme")}</span>
          <div className={control}>
            <ThemeChoice icons />
          </div>
        </div>
        <div className={setting}>
          <span aria-hidden>{t("settings.appearance.textSize")}</span>
          <div className={control}>
            <TextSizeSlider />
          </div>
        </div>
        {wide ? (
          <div data-account="chat-width" className={setting}>
            <span aria-hidden>{t("chat.width.title")}</span>
            <div className={control}>
              <ChatWidthTrack icons />
            </div>
          </div>
        ) : null}
        <div className={setting}>
          <label htmlFor="account-language">{t("settings.language.title")}</label>
          <div className={control}>
            <LanguageChoice id="account-language" full />
          </div>
        </div>
      </section>
      <div className="grid grid-cols-[repeat(3,auto)]">
        <Link to="/settings" onClick={close} className={action}>
          <Settings aria-hidden />
          <span>{t("settings.title")}</span>
        </Link>
        <Link to="/settings/security" onClick={close} className={action}>
          <ShieldCheck aria-hidden />
          <span>{t("settings.sections.security")}</span>
        </Link>
        <SignOut />
      </div>
    </div>
  );
}

function SignOut() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const signOut = async () => {
    // Signed out, this browser stops getting the person's notifications.
    const result = await leaveSession();
    if (!result || result.error) {
      toast.error(t("settings.signOutFailed"));
      return;
    }
    queryClient.clear();
    await navigate({ to: "/login", replace: true });
  };
  return (
    <button type="button" data-action="sign-out" onClick={() => void signOut()} className={action}>
      <LogOut aria-hidden />
      <span>{t("settings.signOut")}</span>
    </button>
  );
}
